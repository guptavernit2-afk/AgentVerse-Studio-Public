import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loanView } from "./03-view.mjs";
const suite = JSON.parse(
	readFileSync(new URL("./03-view.cases.json", import.meta.url)),
);
for (const c of suite.cases)
	test(c.name, () => assert.deepEqual(loanView(...c.args), c.expected));
