import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Missions } from "../src/missions.ts";
import { git, sha256 } from "../src/fixture.ts";
export async function steerDuring({
	page,
	button,
	awaitState,
	latest,
	epoch,
	out,
}) {
	await awaitState((t) => t.actions.includes("start"));
	if ((await button("Steer workers").count()) === 0)
		await button("Mission control").click();
	await button("Steer workers").click();
	const selected = page.getByLabel("Task", { exact: true }),
		one = latest().tasks.find((t) => t.file === "net-weight.mjs"),
		two = latest().tasks.find((t) => t.file === "weight-label.mjs");
	await selected.selectOption(one.id);
	await button("Start selected worker").click();
	await awaitState(
		(t) =>
			!t.busy && t.tasks.some((x) => x.id === one.id && x.status === "REVIEW"),
	);
	const kept = latest().tasks.find((x) => x.id === one.id);
	await selected.selectOption(two.id);
	const instruction =
		"Format the weight in grams. When grams equals 1 return '1 gram'. For every other value return the number followed by ' g'.";
	await page
		.getByLabel("Instruction for the next worker turn")
		.fill(instruction);
	await page.getByLabel("Pipeline input arguments (JSON)").fill("[11,10]");
	await page.getByLabel("Expected stage outputs (JSON)").fill('[1,"1 gram"]');
	await button("Review impact").click();
	await page.screenshot({ path: join(out, "steering-impact.png") });
	await button("Discard proposal").click();
	assert.equal(latest().revision, 1);
	await button("Start selected worker").click();
	await awaitState((t) =>
		t.tasks.some((x) => x.id === two.id && x.status === "GENERATING"),
	);
	const running = latest().tasks.find((x) => x.id === two.id),
		oldDigest = latest().digest,
		oldContract = latest().contract;
	await button("Review impact").click();
	await button("Apply revision for approval").click();
	await awaitState((t) => t.revision === 2 && !t.busy);
	assert.equal(latest().approved, false);
	assert.equal(latest().sha, null);
	const status = latest().change.previousTasks.find((t) => t.id === two.id);
	assert.equal(status.run, running.run);
	assert.equal(status.status, "STALE");
	const denied = await page.evaluate(
		async ({ epoch, oldDigest, oldContract }) => {
			const r = await fetch("/api/command", {
				method: "POST",
				headers: { "x-town": "1", "content-type": "application/json" },
				body: JSON.stringify({
					action: "integrate",
					digest: oldDigest,
					contract: oldContract,
					epoch,
				}),
			});
			return r.status;
		},
		{ epoch: epoch(), oldDigest, oldContract },
	);
	assert.equal(denied, 409);
	await button("Review revised plan").click();
	assert.equal(await button("Dispatch workers").count(), 0);
	await page.screenshot({ path: join(out, "steering-plan.png") });
	await button("Approve plan").click();
	await button("Prepare interface").click();
	await button("Approve interface").click();
	await awaitState((t) => t.actions.includes("start"));
	const carried = latest().tasks.find((t) => t.id === one.id);
	assert.equal(carried.run, kept.run);
	assert.equal(carried.sha, kept.sha);
	return {
		oldDigest,
		instruction,
		oldWorker: {
			task: two.id,
			run: running.run,
			observed: running.status,
			settled: status.status,
		},
		retained: { task: one.id, run: kept.run, sha: kept.sha },
		staleCommandHttp: denied,
	};
}
export async function verifyRelease({
	page,
	button,
	awaitState,
	latest,
	epoch,
	root,
	out,
	steering,
	state,
	mission,
}) {
	await button("Mission control").click();
	await button("Preview and export").click();
	await button("Show executed tests").click();
	await button("Start isolated preview").click();
	const link = page.getByRole("link", {
		name: "Open candidate preview",
		exact: false,
	});
	await link.waitFor({ timeout: 60000 });
	const url = await link.getAttribute("href");
	assert.notEqual(new URL(url).hostname, new URL(page.url()).hostname);
	const child = await page.context().newPage();
	let cookie;
	child.on("request", (r) => {
		if (r.url() === url)
			void r.allHeaders().then((h) => {
				cookie = h.cookie ?? "";
			});
	});
	await child.goto(url);
	await child.getByLabel("Pipeline arguments").fill("[11,10]");
	const submitted = child.waitForResponse(
		(r) => r.url() === url && r.request().method() === "POST",
	);
	await child.getByRole("button", { name: "Run preview" }).click();
	const previewResponse = await submitted;
	assert.equal(
		previewResponse.status(),
		200,
		"Preview form returned HTTP " + previewResponse.status(),
	);
	await child.getByText('"1 gram"', { exact: false }).waitFor();
	const outputs = JSON.parse(await child.locator("pre").innerText());
	assert.deepEqual(outputs, [1, "1 gram"]);
	assert.equal(cookie, "");
	await child.screenshot({ path: join(out, "steering-preview.png") });
	await child.close();
	await button("Stop preview").click();
	await awaitState((t) => !t.release.preview);
	await assert.rejects(fetch(url, { signal: AbortSignal.timeout(2500) }));
	await button("Reject delivery").click();
	await awaitState((t) => t.release.decision === "rejected");
	assert.equal(await button("Download verified ZIP").count(), 0);
	const rejectedExport = await page.evaluate(
		async (body) =>
			(
				await fetch("/api/work/export", {
					method: "POST",
					headers: { "X-Town": "1", "Content-Type": "application/json" },
					body: JSON.stringify(body),
				})
			).status,
		{
			epoch: epoch(),
			digest: latest().digest,
			contract: latest().contract,
			sha: latest().sha,
			artifact: latest().release.artifact,
		},
	);
	assert.equal(rejectedExport, 409);
	await button("Approve delivery").click();
	await awaitState((t) => t.release.decision === "approved");
	const dl = page.waitForEvent("download");
	await button("Download verified ZIP").click();
	const file = join(root, "verified.zip");
	await (await dl).saveAs(file);
	const names = execFileSync("tar", ["-tf", file], { encoding: "utf8" })
		.trim()
		.split(/\r?\n/);
	const extract = (name) =>
		execFileSync("tar", ["-xOf", file, name], { encoding: "utf8" });
	const manifest = JSON.parse(extract("AGENTVERSE-DELIVERY.json"));
	assert.equal(manifest.sha, latest().sha);
	assert.equal(manifest.finalVerification.proof.sha, manifest.sha);
	assert.equal(manifest.ownerApproval, latest().release.artifact);
	assert.deepEqual(
		names.sort(),
		[
			"AGENTVERSE-DELIVERY.json",
			"AGENTVERSE-README.txt",
			"net-weight.cases.json",
			"net-weight.mjs",
			"net-weight.test.mjs",
			"weight-label.cases.json",
			"weight-label.mjs",
			"weight-label.test.mjs",
		].sort(),
	);
	const priorRestore = latest().release.restored?.sha;
	await button("Restore and recheck checkpoint").click();
	await awaitState(
		(t) => !!t.release.restored && t.release.restored.sha !== priorRestore,
		150000,
	);
	const restored = latest().release.restored;
	assert.notEqual(restored.sha, latest().sha);
	const store = new Missions(state);
	try {
		const view = store.view(mission),
			previous = store.view(mission, 1);
		assert.ok(
			previous.history.some(
				(e) =>
					e.kind === "WORK_FENCED" &&
					e.detail === steering.oldWorker.run &&
					e.task === steering.oldWorker.task,
			),
		);
		const work = join(state, view.integration.workspace, "workspace");
		for (const name of names.filter((n) => !n.startsWith("AGENTVERSE-")))
			assert.equal(extract(name), git(work, "show", manifest.sha + ":" + name));
		assert.equal(
			sha256(JSON.stringify(manifest.finalVerification)),
			manifest.ownerApproval,
		);
	} finally {
		store.close();
	}
	const proof = manifest.finalVerification.proof;
	const revised = latest().tasks.find((t) => t.file === "weight-label.mjs");
	const prompt = readFileSync(join(state, revised.run, "prompt-1.txt"), "utf8");
	assert.ok(prompt.includes(steering.instruction));
	assert.ok(
		proof.components.every(
			(c) => c.proof.revision === manifest.sha && c.proof.passed,
		),
	);
	assert.equal(proof.pipeline.cases.length, restored.pipeline);
	const report = {
		result: "PASS",
		mission,
		revision: latest().revision,
		sha: manifest.sha,
		steering: {
			...steering,
			revisedRun: revised.run,
			instructionInRecordedPrompt: true,
		},
		modules: proof.components.map((c) => ({
			task: c.task,
			counts: c.proof.native.counts,
			assertions: c.proof.oracle.assertions,
		})),
		pipeline: proof.pipeline.cases,
		retainedWorkerRetested: proof.components.some(
			(c) =>
				c.task === steering.retained.task && c.proof.revision === manifest.sha,
		),
		guardian: manifest.report.guardian,
		ownerApproval: manifest.ownerApproval,
		fencedWhileRunning: true,
		archiveMatchesGit: true,
		rejectedExport,
		preview: { outputs, cookieSent: false, distinctHost: true, stopped: true },
		export: { files: names, sha256: sha256(readFileSync(file)) },
		restored,
	};
	writeFileSync(
		join(out, "steering-live.json"),
		JSON.stringify(report, null, 2) + "\n",
	);
	writeFileSync(join(out, "steering-export.zip"), readFileSync(file));
}
