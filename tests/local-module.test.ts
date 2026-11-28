import { strict as assert } from "node:assert";
import { test } from "node:test";
import { extractLocalModule } from "../src/local-module.ts";

const code = "export function normalizeLabels(labels) { return labels; }";
test("preserves generated code in one fenced response with surrounding prose", () => {
	assert.equal(
		extractLocalModule(
			["Here is my change:", "```javascript", code, "```", "Explanation."].join(
				"\r\n",
			),
		),
		code + "\n",
	);
	assert.equal(extractLocalModule(code), code + "\n");
});
test("rejects ambiguous blocks, missing exports and unsupported output", () => {
	for (const text of [
		"",
		"hello",
		"partial " + code,
		"```js\n" + code,
		"```js\n" + code + "\n```\n```js\n" + code + "\n```",
	]) {
		assert.equal(extractLocalModule(text), null);
	}
});
