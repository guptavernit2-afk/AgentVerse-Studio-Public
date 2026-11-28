import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { Missions } from "../src/missions.ts";
import { git } from "../src/fixture.ts";
const config = JSON.parse(
	readFileSync(join(process.argv[2] ?? "", "gate-input.json"), "utf8"),
).live;
const parent = process.env.STUDIO_PHASE4_OUTPUT ?? tmpdir();
const state = mkdtempSync(join(parent, "studio-proof-"));
const db = new DatabaseSync(join(config.state, "missions.sqlite"), {
	readOnly: true,
});
try {
	await backup(db, join(state, "missions.sqlite"));
} finally {
	db.close();
}
const store = new Missions(state);
try {
	const job = store.integration.job(config.contract);
	assert.ok(job?.tip);
	const work = join(state, job.token, "workspace");
	mkdirSync(join(state, job.token));
	cpSync(join(config.state, job.token, "workspace"), work, { recursive: true });
	const r = {
			id: String(config.id),
			plan: String(config.plan),
			contract: String(config.contract),
			sha: job.tip,
		},
		desk = store.proofs,
		signal = AbortSignal.timeout(360000);
	const before = await desk.verify(r, signal);
	assert.equal(before.covered, 2);
	assert.equal(
		before.criteria.find((c) => c.id === "handoff")?.status,
		"MISSING",
	);
	await assert.rejects(desk.delivery(r, signal), /blocked/);
	await assert.rejects(desk.review(r, signal), /blocked/);
	assert.throws(() => desk.report({ ...r, sha: job.base }), /stale/);
	desk.register(r, readFileSync("checks/parcel-proof.json", "utf8"));
	assert.equal(desk.report(r).covered, 0);
	const checked = await desk.verify(r, signal);
	assert.equal(checked.covered, 3);
	assert.equal(checked.eligible, false);
	await assert.rejects(desk.delivery(r, signal), /blocked/);
	const reviewed = await desk.review(r, signal);
	assert.ok(
		reviewed.eligible,
		"Guardian blocked: " + reviewed.guardian?.finding,
	);
	const out = await desk.delivery(r, signal);
	assert.ok(out.finalCheck.passed);
	assert.deepEqual(
		desk.inspect(r, out.finalCheck.artifact),
		out.finalCheck.evidence,
	);
	assert.equal(git(work, "rev-parse", "HEAD").trim(), r.sha);
	assert.equal(git(work, "status", "--porcelain"), "");
	console.log(
		JSON.stringify({
			result: "PASS",
			missing: before,
			reviewed,
			final: {
				commit: r.sha,
				artifact: out.finalCheck.artifact,
				passed: out.finalCheck.passed,
				cases: out.finalCheck.evidence.proof.pipeline.cases,
			},
			stateId: state.split(/[\\/]/).at(-1),
		}),
	);
} finally {
	store.close();
}
