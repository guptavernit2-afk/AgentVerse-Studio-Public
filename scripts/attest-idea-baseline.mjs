import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
	readFileSync,
	writeFileSync,
	mkdtempDisposableSync,
	readdirSync,
	mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sha256, platform, git } from "../src/fixture.ts";
import { runFreshSuite, baselineView } from "../src/idea-baseline.ts";
import {
	journalRequests,
	readScenario,
	renderJournalTests,
} from "../src/journal-tests.ts";
import { inspectProjectRepository, freshStamp } from "../src/workspace.ts";
import { bounded } from "../src/local-process.ts";

const state = process.env.STUDIO_IDEA_REVIEW_STATE;
if (!state)
	throw Error(
		"Set STUDIO_IDEA_REVIEW_STATE to the approved private journal state",
	);
const id = readFileSync(join(state, "current-project"), "utf8")
	.trim()
	.replace(/^idea:/, "");
const db = new DatabaseSync(join(state, "ideas.sqlite"), { readOnly: true }),
	tmp = mkdtempDisposableSync(join(tmpdir(), "studio-idea-replay-"));
const signal = AbortSignal.timeout(140000);
try {
	const row = db
		.prepare("SELECT body,digest,decision FROM idea_plan WHERE id=?")
		.get(id);
	assert.equal(row.decision, "approved");
	assert.equal(sha256(row.body), row.digest);
	const body = JSON.parse(row.body);
	assert.ok(body.previous);
	assert.equal(body.revision, 2);
	const archived = db
		.prepare("SELECT body FROM idea_revision WHERE id=? AND digest=?")
		.get(id, body.previous);
	assert.equal(sha256(archived.body), body.previous);
	const review = baselineView(db, id, row.digest);
	assert.ok(review);
	const bundle = db
		.prepare("SELECT bundle,seal FROM idea_suite WHERE id=? AND digest=?")
		.get(id, row.digest);
	assert.equal(sha256(bundle.bundle), bundle.seal);
	const suite = JSON.parse(bundle.bundle);
	const requests = journalRequests(body.plan);
	assert.equal(suite.cases.length, requests.length);
	const dirs = readdirSync(state).filter((d) => d.startsWith("acceptance-"));
	for (const [index, c] of suite.cases.entries()) {
		const matched = suite.attempts.filter((a) =>
			a.key.startsWith(c.kind + "-"),
		);
		assert.ok(matched.length > 0);
		let raw;
		for (const a of matched) {
			const directory = dirs.find((d) => {
				try {
					return (
						sha256(readFileSync(join(state, d, a.key + ".response.txt"))) ===
							a.responseHash &&
						sha256(readFileSync(join(state, d, a.key + ".prompt.txt"))) ===
							a.promptHash
					);
				} catch {
					return false;
				}
			});
			assert.ok(directory);
			raw = readFileSync(
				join(state, directory, a.key + ".response.txt"),
				"utf8",
			);
		}
		assert.deepEqual(readScenario(raw, requests[index]), c);
	}
	const repo = inspectProjectRepository(body.repo, state);
	assert.equal(freshStamp(repo), body.stamp);
	assert.equal(repo.base, review.base);
	const run = await runFreshSuite(repo, review.entry, suite, tmp.path, signal);
	assert.equal(run.failed, 5);
	assert.equal(run.exit, 1);
	assert.equal(
		sha256(readFileSync(join(tmp.path, "acceptance.test.mjs"))),
		review.suiteHash,
	);
	const w = inspectProjectRepository(body.repo, state);
	assert.equal(freshStamp(w), body.stamp);
	const control = join(tmp.path, "control");
	mkdirSync(control);
	const cases = ["Presence control", "Missing list control"].map((name) => ({
		...suite.cases[0],
		name,
	}));
	writeFileSync(join(control, "control.test.mjs"), renderJournalTests(cases));
	let loaded = 0;
	const server = createServer((req, res) => {
		if (req.url !== "/fixture") {
			res.writeHead(404).end();
			return;
		}
		loaded++;
		const keys =
			loaded === 1
				? ["date", "measurement", "record", "entries", "total"]
				: ["date", "measurement", "record", "total"];
		res
			.writeHead(200, { "Content-Type": "text/html" })
			.end(
				keys
					.map((k) => '<div data-testid="' + k + '">' + k + "</div>")
					.join(""),
			);
	});
	await new Promise((ok, fail) => {
		server.once("error", fail);
		server.listen(0, "127.0.0.1", ok);
	});
	try {
		writeFileSync(
			join(control, "suite.target.json"),
			JSON.stringify({
				open: "http://127.0.0.1:" + server.address().port + "/fixture",
			}),
		);
		const r = await bounded(
			process.execPath,
			[
				"--test",
				"--test-isolation=none",
				"--test-reporter=tap",
				join(control, "control.test.mjs"),
			],
			{ cwd: platform, signal, timeout: 35000 },
		);
		assert.equal(r.exit, 1);
		assert.match(r.stdout, /^ok 1 - open \| Presence control/m);
		assert.match(r.stdout, /^not ok 2 - open \| Missing list control/m);
		assert.match(r.stdout, /Missing entries/);
		assert.equal(loaded, 2);
	} finally {
		server.closeAllConnections();
		await new Promise((ok) => server.close(ok));
	}
	writeFileSync(
		resolve(".phase-output", "8b-replay.json"),
		JSON.stringify(
			{
				platformCommit: git(platform, "rev-parse", "HEAD").trim(),
				result: "PASS",
				digest: row.digest,
				suiteHash: suite.hash,
				base: repo.base,
				run,
				controls: { present: "PASS", missingList: "EXPECTED_FAILURE" },
			},
			null,
			2,
		),
	);
	console.log(
		"Exact approved suite replayed. Five genuine HTTP 404 failures. Present and missing-list controls distinguished.",
	);
} finally {
	db.close();
	tmp.remove();
}
