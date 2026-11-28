import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { platform } from "./fixture.ts";
import type { Frame, Action } from "./town-types.ts";
import { folders, type Projects } from "./projects.ts";
import type { Source } from "./town-source.ts";
export async function serveTown(
	initial: Source,
	port = 4175,
	practice?: (live: boolean) => Source,
	projects?: Projects,
) {
	let source = initial,
		epoch = randomUUID(),
		cursor = 0,
		last = "",
		frame: Frame,
		origin = "",
		host = "";
	let intakeBusy = false;
	let settling: Promise<void> | null = null;
	const stop = new AbortController();
	async function switchTo(next: Source) {
		const previous = source;
		source = next;
		epoch = randomUUID();
		cursor = 0;
		last = "";
		for (const s of clients()) s.close(1012, "Mission changed");
		broadcast();
		await previous.close();
	}
	const token = randomBytes(32).toString("hex"),
		ws = new WebSocketServer({ noServer: true, maxPayload: 1024 });
	const clients = () =>
		[...ws.clients].filter((s) => s.readyState === WebSocket.OPEN);
	function broadcast() {
		const town = source.snapshot(),
			key = JSON.stringify(town);
		if (key === last) return;
		last = key;
		frame = { epoch, cursor: ++cursor, town };
		for (const s of clients()) s.send(JSON.stringify(frame));
	}
	broadcast();
	const mime: Record<string, string> = {
		"index.html": "text/html",
		"town.js": "text/javascript",
		"town.css": "text/css",
		"space.woff2": "font/woff2",
		"mono.woff2": "font/woff2",
		"mark.svg": "image/svg+xml",
	};
	const cookie = () => `av${host.split(":")[1]}=${token}`;
	const authorized = (value: string | undefined) =>
		value?.split(/;\s*/).includes(cookie());
	const server = createServer(async (req, res) => {
		res.setHeader("Cache-Control", "no-store");
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader("Referrer-Policy", "no-referrer");
		res.setHeader(
			"Content-Security-Policy",
			`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws://${host}; frame-ancestors 'none'; object-src 'none'; base-uri 'none'`,
		);
		function send(status: number, value: unknown) {
			res.writeHead(status, { "Content-Type": "application/json" });
			res.end(JSON.stringify(value));
		}
		if (
			req.headers.host !== host ||
			(req.headers.origin && req.headers.origin !== origin)
		)
			return send(403, "Invalid origin");
		const path = req.url ?? "";
		try {
			if (req.method === "POST" && path === "/session") {
				if (req.headers.origin !== origin || req.headers["x-town"] !== "1")
					return send(403, "Local bootstrap required");
				res.setHeader(
					"Set-Cookie",
					cookie() + "; Path=/; HttpOnly; SameSite=Strict",
				);
				return send(200, { ready: true });
			}
			if (path.startsWith("/api/")) {
				if (!authorized(req.headers.cookie))
					return send(403, "Session required");
				if (req.method === "GET") {
					if (path === "/api/proof") return send(200, source.proof());
					if (path.startsWith("/api/task/"))
						return send(200, source.inspect(path.slice(10)));
					return send(404, "Unknown resource");
				}
				if (
					req.method !== "POST" ||
					req.headers.origin !== origin ||
					req.headers["x-town"] !== "1" ||
					req.headers["content-type"] !== "application/json"
				)
					return send(403, "Invalid command");
				const workRoute = path.startsWith("/api/work/");
				const intake = [
					"/api/project/folders",
					"/api/project/inspect",
					"/api/project/plan",
					"/api/project/idea",
					"/api/project/revise",
				].includes(path);
				const chunks: Buffer[] = [];
				let size = 0;
				for await (const chunk of req) {
					size += chunk.length;
					if (size > (intake || workRoute ? 12000 : 2048))
						return send(413, "Command too large");
					chunks.push(chunk);
				}
				const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
				if (!body || typeof body !== "object" || Array.isArray(body))
					return send(400, "Invalid request");
				if (intakeBusy)
					return send(409, "A project request is already in progress");
				broadcast();
				if (workRoute) {
					if (body.epoch !== epoch || !source.control)
						return send(409, "Mission changed or read-only");
					const result = await source.control(
						path.slice("/api/work/".length),
						body,
					);
					broadcast();
					if (Buffer.isBuffer(result)) {
						res.writeHead(200, {
							"Content-Type": "application/zip",
							"Content-Disposition":
								'attachment; filename="agentverse-' + frame.town.sha + '.zip"',
						});
						res.end(result);
						return;
					}
					return send(200, result);
				}
				if (intake && projects) {
					if (
						body.epoch !== epoch ||
						body.digest !== frame.town.digest ||
						frame.town.busy ||
						stop.signal.aborted ||
						frame.town.tasks.some((t) =>
							[
								"RUNNING",
								"GENERATING",
								"CHECKING",
								"BASELINE",
								"NEEDS_ATTENTION",
							].includes(t.status),
						)
					)
						return send(409, "Mission changed or workers are active");
					const fields = Object.keys(body).sort().join(",");
					if (path.endsWith("/inspect") && fields === "digest,epoch,repo")
						return send(200, projects.inspect(body.repo));
					if (path.endsWith("/folders") && fields === "digest,epoch,repo")
						return send(200, folders(body.repo));
					intakeBusy = true;
					try {
						if (
							path.endsWith("/revise") &&
							frame.town.idea &&
							(fields === "digest,epoch,file,goal,records" ||
								fields === "digest,epoch,task")
						) {
							settling = projects
								.revise(frame.town.id, frame.town.digest, body, stop.signal)
								.then(switchTo);
							await settling;
							return send(200, { digest: source.snapshot().digest });
						}
						if (
							path.endsWith("/idea") &&
							(fields === "digest,epoch,repo,stamp,task" ||
								(fields === "digest,epoch,profile,repo,stamp,task" &&
									body.profile === "form"))
						) {
							settling = projects.idea(body, stop.signal).then(switchTo);
							await settling;
							return send(201, { id: source.snapshot().id });
						}
						if (
							path.endsWith("/plan") &&
							fields === "base,digest,epoch,files,repo,task"
						) {
							settling = projects.plan(body, stop.signal).then(switchTo);
							await settling;
							return send(201, { id: source.snapshot().id });
						}
						return send(400, "Invalid project request");
					} finally {
						intakeBusy = false;
						settling = null;
					}
				}
				if (
					Object.keys(body).sort().join(",") !==
						"action,contract,digest,epoch" ||
					body.epoch !== epoch ||
					body.digest !== frame.town.digest ||
					body.contract !== frame.town.contract
				)
					return send(409, "Stale command");
				if (path !== "/api/command") return send(404, "Unknown command");
				if (
					["practice", "local"].includes(body.action) &&
					practice &&
					frame.town.archive
				) {
					await switchTo(practice(body.action === "local"));
				} else
					source.command(body.action as Action, body.digest, body.contract);
				broadcast();
				return send(202, { accepted: true });
			}
			const file = path === "/" ? "index.html" : path.slice(1);
			if (req.method !== "GET" || !Object.hasOwn(mime, file))
				return send(404, "Unknown resource");
			const bytes = readFileSync(join(platform, "dist/town", file));
			res.writeHead(200, {
				"Content-Type": mime[file] ?? "application/octet-stream",
			});
			res.end(bytes);
		} catch (e) {
			send(409, e instanceof Error ? e.message : "Request failed");
		}
	});
	server.on("upgrade", (req, socket, head) => {
		if (
			req.url !== "/events" ||
			req.headers.host !== host ||
			req.headers.origin !== origin ||
			!authorized(req.headers.cookie)
		) {
			socket.destroy();
			return;
		}
		try {
			broadcast();
		} catch {
			socket.destroy();
			return;
		}
		ws.handleUpgrade(req, socket, head, (s) => {
			s.on("error", () => s.terminate());
			s.on("message", () => s.close(1008));
			s.send(JSON.stringify(frame));
		});
	});
	await new Promise<void>((ok, fail) => {
		server.once("error", fail);
		server.listen(port, "127.0.0.1", ok);
	});
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("Missing bound port");
	host = "127.0.0.1:" + addr.port;
	origin = "http://" + host;
	const timer = setInterval(() => {
		if (!clients().length) return;
		try {
			broadcast();
		} catch {
			for (const s of clients()) s.close(1011, "Snapshot unavailable");
		}
	}, 350);
	return {
		origin,
		async close() {
			stop.abort();
			clearInterval(timer);
			for (const s of ws.clients) s.terminate();
			ws.close();
			server.closeAllConnections();
			await new Promise<void>((ok) => server.close(() => ok()));
			await settling?.catch(() => {});
			await source.close();
		},
	};
}
