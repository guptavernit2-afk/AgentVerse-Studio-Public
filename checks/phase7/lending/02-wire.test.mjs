import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { wireStatus } from "./02-wire.mjs";
const suite = JSON.parse(
	readFileSync(new URL("./02-wire.cases.json", import.meta.url)),
);
for (const c of suite.cases)
	test(c.name, () => assert.deepEqual(wireStatus(...c.args), c.expected));
