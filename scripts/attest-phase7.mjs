import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { Missions } from "../src/missions.ts";
import { Projects } from "../src/projects.ts";
import { copyState } from "../src/backup.ts";
import { git, sha256 } from "../src/fixture.ts";
import { check } from "../src/check.ts";
import { appChecks, AppPreview } from "../src/http-app.ts";
import { subtitleOracle, lendingOracle } from "../tests/phase7-oracles.mjs";
const root = process.env.STUDIO_PHASE7_FIXTURE,
	reports = process.env.STUDIO_PHASE7_REPORTS;
assert.ok(
	root && reports,
	"Phase 7 needs its private fixture and trial reports",
);
const frozen = JSON.parse(readFileSync(join(root, "frozen.json")));
assert.equal(sha256(readFileSync("tests/phase7-oracles.mjs")), frozen.oracle);
const summary = [];
for (const key of ["subtitle", "lending"]) {
	const replay = key === "lending",
		tag = "phase7-" + key + (replay ? "-replay" : "");
	const trial = JSON.parse(readFileSync(join(reports, tag, "trial.json")));
	assert.equal(
		trial.result,
		"PASS",
		key + " requires a completed delivery with all frozen checks",
	);
	const state = join(root, key + (replay ? "-replay-state" : "-state"));
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-restore7-"));
	try {
		const backup = join(temp.path, "backup"),
			restore = join(temp.path, "restore");
		await copyState(state, backup, false);
		const staged = join(temp.path, "staged"),
			refreshed = join(temp.path, "current-backup");
		await copyState(backup, staged, true);
		const seed = new Missions(staged);
		let receipt;
		try {
			const v = seed.view(trial.mission),
				ref = {
					id: v.id,
					plan: v.digest,
					contract: v.contract.digest,
					sha: v.integration.tip,
				};
			assert.equal(ref.sha, trial.sha);
			const signal = AbortSignal.timeout(200000);
			const before = seed.proofs.report(ref);
			if (before.runner !== trial.final.report.runner) {
				assert.equal(before.eligible, false);
				await assert.rejects(seed.proofs.delivery(ref, signal), /blocked/);
			}
			await seed.proofs.verify(ref, signal);
			const reviewed = await seed.proofs.review(ref, signal);
			assert.equal(reviewed.guardian?.verdict, "accept");
			const delivery = await seed.proofs.delivery(ref, signal);
			receipt = {
				artifact: delivery.finalCheck.artifact,
				review: reviewed.guardian.identity,
				runner: reviewed.runner,
				previousRunner: trial.final.report.runner,
				covered: reviewed.covered,
			};
			seed.recordProofEvent(
				v.id,
				v.digest,
				"DELIVERY_CHECKED",
				receipt.artifact,
			);
		} finally {
			seed.close();
		}
		await copyState(staged, refreshed, false);
		await copyState(refreshed, restore, true);
		const service = new Projects(restore).resume();
		assert.ok(service);
		let town;
		try {
			town = service.snapshot();
			assert.equal(town.sha, trial.sha);
			assert.equal(town.id, trial.mission);
			assert.equal(town.mode, "LOCAL_QWEN");
			const final = service.proof();
			assert.equal(final.eligible, true);
			assert.equal(final.guardian.identity, receipt.review);
			assert.equal(town.release.artifact, receipt.artifact);
			assert.equal(final.sha, trial.sha);
			assert.equal(
				service
					.inspect(town.tasks.find((t) => t.role === "integration").id)
					.diff.trimEnd(),
				readFileSync(join(reports, tag, "tested.patch"), "utf8").trimEnd(),
			);
		} finally {
			await service.close();
		}
		const store = new Missions(restore);
		try {
			const v = store.view(town.id),
				p = store.plan(town.id);
			const work = join(restore, v.integration.workspace, "workspace");
			assert.equal(git(work, "rev-parse", "HEAD").trim(), trial.sha);
			assert.equal(
				git(join(root, key), "rev-parse", "HEAD").trim(),
				frozen.repos[key].base,
			);
			assert.equal(git(join(root, key), "status", "--porcelain"), "");
			const signal = AbortSignal.timeout(150000),
				components = [];
			for (const c of p.brief.checks.filter((c) => c.kind === "code")) {
				const result = await check(work, trial.sha, c.scope, signal);
				assert.ok(result.passed);
				components.push({
					file: c.scope.file,
					tests: result.native.counts.tests,
				});
			}
			let hidden;
			if (replay) {
				assert.ok(
					["backend", "frontend", "connector"].every((role) =>
						v.tasks.some((t) => t.role === role && t.run && t.candidate),
					),
				);
				const profile = p.brief.app;
				assert.ok(profile);
				const http = await appChecks(work, trial.sha, profile, signal);
				assert.ok(http.passed);
				const view = new AppPreview();
				let browser;
				try {
					const url = await view.start(
						work,
						trial.sha,
						profile,
						() => true,
						signal,
					);
					browser = await chromium.launch({ channel: "msedge" });
					hidden = await lendingOracle(await browser.newPage(), url);
				} finally {
					await browser?.close();
					await view.stop();
				}
			} else {
				hidden = await subtitleOracle(work, trial.sha);
				assert.ok(hidden.every((c) => c.passed));
			}
			assert.equal(
				sha256(readFileSync(join(reports, tag, "candidate.zip"))),
				trial.zip,
			);
			summary.push({
				key,
				sha: trial.sha,
				restored: true,
				receipt,
				zip: trial.zip,
				components,
				hidden: hidden.length,
			});
		} finally {
			store.close();
		}
	} finally {
		temp.remove();
	}
}
console.log(JSON.stringify({ result: "PASS", cases: summary }));
