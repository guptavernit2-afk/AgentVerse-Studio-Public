import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loanState } from "./01-state.mjs";
import { wireStatus } from "./02-wire.mjs";
const data = process.env.STUDIO_DATA || "./desk-data";
mkdirSync(data, { recursive: true });
const db = new DatabaseSync(join(data, "desk.sqlite"));
db.exec(
	"CREATE TABLE IF NOT EXISTS loans(id INTEGER PRIMARY KEY,tool TEXT NOT NULL, borrower TEXT NOT NULL,due TEXT NOT NULL,returned INTEGER NOT NULL DEFAULT 0);CREATE UNIQUE INDEX IF NOT EXISTS single_checkout ON loans(lower(tool)) WHERE returned=0",
);
const assets = new Map([
	["/", ["index.html", "text/html"]],
	["/desk.js", ["desk.js", "text/javascript"]],
	["/desk.css", ["desk.css", "text/css"]],
	["/03-view.mjs", ["03-view.mjs", "text/javascript"]],
]);
function date(value) {
	return (
		typeof value === "string" &&
		/^\d{4}-\d\d-\d\d$/.test(value) &&
		!Number.isNaN(Date.parse(value)) &&
		new Date(value).toISOString().slice(0, 10) === value
	);
}
function field(value) {
	return (
		typeof value === "string" &&
		value.trim().length > 0 &&
		value.trim().length <= 80
	);
}
createServer(async (req, res) => {
	const url = new URL(req.url, "http://localhost"),
		path = url.pathname;
	const json = (code, body) =>
		res
			.writeHead(code, { "content-type": "application/json" })
			.end(JSON.stringify(body));
	try {
		if (req.method === "GET" && assets.has(path)) {
			const [file, type] = assets.get(path);
			res
				.writeHead(200, { "content-type": type })
				.end(readFileSync(new URL(file, import.meta.url)));
			return;
		}
		if (req.method === "GET" && path === "/api/loans") {
			const today =
				url.searchParams.get("asOf") ?? new Date().toISOString().slice(0, 10);
			if (!date(today)) return json(400, { error: "Invalid date" });
			const rows = db
				.prepare("SELECT id,tool,borrower,due,returned FROM loans ORDER BY id")
				.all()
				.map((r) => ({
					id: r.id,
					tool: r.tool,
					borrower: r.borrower,
					due: r.due,
					...wireStatus(
						loanState({ due: r.due, today, returned: !!r.returned }),
					),
				}));
			return json(200, rows);
		}
		if (req.method === "POST" && path === "/api/loans") {
			let raw = "";
			for await (const chunk of req) {
				raw += chunk;
				if (raw.length > 4096) return json(413, { error: "Request too large" });
			}
			let input;
			try {
				input = JSON.parse(raw);
			} catch {
				return json(400, { error: "Invalid JSON" });
			}
			if (
				!input ||
				!field(input.tool) ||
				!field(input.borrower) ||
				!date(input.due)
			)
				return json(400, {
					error: "Enter a tool, borrower and valid due date",
				});
			const existing = db
				.prepare(
					"SELECT id FROM loans WHERE lower(tool)=lower(?) AND returned=0",
				)
				.get(input.tool.trim());
			if (existing)
				return json(409, { error: "This tool is already checked out" });
			const entry = db
				.prepare("INSERT INTO loans(tool,borrower,due) VALUES(?,?,?)")
				.run(input.tool.trim(), input.borrower.trim(), input.due);
			return json(201, { id: Number(entry.lastInsertRowid) });
		}
		const match = /^\/api\/loans\/(\d+)\/return$/.exec(path);
		if (req.method === "POST" && match) {
			const changed = db
				.prepare("UPDATE loans SET returned=1 WHERE id=? AND returned=0")
				.run(Number(match[1]));
			return changed.changes
				? json(200, { returned: true })
				: json(409, { error: "No open loan" });
		}
		return json(404, { error: "Unknown desk route" });
	} catch {
		return json(500, { error: "Desk request failed" });
	}
}).listen(Number(process.env.PORT || 3000), "127.0.0.1");
