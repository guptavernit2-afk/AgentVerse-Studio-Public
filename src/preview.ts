import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
type Evaluate = (args: unknown[], signal: AbortSignal) => Promise<unknown[]>;
const escapeHtml = (s: string) =>
	s.replace(
		/[&<>"']/g,
		(c) =>
			({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
				c
			] ?? c,
	);
export class Preview {
	private session: {
		controller: AbortController;
		server: Server;
		url: string;
		timer: NodeJS.Timeout | undefined;
		work: Promise<unknown[]> | undefined;
	} | null = null;
	get url() {
		return this.session?.url || null;
	}
	async start(
		sha: string,
		args: unknown[],
		evaluate: Evaluate,
		valid: () => boolean,
	) {
		if (this.session) throw Error("A preview is already starting or open");
		const key = "/" + randomUUID(),
			controller = new AbortController(),
			host = "127.0.0.2";
		let trace: unknown[] = [],
			running = false;
		const html = (input: unknown[], values: unknown[]) =>
			'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Candidate preview</title><style>body{font:17px system-ui;background:#14221d;color:#edf4e2;max-width:48rem;margin:8vh auto;padding:1.5rem}input,button,pre{padding:.7rem;font:inherit}pre,code{overflow-wrap:anywhere;white-space:pre-wrap}input{width:60%}</style><h1>Candidate preview</h1><code>' +
			sha +
			'</code><form method="post"><p><label>Pipeline arguments (JSON array)<br><input name="args" maxlength="1200" required value="' +
			escapeHtml(JSON.stringify(input)) +
			'"></label> <button>Run preview</button></p></form><h2>Stage outputs</h2><pre>' +
			escapeHtml(JSON.stringify(values, null, 2)) +
			"</pre></html>";
		const server = createServer(async (req, res) => {
			const url = this.session?.url;
			res.setHeader("Cache-Control", "no-store");
			res.setHeader("Referrer-Policy", "same-origin");
			res.setHeader("X-Content-Type-Options", "nosniff");
			res.setHeader(
				"Content-Security-Policy",
				"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
			);
			res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
			try {
				if (
					!url ||
					req.headers.host !== new URL(url).host ||
					req.url !== key ||
					!valid()
				) {
					res.writeHead(403).end();
					return;
				}
				let input = args,
					values = trace;
				if (req.method === "POST") {
					if (
						req.headers.origin !== new URL(url).origin ||
						req.headers["content-type"] !== "application/x-www-form-urlencoded"
					) {
						res.writeHead(403).end();
						return;
					}
					let raw = "";
					for await (const chunk of req) {
						raw += chunk;
						if (raw.length > 4096) {
							res.writeHead(413).end();
							return;
						}
					}
					const parsed: unknown = JSON.parse(
						new URLSearchParams(raw).get("args") ?? "",
					);
					if (!Array.isArray(parsed) || JSON.stringify(parsed).length > 1200)
						throw Error("Use a small JSON array");
					if (running) {
						res.writeHead(409).end();
						return;
					}
					running = true;
					try {
						session.work = evaluate(parsed, controller.signal);
						values = await session.work;
						input = parsed;
					} finally {
						running = false;
					}
				} else if (req.method !== "GET") {
					res.writeHead(405).end();
					return;
				}
				if (controller.signal.aborted || !valid()) {
					res.writeHead(409).end();
					return;
				}
				this.session?.timer?.refresh();
				res
					.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
					.end(html(input, values));
			} catch {
				res
					.writeHead(400, { "Content-Type": "text/plain" })
					.end("Preview could not run these arguments");
			}
		});
		const session = {
			server,
			controller,
			url: "",
			timer: undefined as NodeJS.Timeout | undefined,
			work: undefined as Promise<unknown[]> | undefined,
		};
		this.session = session;
		try {
			session.work = evaluate(args, controller.signal);
			trace = await session.work;
			controller.signal.throwIfAborted();
			if (!valid()) throw Error("Candidate changed");
			await new Promise<void>((ok, fail) => {
				server.once("error", fail);
				server.listen(0, host, ok);
			});
			controller.signal.throwIfAborted();
			const a = server.address();
			if (!a || typeof a === "string") throw Error("Preview failed to bind");
			session.url = "http://" + host + ":" + a.port + key;
			session.timer = setTimeout(() => void this.stop(), 300000);
			return session.url;
		} catch (e) {
			if (this.session === session) await this.stop();
			else if (server.listening) server.close();
			throw e;
		}
	}
	async stop() {
		const s = this.session;
		if (!s) return;
		this.session = null;
		s.controller.abort();
		clearTimeout(s.timer);
		await s.work?.catch(() => {});
		if (s.server.listening) {
			s.server.closeAllConnections();
			await new Promise<void>((done) => s.server.close(() => done()));
		}
	}
}
