import { randomBytes, randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdtempDisposableSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { image, endpoint } from "./check.ts";
import { bounded } from "./local-process.ts";
import { safePath, snapshot } from "./workspace.ts";

export type AppProbe = {
	name: string;
	method: "GET" | "POST";
	path: string;
	status: number;
	body?: unknown;
	json?: unknown;
	restart?: boolean;
};
export type AppProfile = {
	profile: "node-http-sqlite-v1";
	files: string[];
	connector: string;
	checks: AppProbe[];
};
export function localPath(path: unknown): path is string {
	return (
		typeof path === "string" &&
		path.length <= 512 &&
		/^\/[a-zA-Z0-9/_.?=&%-]*$/.test(path) &&
		!path.startsWith("//") &&
		!path.includes("..")
	);
}
export function parseApp(raw: string, files: string[]): AppProfile {
	const p = JSON.parse(raw) as AppProfile;
	if (
		p?.profile !== "node-http-sqlite-v1" ||
		!Array.isArray(p.files) ||
		p.files.length > 32 ||
		!p.files.includes("server.mjs") ||
		!p.files.includes(p.connector) ||
		new Set(p.files).size !== p.files.length ||
		p.files.some((f) => typeof f !== "string" || !files.includes(safePath(f)))
	)
		throw Error("Invalid app source manifest");
	if (
		!Array.isArray(p.checks) ||
		!p.checks.length ||
		p.checks.length > 24 ||
		p.checks.some(
			(c) =>
				!c ||
				typeof c.name !== "string" ||
				!c.name.trim() ||
				c.name.length > 96 ||
				!localPath(c.path) ||
				!["GET", "POST"].includes(c.method) ||
				!Number.isInteger(c.status) ||
				c.status < 100 ||
				c.status > 599,
		) ||
		new Set(p.checks.map((c) => c.name)).size !== p.checks.length
	)
		throw Error("Invalid HTTP acceptance checks");
	return p;
}
const supervisor = `const {spawn}=require('node:child_process');let child;
function start(){child=spawn(process.execPath,['server.mjs'],{cwd:'/app',stdio:'ignore'});}
process.stdin.resume();process.stdin.on('end',()=>process.exit(0));start();process.on('SIGUSR2',()=>{if(child.exitCode!==null)return start();child.once('exit',start);child.kill('SIGKILL');});setTimeout(()=>process.exit(0),1800000);`;
const requestProgram = `const fs=require('node:fs');const r=JSON.parse(fs.readFileSync(0,'utf8'));const q=require('node:http').request({hostname:'127.0.0.1',port:3000,method:r.method,path:r.path,headers:{'content-type':'application/json'},timeout:4000},s=>{const chunks=[];let n=0;s.on('data',b=>{n+=b.length;if(n>98304)process.exit(3);chunks.push(b)});s.on('end',()=>process.stdout.write(JSON.stringify({status:s.statusCode,type:s.headers['content-type']||'text/plain',body:Buffer.concat(chunks).toString('base64')})));});q.on('error',()=>process.exit(2));q.on('timeout',()=>q.destroy());q.end(r.body);`;
export class HttpApp {
	private readonly name = "studio-app-" + randomUUID();
	private readonly temp = mkdtempDisposableSync(join(tmpdir(), "studio-http-"));
	private closed = false;
	private lease: ChildProcess | null = null;
	private inFlight = 0;
	private async docker(args: string[], signal: AbortSignal, input?: string) {
		return bounded("docker", ["--host", endpoint, ...args], {
			cwd: this.temp.path,
			signal,
			timeout: 20000,
			limit: 150000,
			...(input === undefined ? {} : { input }),
		});
	}
	static async start(
		repo: string,
		sha: string,
		profile: AppProfile,
		signal: AbortSignal,
	) {
		const app = new HttpApp();
		try {
			let size = 0;
			for (const file of profile.files) {
				const bytes = snapshot(repo, sha, safePath(file));
				size += Buffer.byteLength(bytes);
				if (size > 1048576) throw Error("App source exceeds 1 MiB");
				const dest = join(app.temp.path, file);
				mkdirSync(dirname(dest), { recursive: true });
				writeFileSync(dest, bytes, { flag: "wx" });
			}
			const r = await app.docker(
				[
					"create",
					"-i",
					"--label",
					"studio.profile=node-http-sqlite-v1",
					"--rm",
					"--pull=never",
					"--name",
					app.name,
					"--network=none",
					"--read-only",
					"--cap-drop=ALL",
					"--security-opt",
					"no-new-privileges",
					"--pids-limit",
					"32",
					"--memory",
					"256m",
					"--cpus",
					"1",
					"--log-driver",
					"none",
					"--user",
					"node",
					"--tmpfs",
					"/data:rw,noexec,nosuid,nodev,size=8m,mode=1777",
					"--mount",
					"type=bind,source=" + app.temp.path + ",target=/app,readonly",
					"--workdir",
					"/app",
					"--env",
					"PORT=3000",
					"--env",
					"STUDIO_DATA=/data",
					image,
					"node",
					"-e",
					supervisor,
				],
				signal,
			);
			if (r.exit !== 0)
				throw Error("App container creation failed: " + r.stderr.slice(-240));
			signal.throwIfAborted();
			const lease = spawn(
				"docker",
				["--host", endpoint, "start", "--attach", "--interactive", app.name],
				{
					windowsHide: true,
					stdio: ["pipe", "ignore", "ignore"],
					cwd: app.temp.path,
				},
			);
			app.lease = lease;
			lease.stdin.on("error", () => {});
			await Promise.race([
				app.ready(signal),
				new Promise<never>((_, fail) => {
					lease.once("error", fail);
					lease.once("exit", () => fail(Error("App container stopped")));
				}),
			]);
			return app;
		} catch (error) {
			await app.close();
			throw error;
		}
	}
	async ready(signal: AbortSignal) {
		for (let i = 0; i < 12; i++) {
			signal.throwIfAborted();
			try {
				const r = await this.request("GET", "/", undefined, signal);
				if (r.status === 200) return;
			} catch {
				signal.throwIfAborted();
			}
			await new Promise((ok) => setTimeout(ok, 100));
		}
		throw Error("App failed its startup health check");
	}
	async restart(signal: AbortSignal) {
		const r = await this.docker(
			["kill", "--signal", "USR2", this.name],
			signal,
		);
		if (r.exit !== 0) throw Error("App restart failed");
		await this.ready(signal);
	}
	async request(
		method: string,
		path: string,
		body: string | undefined,
		signal: AbortSignal,
	) {
		if (
			this.closed ||
			!localPath(path) ||
			!["GET", "POST"].includes(method) ||
			(body?.length ?? 0) > 8192
		)
			throw Error("Unsupported app request");
		if (this.inFlight >= 4) throw Error("App request capacity reached");
		this.inFlight++;
		try {
			const r = await this.docker(
				["exec", "-i", this.name, "node", "-e", requestProgram],
				signal,
				JSON.stringify({ method, path, body }),
			);
			if (r.exit !== 0) throw Error("App request failed");
			return JSON.parse(r.stdout) as {
				status: number;
				type: string;
				body: string;
			};
		} finally {
			this.inFlight--;
		}
	}
	async close() {
		if (this.closed) return;
		this.closed = true;
		{
			const r = await this.docker(
				["rm", "-f", this.name],
				AbortSignal.timeout(20000),
			);
			if (r.exit !== 0 && !r.stderr.includes("No such container"))
				throw Error("App cleanup unconfirmed: " + r.stderr.slice(-200));
		}
		this.lease?.stdin?.end();
		this.temp.remove();
	}
}
export async function appChecks(
	repo: string,
	sha: string,
	p: AppProfile,
	signal: AbortSignal,
) {
	const app = await HttpApp.start(repo, sha, p, signal);
	try {
		const cases = [];
		for (const c of p.checks) {
			if (c.restart) await app.restart(signal);
			const r = await app.request(
				c.method,
				c.path,
				c.body === undefined ? undefined : JSON.stringify(c.body),
				signal,
			);
			const actual = Object.hasOwn(c, "json")
				? JSON.parse(Buffer.from(r.body, "base64").toString())
				: undefined;
			cases.push({
				name: c.name,
				status: r.status,
				passed:
					r.status === c.status &&
					(!Object.hasOwn(c, "json") || isDeepStrictEqual(actual, c.json)),
			});
		}
		return { sha, image, cases, passed: cases.every((c) => c.passed) };
	} finally {
		await app.close();
	}
}
export class AppPreview {
	private server: Server | null = null;
	private app: HttpApp | null = null;
	private controller: AbortController | null = null;
	private timer: NodeJS.Timeout | undefined;
	url: string | null = null;
	async start(
		repo: string,
		sha: string,
		p: AppProfile,
		valid: () => boolean,
		signal: AbortSignal,
	) {
		if (this.controller) throw Error("App preview already active");
		const ctrl = new AbortController();
		this.controller = ctrl;
		const control = AbortSignal.any([ctrl.signal, signal]);
		try {
			const app = await HttpApp.start(repo, sha, p, control);
			if (control.aborted || !valid()) {
				await app.close();
				throw Error("App preview lost approval");
			}
			this.app = app;
			const bytes = randomBytes(2);
			const host = "127.24." + bytes[0] + "." + (1 + ((bytes[1] ?? 0) % 254));
			const server = createServer(async (req, res) => {
				try {
					const path = req.url ?? "",
						method = req.method ?? "",
						origin = this.url;
					if (
						!origin ||
						req.headers.host !== new URL(origin).host ||
						!localPath(path) ||
						!valid() ||
						!["GET", "POST"].includes(method) ||
						(method === "POST" &&
							(req.headers.origin !== origin ||
								req.headers["content-type"] !== "application/json"))
					) {
						res.writeHead(403).end();
						return;
					}
					if (
						req.headers["sec-fetch-site"] === "cross-site" &&
						req.headers["sec-fetch-mode"] !== "navigate"
					) {
						res.writeHead(403).end();
						return;
					}
					const chunks: Buffer[] = [];
					let size = 0;
					for await (const chunk of req) {
						size += chunk.length;
						if (size > 8192) {
							res.writeHead(413).end();
							return;
						}
						chunks.push(chunk);
					}
					const r = await app.request(
						method,
						path,
						method === "POST" ? Buffer.concat(chunks).toString() : undefined,
						control,
					);
					if (!valid()) throw Error("Candidate changed");
					const type = r.type.split(";")[0]?.trim().toLowerCase();
					const allowed = [
						"text/html",
						"application/javascript",
						"text/javascript",
						"text/css",
						"application/json",
						"text/plain",
					];
					res
						.writeHead(r.status, {
							"content-type":
								(type && allowed.includes(type) ? type : "text/plain") +
								"; charset=utf-8",
							"cache-control": "no-store",
							"x-content-type-options": "nosniff",
							"referrer-policy": "same-origin",
							"cross-origin-opener-policy": "same-origin",
							"content-security-policy":
								"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'none'",
						})
						.end(Buffer.from(r.body, "base64"));
					this.timer?.refresh();
				} catch {
					if (!res.headersSent) res.writeHead(502);
					res.end();
				}
			});
			this.server = server;
			await new Promise<void>((ok, fail) => {
				server.once("error", fail);
				server.listen(0, host, ok);
			});
			const addr = server.address();
			if (!addr || typeof addr === "string" || control.aborted)
				throw Error("Could not open app preview");
			this.url = "http://" + host + ":" + addr.port;
			this.timer = setTimeout(() => void this.stop().catch(() => {}), 300000);
			return this.url;
		} catch (e) {
			if (this.controller === ctrl) await this.stop();
			throw e;
		}
	}
	async stop() {
		this.controller?.abort();
		this.controller = null;
		clearTimeout(this.timer);
		this.url = null;
		const server = this.server,
			app = this.app;
		this.app = null;
		this.server = null;
		if (server?.listening) {
			server.closeAllConnections();
			await new Promise<void>((ok) => server.close(() => ok()));
		}
		await app?.close();
	}
}
