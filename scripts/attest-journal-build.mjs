import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { journalCandidate } from "../src/journal-candidate.ts";
import { reviewedBuild, verifyJournal } from "../src/journal-verify.ts";
import { git, sha256 } from "../src/fixture.ts";
const state = process.env.STUDIO_IDEA_REVIEW_STATE;
if (!state) throw Error("A local approved project is required");
const id = readFileSync(join(state, "current-project"), "utf8").trim().slice(5);
const { digest } = JSON.parse(
	readFileSync("docs/phases/evidence/phase8b/revision.json"),
);
const c = journalCandidate(state, id, digest);
const frozen = readFileSync("docs/phases/evidence/phase8b/acceptance.mjs");
assert.equal(sha256(frozen), c.suite.suiteHash);
const result = await verifyJournal(c, AbortSignal.timeout(240000));
const review = reviewedBuild(c.root);
assert.equal(review.sha, result.sha);
const t = mkdtempDisposableSync(join(tmpdir(), "studio-journal-apply-"));
try {
	const copy = join(t.path, "repo"),
		patch = join(t.path, "tested.patch");
	git(t.path, "clone", "--quiet", "--no-hardlinks", "--", c.original, copy);
	writeFileSync(patch, review.patch);
	git(copy, "apply", "--index", patch);
	assert.equal(
		git(copy, "write-tree").trim(),
		git(c.candidate, "rev-parse", result.sha + "^{tree}").trim(),
	);
} finally {
	t.remove();
}
assert.equal(git(c.original, "rev-parse", "HEAD").trim(), c.base);
assert.equal(git(c.original, "status", "--porcelain"), "");
console.log(
	JSON.stringify({
		result: result.result,
		sha: result.sha,
		suiteHash: result.suiteHash,
		tests: result.tests,
		passed: result.passed,
		patchHash: result.patchHash,
		tapHash: result.tapHash,
		probe: result.probe,
		localTurns: result.turns.length,
		patchTreeMatches: true,
		originalClean: true,
	}),
);
