import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeCues } from "./cue.mjs";
const suite = JSON.parse(
	readFileSync(new URL("./cue.cases.json", import.meta.url)),
);
for (const c of suite.cases)
	test(c.name, () => assert.deepEqual(activeCues(...c.args), c.expected));
