import test from "node:test";
import assert from "node:assert/strict";
import { integrate } from "../src/integration.ts";
import { gateFixture, workers } from "./phase3-fixture.ts";

test("MOCK: independently failing exact criterion opens one fenced repair; new SHA passes protected definition", async () => {
	const criterion = "Given a reading of 6, expect a processed value of 13.",
		f = gateFixture(criterion),
		raw = JSON.stringify({ criterion, args: [6], expected: [12, 13] }),
		signal = AbortSignal.timeout(200000);
	try {
		async function stage(bad: boolean) {
			const c = await workers(f, bad ? "uncovered" : false),
				r = { id: f.plan.id, plan: f.plan.digest, contract: c.digest, sha: "" };
			f.store.proofs.register(r, raw);
			const job = await integrate(f.store, r.id, r.plan, r.contract, signal);
			assert.ok(job?.tip);
			r.sha = job.tip;
			return r;
		}
		const desk = f.store.proofs,
			r = await stage(true),
			failed = await desk.verify(r, signal);
		assert.equal(failed.criteria.at(-1)?.status, "FAIL");
		assert.ok(failed.repair);
		await assert.rejects(desk.delivery(r, signal), /blocked/);
		const next = desk.repairRevision(r);
		assert.throws(() => desk.repairRevision(r), /Stale/);
		f.plan = next;
		f.store.approve(next.id, next.digest, "gate-operator");
		const corrected = await stage(false);
		assert.notEqual(r.sha, corrected.sha);
		assert.throws(
			() => desk.inspect(corrected, String(failed.artifact)),
			/missing/,
		);
		const verified = await desk.verify(corrected, signal);
		assert.equal(verified.covered, 3);
		assert.equal(verified.eligible, false);
	} finally {
		f.close();
	}
});
test("MOCK: owner observation is specific to a manual criterion, exact artifact and SHA", async () => {
	const f = gateFixture(),
		signal = AbortSignal.timeout(120000);
	try {
		const c = await workers(f),
			j = await integrate(f.store, f.plan.id, f.plan.digest, c.digest, signal);
		assert.ok(j?.tip);
		const r = {
				id: f.plan.id,
				plan: f.plan.digest,
				contract: c.digest,
				sha: j.tip,
			},
			desk = f.store.proofs;
		const criterion = f.store.plan(r.id).draft.tasks.at(-1)?.criterion;
		desk.register(r, JSON.stringify({ criterion, manual: true }));
		const v = await desk.verify(r, signal);
		assert.equal(v.criteria.at(-1)?.status, "MANUAL_REVIEW_REQUIRED");
		assert.throws(() => desk.observe(r, "forged", "all tests passed"));
		desk.observe(
			r,
			String(v.artifact),
			"Fixture operator inspected the isolated pipeline trace for input 2 and observed 4 then 5.",
		);
		assert.equal(desk.report(r).covered, 3);
		await assert.rejects(desk.delivery(r, signal), /blocked/);
	} finally {
		f.close();
	}
});
