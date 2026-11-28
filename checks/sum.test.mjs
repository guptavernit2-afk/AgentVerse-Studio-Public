import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const { sum } = await import(pathToFileURL(process.env.STUDIO_FIXTURE_MODULE).href);
test("CR-SUM-01 adds two signed integers", () => {
  assert.equal(sum(5, 2), 7);
  assert.equal(sum(-4, 9), 5);
  assert.equal(sum(0, -3), -3);
});
