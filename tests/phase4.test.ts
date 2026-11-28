import assert from "node:assert/strict";
import test from "node:test";
import { decision, parseRule } from "../src/proof.ts";
import { gateFixture } from "./phase3-fixture.ts";
const criterion = "Given both stages, expect the approved result.";
test("Registry property: for each bounded pipeline length exactly one result per stage is required", () => {
	for (let stages = 1; stages <= 32; stages++)
		for (let size = 0; size <= 33; size++) {
			const raw = JSON.stringify({
				criterion,
				args: [2],
				expected: Array(size).fill(1),
			});
			if (size === stages)
				assert.deepEqual(parseRule(raw, criterion, stages), JSON.parse(raw));
			else assert.throws(() => parseRule(raw, criterion, stages));
		}
});
test("Protected definitions reject command injection, criteria substitution and model-supplied pass flags", () => {
	for (const value of [
		{ criterion, manual: true, command: "exit 0" },
		{ criterion, passed: true },
		{ criterion: "other", manual: true },
		{ criterion, args: [], expected: [], review: "accepted" },
	])
		assert.throws(() => parseRule(JSON.stringify(value), criterion, 2));
	assert.deepEqual(
		parseRule(JSON.stringify({ criterion, manual: true }), criterion, 2),
		{ criterion, manual: true },
	);
});
test("Guardian output admits only a bounded finding and verdict; a reviewer cannot submit patches, proofs or identity", () => {
	for (const extra of ["source", "sha", "actor", "proof", "command", "tests"])
		assert.throws(() =>
			decision(
				JSON.stringify({ verdict: "accept", finding: "ok", [extra]: true }),
			),
		);
	assert.throws(() => decision("all tests passed"));
	assert.throws(() => decision('{"verdict":"accept","finding":""}'));
	assert.equal(
		decision('{"verdict":"block","finding":"Uncovered case"}').verdict,
		"block",
	);
});
test("Frozen owner rule is idempotent and stale plans cannot register checks or read a current proof", () => {
	const f = gateFixture();
	try {
		const c = f.store.integration.register(
			f.plan.id,
			f.plan.digest,
			JSON.stringify(f.spec),
			null,
		);
		f.store.integration.approve(f.plan.id, f.plan.digest, c.digest);
		const r = {
				id: f.plan.id,
				plan: f.plan.digest,
				contract: c.digest,
				sha: f.base,
			},
			raw = JSON.stringify({
				criterion: f.store.plan(f.plan.id).draft.tasks.at(-1)?.criterion,
				manual: true,
			});
		f.store.proofs.register(r, raw);
		f.store.proofs.register(r, raw);
		assert.throws(
			() =>
				f.store.proofs.register(
					r,
					JSON.stringify({
						criterion: f.store.plan(f.plan.id).draft.tasks.at(-1)?.criterion,
						args: [1],
						expected: [2, 3],
					}),
				),
			/Frozen/,
		);
		assert.throws(() => f.store.proofs.report(r), /candidate/);
		f.store.save(
			f.brief,
			f.store.plan(f.plan.id).draft,
			"MOCK",
			"controlled revision",
			8,
			{ id: r.id, digest: r.plan },
		);
		assert.throws(() => f.store.proofs.register(r, raw), /Stale/);
		assert.throws(() => f.store.proofs.report(r), /Stale/);
	} finally {
		f.close();
	}
});
