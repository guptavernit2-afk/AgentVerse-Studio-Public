import test from "node:test";
import assert from "node:assert/strict";
import { readScenario, renderJournalTests } from "../src/journal-tests.ts";
test("Rolling total uses only the included boundary and anchor days", () => {
	const req = {
		kind: "window",
		requirement: "Selected date and preceding six",
		description: "",
		amounts: [],
	};
	const sample = {
		name: "Edges",
		date: "2024-02-29",
		values: [8, 3, 9, 2],
		expected: 12,
	};
	assert.equal(readScenario(JSON.stringify(sample), req).expected, 12);
	for (const bad of [
		{ ...sample, expected: 22 },
		{ ...sample, date: "2023-02-29" },
		{ ...sample, values: [1, 1, 3, 4] },
		{ ...sample, skip: true },
	])
		assert.throws(() => readScenario(JSON.stringify(bad), req));
});
test("Signed examples, frozen literal data and repeatable source", () => {
	const req = {
		kind: "reject",
		requirement: "Reject negative",
		description: "",
		amounts: [-3],
	};
	const c = {
		name: "Reject a signed entry",
		date: "2024-06-01",
		values: [-3],
		expected: 0,
	};
	assert.throws(() => readScenario(JSON.stringify({ ...c, values: [3] }), req));
	assert.throws(() =>
		readScenario(JSON.stringify({ ...c, expected: -3 }), req),
	);
	const parsed = readScenario(JSON.stringify(c), req);
	assert.equal(renderJournalTests([parsed]), renderJournalTests([parsed]));
	assert.ok(
		renderJournalTests([parsed]).includes(JSON.stringify([parsed], null, 2)),
	);
});
