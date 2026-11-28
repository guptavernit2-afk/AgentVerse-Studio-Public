import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import {
	createReadStream,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempDisposableSync,
	copyFileSync,
	readdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { directory } from "./workspace.ts";

const databases = ["missions.sqlite", "studio.sqlite", "ideas.sqlite"];
const inventory = "STUDIO-BACKUP.json";
type Entry = { path: string; bytes: number; sha256: string };
async function digest(path: string) {
	const h = createHash("sha256");
	for await (const b of createReadStream(path)) h.update(b);
	return h.digest("hex");
}
function walk(dir: string, root = dir): string[] {
	const list: string[] = [];
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name),
			stat = lstatSync(p);
		if (stat.isSymbolicLink()) throw Error("Linked backup entry");
		if (stat.isDirectory()) list.push(...walk(p, root));
		else if (stat.isFile()) list.push(relative(root, p).split(sep).join("/"));
		else throw Error("Unsupported backup entry");
	}
	return list.sort();
}
export async function copyState(
	source: string,
	destination: string,
	restore: boolean,
) {
	const root = directory(resolve(source)),
		parent = directory(dirname(resolve(destination))),
		target = join(parent, basename(resolve(destination)));
	if (target === root || target.startsWith(root + sep))
		throw Error("Keep backups outside the state directory");
	if (existsSync(target))
		throw Error("Choose a new backup or restore destination");
	const temp = mkdtempDisposableSync(join(parent, ".studio-snapshot-"));
	const dest = join(temp.path, "state");
	mkdirSync(dest, { mode: 0o700 });
	const handles: DatabaseSync[] = [];
	try {
		if (
			!["missions.sqlite", "ideas.sqlite"].some((n) =>
				existsSync(join(root, n)),
			)
		)
			throw Error("Missing mission store");
		const names = walk(root);
		const expected = restore
			? JSON.parse(readFileSync(join(root, inventory), "utf8"))
			: null;
		if (
			restore &&
			(!expected || expected.schema !== 1 || !Array.isArray(expected.files))
		)
			throw Error("Invalid backup inventory");
		if (!restore) {
			for (const name of databases) {
				const file = join(root, name);
				if (!existsSync(file)) continue;
				const lock = new DatabaseSync(file);
				handles.push(lock);
				lock.exec("PRAGMA busy_timeout=3000;BEGIN IMMEDIATE");
				if (name === "missions.sqlite") {
					if (
						lock
							.prepare(
								"SELECT 1 FROM slot WHERE status IN ('RUNNING','CANCELLING','NEEDS_ATTENTION','INTEGRATING') LIMIT 1",
							)
							.get() ||
						lock
							.prepare(
								"SELECT 1 FROM integration_job WHERE status IN ('STAGING','PROMOTING') LIMIT 1",
							)
							.get()
					)
						throw Error("Stop or reconcile active work before backup");
				}
				const db = new DatabaseSync(file, { readOnly: true });
				try {
					db.prepare("VACUUM INTO ?").run(join(dest, name));
				} finally {
					db.close();
				}
			}
		}
		const entries: Entry[] = [];
		for (const name of names) {
			if (
				name === inventory ||
				(!restore &&
					/^(missions|studio|ideas)\.sqlite-(wal|shm|journal)$/.test(name))
			)
				continue;
			const to = join(dest, name);
			if (!existsSync(to)) {
				mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
				copyFileSync(join(root, name), to);
			}
			entries.push({
				path: name,
				bytes: lstatSync(to).size,
				sha256: await digest(to),
			});
		}
		if (restore && JSON.stringify(expected.files) !== JSON.stringify(entries))
			throw Error("Backup file inventory mismatch");
		for (const name of databases) {
			if (!existsSync(join(dest, name))) continue;
			const db = new DatabaseSync(join(dest, name), { readOnly: true });
			try {
				if (
					db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok"
				)
					throw Error("SQLite integrity check failed");
				if (db.prepare("PRAGMA foreign_key_check").all().length)
					throw Error("SQLite reference check failed");
			} finally {
				db.close();
			}
		}
		if (!restore)
			writeFileSync(
				join(dest, inventory),
				JSON.stringify({ schema: 1, files: entries }) + "\n",
				{ flag: "wx", mode: 0o600 },
			);
		renameSync(dest, target);
		return {
			operation: restore ? "restore" : "backup",
			files: entries.length,
			bytes: entries.reduce((n, x) => n + x.bytes, 0),
		};
	} finally {
		for (const db of handles.reverse()) {
			try {
				db.exec("ROLLBACK");
			} finally {
				db.close();
			}
		}
		temp.remove();
	}
}
