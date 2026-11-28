import assert from "node:assert/strict";
import { test } from "node:test";
import { exerciseFixture } from "../src/fixture.ts";

test("real external Git fixture goes red to green on distinct immutable commits, preserving the original", () => {
	const report = exerciseFixture();
	assert.equal(report.mode, "MOCK");
	assert.equal(report.before.exit, 1);
	assert.equal(report.after.exit, 0);
	assert.equal(report.before.candidate, report.base);
	assert.equal(report.after.candidate, report.candidate);
	assert.notEqual(report.before.tree, report.after.tree);
	assert.equal(report.before.suiteSha256, report.after.suiteSha256);
	assert.equal(report.originalHead, report.base);
	assert.ok(report.originalClean);
	assert.match(report.diff, /diff --git a\/sum\.mjs b\/sum\.mjs/);
	assert.deepEqual(
		report.events.map((e) => e.type),
		["attempt.started", "tool.started", "tool.finished", "attempt.completed"],
	);
	assert.ok(report.events.every((e) => e.mode === "MOCK"));
});
