import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { git, sha256 } from "../../../../src/fixture.ts";
import { formProfile } from "../../../../src/form-build.ts";
import { checkCandidate } from "../../../../src/form-check.ts";

const key = process.argv[2];
assert.ok(["cue-clock", "ticket-desk"].includes(key), "Choose a trial app");
const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const receipt = read(key + ".json");
const freeze = read("freeze.json");
const patch = file(key + ".patch");
assert.equal(sha256(readFileSync(patch)), receipt.patchSha256);
assert.equal(sha256(readFileSync(file("review-cases.json"))), freeze.reviewSha256);
const scratch = mkdtempDisposableSync(join(tmpdir(), "blind-review-"));
try {
  git(scratch.path, "init", "-q", "-b", "replay");
  git(scratch.path, "commit", "--allow-empty", "-qm", "Empty replay baseline");
  git(scratch.path, "apply", "--whitespace=nowarn", "--index", patch);
  assert.equal(git(scratch.path, "write-tree").trim(), receipt.candidateTree);
  git(scratch.path, "commit", "-qm", "Apply the tested candidate");
  const revision = git(scratch.path, "rev-parse", "HEAD").trim();
  for (const [suite, steps] of [
    ["publicReplay", receipt.approvedPlan.steps],
    ["heldOutReplay", read("review-cases.json")[key]],
  ]) {
    const checks = await checkCandidate(
      scratch.path,
      revision,
      formProfile,
      { ...receipt.approvedPlan, steps },
      AbortSignal.timeout(300000),
    );
    for (const [lane, observations] of [["api", checks.backend], ["browser", checks.browser]]) {
      const passed = observations.filter((c) => c.step > 0 && c.passed).length;
      const failed = observations.filter((c) => c.step > 0 && !c.passed).length;
      const notRun = steps.length - passed - failed;
      const startup = observations.find((c) => c.step === 0)?.detail;
      const recorded = receipt[suite][lane];
      assert.deepEqual([passed, failed, notRun, startup], [
        recorded.passed, recorded.failed, recorded.notRun, recorded.startupFailure,
      ]);
      console.log(suite, lane, JSON.stringify({ passed, failed, notRun, startup }));
      if (passed !== steps.length) process.exitCode = 1;
    }
  }
} finally {
  scratch.remove();
}
