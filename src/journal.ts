import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { directory } from "./workspace.ts";

const transitions: Record<string, readonly string[]> = {
	ENROLLED: ["BASELINE", "CANCELLING", "FAILED", "NEEDS_ATTENTION"],
	BASELINE: ["GENERATING", "CANCELLING", "FAILED", "NEEDS_ATTENTION"],
	GENERATING: ["CHECKING", "CANCELLING", "FAILED", "NEEDS_ATTENTION"],
	CHECKING: ["RETRY", "REVIEW", "CANCELLING", "FAILED", "NEEDS_ATTENTION"],
	RETRY: ["GENERATING", "CANCELLING", "FAILED", "NEEDS_ATTENTION"],
	CANCELLING: ["CANCELLED", "NEEDS_ATTENTION"],
	REVIEW: ["REJECTED"],
	REJECTED: [],
	FAILED: [],
	CANCELLED: [],
	NEEDS_ATTENTION: [],
};
export type Mode = "MOCK" | "LOCAL_QWEN";
export type Entry = {
	seq: number;
	state: string;
	data: Record<string, unknown>;
	utc: string;
};
export class Journal {
	private db: DatabaseSync;
	constructor(root: string) {
		this.db = new DatabaseSync(join(directory(root), "studio.sqlite"));
		this.db.exec(
			"PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE",
		);
		try {
			const v = this.db.prepare("PRAGMA user_version").get()?.user_version;
			if (v === 0)
				this.db.exec(`CREATE TABLE runs(id TEXT PRIMARY KEY, mode TEXT NOT NULL, owner INTEGER NOT NULL, state TEXT NOT NULL);
				CREATE TABLE events(id TEXT NOT NULL REFERENCES runs(id), seq INTEGER NOT NULL, utc TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id,seq));
				PRAGMA user_version=1;`);
			else if (v !== 1) throw new Error("Unsupported journal schema");
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			this.db.close();
			throw error;
		}
	}
	private transaction(fn: () => void) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			fn();
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	create(id: string, mode: Mode, data: Record<string, unknown>) {
		this.transaction(() => {
			this.db
				.prepare("INSERT INTO runs VALUES(?,?,?,?)")
				.run(id, mode, process.pid, "ENROLLED");
			this.append(id, 1, "ENROLLED", data);
		});
	}
	private append(
		id: string,
		seq: number,
		state: string,
		data: Record<string, unknown>,
	) {
		const json = JSON.stringify(data);
		if (Buffer.byteLength(json) > 131072) throw new Error("Event too large");
		this.db
			.prepare("INSERT INTO events VALUES(?,?,?,?,?)")
			.run(id, seq, new Date().toISOString(), state, json);
	}
	read(id: string) {
		const row = this.db
			.prepare("SELECT mode,owner,state FROM runs WHERE id=?")
			.get(id);
		if (!row || (row.mode !== "MOCK" && row.mode !== "LOCAL_QWEN"))
			throw new Error("Unknown or invalid run");
		const events: Entry[] = [];
		for (const r of this.db
			.prepare("SELECT * FROM events WHERE id=? ORDER BY seq")
			.all(id)) {
			const state = String(r.state),
				seq = Number(r.seq),
				data = JSON.parse(String(r.data));
			const previous = events.at(-1);
			if (
				seq !== events.length + 1 ||
				!(previous
					? transitions[previous.state]?.includes(state)
					: state === "ENROLLED") ||
				!data ||
				typeof data !== "object" ||
				Array.isArray(data)
			)
				throw new Error("Corrupt event sequence or payload");
			events.push({ seq, state, data, utc: String(r.utc) });
		}
		if (events.at(-1)?.state !== row.state)
			throw new Error("Run and event history disagree");
		return {
			id,
			mode: row.mode as Mode,
			owner: Number(row.owner),
			state: String(row.state),
			events,
		};
	}
	move(
		id: string,
		expected: string,
		next: string,
		data: Record<string, unknown> = {},
	) {
		this.transaction(() => {
			const run = this.read(id);
			if (run.state !== expected || !transitions[expected]?.includes(next))
				throw new Error("Stale or invalid transition");
			this.append(id, run.events.length + 1, next, data);
			this.db.prepare("UPDATE runs SET state=? WHERE id=?").run(next, id);
		});
	}
	cancel(id: string) {
		const { state } = this.read(id);
		if (state === "CANCELLING" || state === "CANCELLED") return;
		this.move(id, state, "CANCELLING");
	}
	recover(id: string) {
		const run = this.read(id);
		if (!transitions[run.state]?.includes("NEEDS_ATTENTION")) return run.state;
		try {
			process.kill(run.owner, 0);
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code === "ESRCH") {
				this.move(id, run.state, "NEEDS_ATTENTION", {
					reason: "Supervisor exited; no automatic redispatch",
				});
				return "NEEDS_ATTENTION";
			}
			throw e;
		}
		throw new Error("Supervisor PID still exists; recovery refused");
	}
	close() {
		this.db.close();
	}
}
