import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { git, sha256 } from "../../../../src/fixture.ts";
import { formProfile } from "../../../../src/form-build.ts";
import { checkCandidate } from "../../../../src/form-check.ts";

const key = process.argv[2];
assert.ok(
	["cue-clock", "ticket-desk"].includes(key),
	"Choose an approved rerun",
);
const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const result = read(key + ".json");
const original = read("../phase8e/" + key + ".json");
assert.equal(result.approvedDigest, original.approvedDigest);
assert.deepEqual(result.approvedPlan, original.approvedPlan);
const reviewCases = readFileSync(file("../phase8e/review-cases.json"));
assert.equal(sha256(reviewCases), read("../phase8e/freeze.json").reviewSha256);
const patch = file(key + ".patch");
assert.equal(sha256(readFileSync(patch)), result.patchSha256);
const replay = mkdtempDisposableSync(join(tmpdir(), "retained-form-"));
try {
	git(replay.path, "init", "-q", "-b", "replay");
	git(replay.path, "apply", "--whitespace=nowarn", "--index", patch);
	assert.equal(git(replay.path, "write-tree").trim(), result.candidateTree);
	git(replay.path, "commit", "-qm", "Replay retained form");
	const sha = git(replay.path, "rev-parse", "HEAD").trim();
	for (const [suite, steps] of [
		["publicReplay", original.approvedPlan.steps],
		["heldOutReplay", JSON.parse(reviewCases)[key]],
	]) {
		const checks = await checkCandidate(
			replay.path,
			sha,
			formProfile,
			{ ...original.approvedPlan, steps },
			AbortSignal.timeout(300000),
		);
		for (const [lane, actual] of [
			["api", checks.backend],
			["browser", checks.browser],
		]) {
			const outcome = (c) => [c.step, c.passed];
			assert.deepEqual(
				actual.map(outcome),
				result[suite][lane].observations.map(outcome),
			);
			const passed = actual.filter((c) => c.step > 0 && c.passed).length;
			console.log(suite, lane, passed + "/" + steps.length);
			if (passed !== steps.length) process.exitCode = 1;
		}
	}
} finally {
	replay.remove();
}
