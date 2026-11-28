import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/check.ts";
import { git, sha256 } from "../src/fixture.ts";
import { extractModule } from "../src/local-module.ts";
import { weightsHash } from "../src/local-process.ts";
import { review } from "../src/workbench.ts";
import {
	type Enrollment,
	enroll,
	runDirectory,
	snapshot,
} from "../src/workspace.ts";

const [state, id] = process.argv.slice(2);
if (!state || !id) throw new Error("Supply state directory and real run ID");
const dir = runDirectory(state, id),
	worker = join(dir, "candidate");
const view = review(state, id);
assert.equal(view.record.mode, "LOCAL_QWEN");
assert.equal(view.record.state, "REVIEW");
const enrollment = view.record.events[0]?.data as Enrollment;
const original = enroll(enrollment, state);
assert.equal(original.base, enrollment.base);
assert.equal(original.branch, enrollment.branch);
assert.equal(original.testHash, enrollment.testHash);
assert.equal(original.suiteHash, enrollment.suiteHash);
const last = view.record.events.at(-1)?.data;
const candidate = String(last?.head),
	turn = Number(last?.turn);
assert.equal(
	git(worker, "diff", "--name-only", original.base, candidate).trim(),
	original.file,
);
const raw = readFileSync(join(dir, `response-${turn}.txt`), "utf8");
assert.equal(extractModule(raw), snapshot(worker, candidate, original.file));
const signal = new AbortController().signal;
const before = await check(worker, original.base, original, signal),
	after = await check(worker, candidate, original, signal);
assert.equal(before.native.exit, 1);
assert.ok(before.oracle.assertions.some((c) => !c.pass));
assert.equal(after.passed, true);
assert.equal(after.native.counts.tests, before.native.counts.tests);
assert.equal(git(worker, "status", "--porcelain"), "");
const inference = view.record.events.findLast(
	(ev) => ev.state === "CHECKING",
)?.data;
console.log(
	JSON.stringify(
		{
			result: "PASS",
			mode: view.record.mode,
			id,
			turns: turn,
			runtime: inference?.runtime,
			inferenceMs: inference?.durationMs,
			weightsSha256: weightsHash,
			responseSha256: sha256(raw),
			patchSha256: sha256(view.diff ?? ""),
			base: original.base,
			candidate,
			originalBranch: original.branch,
			originalClean: true,
			source: original.file,
			test: original.test,
			cases: original.cases,
			paidAPIRequests: 0,
			before,
			after,
		},
		null,
		2,
	),
);
