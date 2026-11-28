import { createServer } from "node:http";
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { platform, sha256 } from "./fixture.ts";
import { bounded } from "./local-process.ts";
import {
	generateJournalTests,
	renderJournalTests,
	journalRequests,
	readScenario,
} from "./journal-tests.ts";

import {
	freshStamp,
	inspectProjectRepository,
	safePath,
	snapshot,
} from "./workspace.ts";
import type { IdeaPlan } from "./idea-plan.ts";

export type BaselineReport = {
	result: "RED_BASELINE";
	id: string;
	digest: string;
	base: string | null;
	entry: string;
	suiteHash: string;
	folder: string;
	tests: number;
	passed: number;
	failed: number;
	skipped: number;
	exit: number;
	finishedUtc: string;
};
type Suite = Awaited<ReturnType<typeof generateJournalTests>>;
export function baselineState(
	db: DatabaseSync,
	id: string,
	digest: string,
): BaselineReport | null {
	if (
		!db
			.prepare("SELECT name FROM sqlite_master WHERE name='idea_baseline'")
			.get()
	)
		return null;
	const row = db
		.prepare("SELECT report,hash FROM idea_baseline WHERE id=? AND digest=?")
		.get(id, digest);
	if (!row) return null;
	if (typeof row.report !== "string" || sha256(row.report) !== row.hash)
		throw Error("Damaged baseline receipt");
	return JSON.parse(row.report);
}

export function baselineView(db: DatabaseSync, id: string, digest: string) {
	const report = baselineState(db, id, digest);
	if (!report) return null;
	const row = db
		.prepare("SELECT bundle,seal FROM idea_suite WHERE id=? AND digest=?")
		.get(id, digest);
	if (typeof row?.bundle !== "string" || sha256(row.bundle) !== row.seal)
		throw Error("Damaged frozen suite");
	const suite: Suite = JSON.parse(row.bundle);
	if (
		sha256(suite.source) !== report.suiteHash ||
		suite.cases.length !== report.tests
	)
		throw Error("Test source and run receipt differ");
	return { ...report, cases: suite.cases, source: suite.source };
}

export async function freshEntry(
	repo: ReturnType<typeof inspectProjectRepository>,
	entry: string,
) {
	safePath(entry);
	const requested: string[] = [];
	const server = createServer((req, res) => {
		const path = req.url?.slice(1) ?? "";
		if (req.method !== "GET" || path !== entry) {
			res.writeHead(403).end();
			return;
		}
		requested.push(path);
		if (!repo.base || !repo.files.includes(path)) {
			res
				.writeHead(404, { "Content-Type": "text/plain" })
				.end("Missing from the Git snapshot");
			return;
		}
		res
			.writeHead(200, { "Content-Type": "text/html" })
			.end(snapshot(repo.repo, repo.base, path));
	});
	await new Promise<void>((ok, fail) => {
		server.once("error", fail);
		server.listen(0, "127.0.0.1", ok);
	});
	const addr = server.address();
	if (!addr || typeof addr === "string")
		throw Error("Baseline listener failed");
	return {
		server,
		requested,
		url: "http://127.0.0.1:" + addr.port + "/" + entry,
	};
}
export async function runFreshSuite(
	repo: ReturnType<typeof inspectProjectRepository>,
	entry: string,
	suite: Suite,
	dir: string,
	signal: AbortSignal,
) {
	safePath(entry);
	if (
		renderJournalTests(suite.cases) !== suite.source ||
		sha256(suite.source) !== suite.hash
	)
		throw Error("Frozen suite differs from the trusted driver and vectors");
	if (!freshStamp(repo))
		throw Error("This gate requires the fresh, pre-implementation tree");
	const { server, requested, url } = await freshEntry(repo, entry);
	try {
		const targets = Object.fromEntries(suite.cases.map((c) => [c.kind, url]));
		const file = join(dir, "acceptance.test.mjs");
		writeFileSync(file, suite.source, { flag: "wx", mode: 0o400 });
		if (sha256(readFileSync(file)) !== suite.hash)
			throw Error("Test suite fingerprint changed");
		writeFileSync(join(dir, "suite.target.json"), JSON.stringify(targets), {
			flag: "wx",
			mode: 0o600,
		});
		const result = await bounded(
			process.execPath,
			["--test", "--test-isolation=none", "--test-reporter=tap", file],
			{ cwd: platform, signal, timeout: 100000, limit: 90000 },
		);
		writeFileSync(join(dir, "baseline.tap"), result.stdout, { flag: "wx" });
		writeFileSync(join(dir, "baseline.stderr"), result.stderr, { flag: "wx" });
		const count = (key: string) =>
			Number(
				new RegExp("^# " + key + " (\\d+)\\s*$", "m").exec(
					result.stdout,
				)?.[1] ?? NaN,
			);
		const n = suite.cases.length;
		if (
			result.exit !== 1 ||
			requested.length !== n ||
			count("tests") !== n ||
			count("fail") !== n ||
			count("pass") !== 0 ||
			count("skipped") + count("cancelled") + count("todo") !== 0 ||
			suite.cases.some(
				(c) =>
					!result.stdout
						.split(/\r?\n/)
						.some(
							(line) =>
								line.startsWith("not ok ") &&
								line.endsWith(c.kind + " | " + c.name),
						),
			) ||
			result.stdout.split("GET /" + entry + " returned HTTP 404").length - 1 < n
		)
			throw Error(
				"Baseline execution incomplete. Inspect the private TAP and browser diagnostics.",
			);
		return { tests: n, failed: n, passed: 0, skipped: 0, exit: result.exit };
	} finally {
		server.closeAllConnections();
		await new Promise<void>((ok) => server.close(() => ok()));
		rmSync(join(dir, "suite.target.json"), { force: true });
	}
}
export async function ideaBaseline(
	state: string,
	id: string,
	digest: string,
	signal: AbortSignal,
) {
	const db = new DatabaseSync(join(state, "ideas.sqlite"));
	db.exec("PRAGMA busy_timeout=5000");
	try {
		const approval = () => {
			const row = db
				.prepare("SELECT body,digest,decision FROM idea_plan WHERE id=?")
				.get(id);
			if (
				row?.decision !== "approved" ||
				row.digest !== digest ||
				typeof row.body !== "string" ||
				sha256(row.body) !== digest
			)
				throw Error("Approve this exact revision before generating tests");
			const body = JSON.parse(row.body) as {
				repo: string;
				stamp: string;
				plan: IdeaPlan;
			};
			const repo = inspectProjectRepository(body.repo, state);
			if (freshStamp(repo) !== body.stamp)
				throw Error("Approved repository baseline changed");
			return { body, repo };
		};
		const { body } = approval();
		const existing = baselineState(db, id, digest);
		if (existing) return existing;
		const requests = journalRequests(body.plan);
		const entry = body.plan.tasks.find(
			(t) => t.role === "frontend" && t.file.endsWith(".html"),
		)?.file;
		if (!entry) throw Error("Select a plan with a browser HTML entry");
		db.exec(
			"CREATE TABLE IF NOT EXISTS idea_suite(id TEXT,digest TEXT,bundle TEXT NOT NULL,seal TEXT NOT NULL,PRIMARY KEY(id,digest)); CREATE TABLE IF NOT EXISTS idea_baseline(id TEXT,digest TEXT,report TEXT NOT NULL,hash TEXT NOT NULL,PRIMARY KEY(id,digest))",
		);
		const dir = mkdtempSync(join(state, "acceptance-")),
			folder = basename(dir);
		const stored = () =>
			db
				.prepare("SELECT bundle,seal FROM idea_suite WHERE id=? AND digest=?")
				.get(id, digest);
		let bundle = stored();
		if (!bundle) {
			const draft = await generateJournalTests(body.plan, dir, signal);
			approval();
			const bytes = JSON.stringify(draft);
			db.prepare("INSERT OR IGNORE INTO idea_suite VALUES(?,?,?,?)").run(
				id,
				digest,
				bytes,
				sha256(bytes),
			);
			bundle = stored();
		}
		if (
			!bundle ||
			typeof bundle.bundle !== "string" ||
			sha256(bundle.bundle) !== bundle.seal
		)
			throw Error("Damaged frozen test bundle");
		const suite: Suite = JSON.parse(bundle.bundle);
		if (suite.cases.length !== requests.length)
			throw Error("Unexpected case count");
		for (const [i, c] of suite.cases.entries()) {
			const { kind, requirement, ...vector } = c;
			const request = requests[i];
			if (
				!request ||
				kind !== request.kind ||
				requirement !== request.requirement
			)
				throw Error("Test coverage changed");
			readScenario(JSON.stringify(vector), request);
		}
		const { repo } = approval();
		const outcome = await runFreshSuite(repo, entry, suite, dir, signal);
		approval();
		const report: BaselineReport = {
			result: "RED_BASELINE",
			id,
			digest,
			base: repo.base,
			entry,
			suiteHash: suite.hash,
			folder,
			...outcome,
			finishedUtc: new Date().toISOString(),
		};
		const bytes = JSON.stringify(report);
		db.prepare("INSERT OR IGNORE INTO idea_baseline VALUES(?,?,?,?)").run(
			id,
			digest,
			bytes,
			sha256(bytes),
		);
		const saved = baselineState(db, id, digest);
		if (!saved) throw Error("Missing baseline receipt");
		return saved;
	} finally {
		db.close();
	}
}
