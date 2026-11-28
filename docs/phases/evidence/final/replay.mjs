import assert from "node:assert/strict";
import {
	copyFileSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { git } from "../../../../src/fixture.ts";
import { formProfile } from "../../../../src/form-build.ts";
import { checkCandidate, formSuiteHash } from "../../../../src/form-check.ts";
import { holdouts } from "../../../../tests/form-trial-oracles.mjs";

const source = process.argv[2];
assert.ok(
	source,
	"Supply the extracted directory of a verified release example",
);
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const manifest = read(join(source, "AGENTVERSE-DELIVERY.json"));
const recorded = read(new URL("../phase8d/replay.json", import.meta.url)).find(
	(row) => row.sha === manifest.sha && row.digest === manifest.planDigest,
);
assert.ok(recorded, "Unrecognized example revision");
const { plan } = read(new URL("../phase8d/apps.json", import.meta.url)).find(
	(row) => row.title === recorded.title,
);
assert.deepEqual(
	[manifest.title, manifest.base, manifest.patchSha256, manifest.suiteHash],
	[recorded.title, recorded.base, recorded.patchHash, recorded.suiteHash],
);
assert.equal(formSuiteHash(plan), recorded.suiteHash);
assert.equal(manifest.passed, plan.steps.length * 2);
assert.equal(manifest.required, manifest.passed);

const temp = mkdtempDisposableSync(join(tmpdir(), "studio-export-replay-"));
try {
	git(temp.path, "init", "-q");
	for (const file of formProfile.files) {
		const target = join(temp.path, file);
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(join(source, file), target);
	}
	git(
		temp.path,
		"-c",
		"core.autocrlf=false",
		"add",
		"--",
		...formProfile.files,
	);
	const tree = git(temp.path, "write-tree").trim();
	assert.equal(
		tree,
		recorded.tree,
		"Extracted sources must reproduce the verified Git tree",
	);
	git(temp.path, "commit", "-qm", "Replay exported form");
	const sha = git(temp.path, "rev-parse", "HEAD").trim();
	const result = { title: plan.title, candidate: manifest.sha, tree };
	const independent = holdouts
		.get(plan.title)
		.map(([action, values, expected]) => ({ action, values, expected }));
	for (const [name, steps] of [
		["approved", plan.steps],
		["independent", independent],
	]) {
		const checks = await checkCandidate(
			temp.path,
			sha,
			formProfile,
			{ ...plan, steps },
			AbortSignal.timeout(180000),
		);
		for (const lane of [checks.backend, checks.browser]) {
			assert.equal(lane.length, steps.length, JSON.stringify(lane));
			assert.ok(
				lane.every((row) => row.passed),
				JSON.stringify(lane),
			);
		}
		result[name] = {
			api: checks.backend.length,
			browser: checks.browser.length,
		};
	}
	console.log(JSON.stringify(result));
} finally {
	temp.remove();
}
