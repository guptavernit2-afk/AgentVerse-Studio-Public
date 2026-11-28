import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { git, sha256 } from "../src/fixture.ts";
import { readFormReview, formProfile } from "../src/form-build.ts";
import { checkCandidate } from "../src/form-check.ts";
import { holdouts } from "../tests/form-trial-oracles.mjs";

const states = JSON.parse(process.env.STUDIO_FORM_STATES ?? "null");
assert.ok(
	Array.isArray(states) && states.length === 2 && new Set(states).size === 2,
	"Supply two approved private app states",
);
const results = [];
for (const state of states) {
	const id = readFileSync(join(state, "current-project"), "utf8")
		.trim()
		.slice(5);
	const db = new DatabaseSync(join(state, "ideas.sqlite"), { readOnly: true });
	let row;
	try {
		row = db
			.prepare(
				"SELECT body,digest FROM idea_plan WHERE id=? AND decision='approved'",
			)
			.get(id);
	} finally {
		db.close();
	}
	assert.ok(row);
	const { repo, plan } = JSON.parse(row.body),
		review = readFormReview(state, id, row.digest);
	assert.ok(review);
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-form-replay-"));
	try {
		const copy = join(temp.path, "repo"),
			patch = join(temp.path, "tested.patch");
		git(temp.path, "clone", "--quiet", "--no-hardlinks", "--", repo, copy);
		writeFileSync(patch, review.patch);
		git(copy, "apply", "--index", patch);
		git(copy, "commit", "-qm", "Replay the tested diff");
		const tree = git(copy, "rev-parse", "HEAD^{tree}").trim(),
			candidate = git(copy, "rev-parse", "HEAD").trim();
		assert.equal(
			tree,
			git(review.repo, "rev-parse", review.sha + "^{tree}").trim(),
		);
		const checks = await checkCandidate(
			copy,
			candidate,
			formProfile,
			plan.form,
			AbortSignal.timeout(180000),
		);
		for (const lane of [checks.backend, checks.browser]) {
			assert.equal(lane.length, plan.form.steps.length);
			assert.ok(lane.every((s) => s.passed));
		}
		const steps = holdouts
			.get(plan.title)
			?.map(([action, values, expected]) => ({ action, values, expected }));
		assert.ok(steps, "Expected one of the approved trial apps");
		const extra = await checkCandidate(
			copy,
			candidate,
			formProfile,
			{ ...plan.form, steps },
			AbortSignal.timeout(180000),
		);
		for (const lane of [extra.backend, extra.browser]) {
			assert.equal(lane.length, steps.length);
			assert.ok(
				lane.every((s) => s.passed),
				"Fresh review inputs failed for " + plan.title,
			);
		}
		assert.equal(git(repo, "status", "--porcelain"), "");
		results.push({
			title: plan.title,
			digest: row.digest,
			base: review.base,
			sha: review.sha,
			tree,
			patchHash: sha256(review.patch),
			suiteHash: review.suiteHash,
			attempts: review.attempts,
			api: checks.backend.length,
			additionalApi: extra.backend.length,
			additionalBrowser: extra.browser.length,
			browser: checks.browser.length,
		});
	} finally {
		temp.remove();
	}
}
assert.equal(new Set(results.map((r) => r.digest)).size, 2);
console.log(JSON.stringify(results));
