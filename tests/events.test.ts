import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMockEvent } from "../src/events.ts";

test("accepts typed start, tool and end observations", () => {
	for (const type of ["attempt.started", "attempt.completed"]) {
		assert.deepEqual(parseMockEvent({ type, mode: "MOCK" }), {
			type,
			mode: "MOCK",
		});
	}
	for (const type of ["tool.started", "tool.finished"]) {
		const event = { type, mode: "MOCK", tool: "fixture.patch" };
		assert.deepEqual(parseMockEvent(event), event);
	}
});
test("rejects unknown event shapes, capabilities and modes", () => {
	for (const event of [
		null,
		[],
		{},
		{ mode: "LIVE", type: "attempt.started" },
		{ mode: "MOCK", type: "tool.started" },
		{ mode: "MOCK", type: "tool.finished", tool: "shell" },
		{ mode: "MOCK", type: "unknown" },
	])
		assert.throws(() => parseMockEvent(event));
});
