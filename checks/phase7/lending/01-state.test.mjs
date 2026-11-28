import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loanState } from "./01-state.mjs";
const suite = JSON.parse(
	readFileSync(new URL("./01-state.cases.json", import.meta.url)),
);
for (const c of suite.cases)
	test(c.name, () => assert.deepEqual(loanState(...c.args), c.expected));
