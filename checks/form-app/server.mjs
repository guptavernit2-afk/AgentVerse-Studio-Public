import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { operate } from "./server/operation.mjs";

const config = /* approved form */ null;
const db = new DatabaseSync(
	config.persistent
		? join(process.env.STUDIO_DATA || ".", "form.sqlite")
		: ":memory:",
);
db.exec(
	"CREATE TABLE IF NOT EXISTS record (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
);
const store = {
	get(key) {
		return (
			db.prepare("SELECT value FROM record WHERE key=?").get(key)?.value ?? null
		);
	},
	set(key, value) {
		db.prepare("INSERT OR REPLACE INTO record VALUES (?,?)").run(key, value);
	},
};
const assets = new Map([
	["/", ["client/index.html", "text/html"]],
	["/client/form.js", ["client/form.js", "application/javascript"]],
	["/client/form.css", ["client/form.css", "text/css"]],
]);
createServer(async (req, res) => {
	try {
		const asset = assets.get(req.url);
		if (req.method === "GET" && asset) {
			res
				.writeHead(200, { "content-type": asset[1] })
				.end(readFileSync(asset[0]));
			return;
		}
		if (req.method !== "POST" || req.url !== "/api/run")
			return res.writeHead(404).end();
		let size = 0;
		const chunks = [];
		for await (const b of req) {
			size += b.length;
			if (size > 8192) return res.writeHead(413).end();
			chunks.push(b);
		}
		const { action, values } = JSON.parse(Buffer.concat(chunks).toString());
		if (
			!config.actions.includes(action) ||
			!Array.isArray(values) ||
			values.length !== config.fields.length ||
			values.some((v) => typeof v !== "string" || v.length > 1000)
		)
			return res.writeHead(400).end();
		const result = operate(action, values, store);
		if (typeof result !== "string" || result.length > 4096)
			throw Error("Expected a short result string");
		res
			.writeHead(200, { "content-type": "application/json" })
			.end(JSON.stringify({ result }));
	} catch {
		res.writeHead(400).end("Action failed");
	}
}).listen(Number(process.env.PORT || 3000), "127.0.0.1");
