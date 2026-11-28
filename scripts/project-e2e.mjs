import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
	mkdirSync,
	mkdtempSync,
	mkdtempDisposableSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { git } from "../src/fixture.ts";
import { Projects } from "../src/projects.ts";
import { Missions } from "../src/missions.ts";
import { review } from "../src/workbench.ts";
import { issue, weighStation } from "../tests/weigh-station.mjs";

import { steerDuring, verifyRelease } from "./steering-journey.mjs";
const steering = process.argv.includes("--steer");
const privateRun = process.env.STUDIO_SHOWCASE_ROOT;
const temp = privateRun
	? null
	: mkdtempDisposableSync(join(tmpdir(), "captain-test-"));
const root = privateRun ? mkdtempSync(join(privateRun, "captain-")) : temp.path;
const repo = weighStation(root),
	state = join(root, "private");
const base = git(repo, "rev-parse", "HEAD").trim(),
	out = ".phase-output";
mkdirSync(out, { recursive: true });
if (privateRun) console.log("Private demonstration directory", root);
const server = spawn(process.execPath, ["scripts/town.ts", "--port", "0"], {
	env: { ...process.env, STUDIO_PROJECT_STATE: state },
	windowsHide: true,
	stdio: ["ignore", "pipe", "pipe", "ipc"],
});
const closed = once(server, "exit");
let stderr = "",
	browser,
	latest,
	epoch;
server.stderr.on("data", (d) => {
	stderr += d;
});
try {
	const origin = await Promise.race([
		once(server.stdout, "data").then(([d]) => d.toString().trim()),
		closed.then(() => {
			throw Error(stderr);
		}),
	]);
	browser = await chromium.launch(
		process.env.STUDIO_BROWSER_BIN
			? { executablePath: process.env.STUDIO_BROWSER_BIN }
			: { channel: process.platform === "win32" ? "msedge" : "chrome" },
	);
	const browserContext = await browser.newContext({
		viewport: { width: 1400, height: 960 },
	});
	const page = await browserContext.newPage();
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("websocket", (ws) =>
		ws.on("framereceived", ({ payload }) => {
			const frame = JSON.parse(String(payload));
			latest = frame.town;
			epoch = frame.epoch;
		}),
	);
	page.on("response", async (response) => {
		if (response.url().includes("/api/work/") && response.status() >= 400)
			console.error(
				response.status(),
				new URL(response.url()).pathname,
				await response.text().catch(() => ""),
			);
	});
	const button = (name) => page.getByRole("button", { name, exact: true });
	const awaitState = async (predicate, ms = 210000) => {
		const end = Date.now() + ms;
		while (Date.now() < end) {
			if (
				latest?.error ||
				latest?.tasks.some((t) =>
					["FAILED", "NEEDS_ATTENTION"].includes(t.status),
				)
			)
				throw Error(
					JSON.stringify({ error: latest.error, tasks: latest.tasks }),
				);
			if (predicate(latest)) return;
			await page.waitForTimeout(200);
		}
		throw Error("Timed out: " + JSON.stringify(latest?.tasks));
	};
	await page.goto(origin);
	await button("New project").click();
	await page.getByLabel("Local repository path").fill(root);
	await button("Choose folder").click();
	await button("weigh-station").click();
	await button("Use this repository").click();
	await page.getByRole("checkbox", { name: /net-weight\.mjs/ }).waitFor();
	const upload = page.getByLabel("Upload task brief"),
		task = page.getByLabel("Talk to Captain", { exact: true });
	await upload.setInputFiles({
		name: "bad.bin",
		mimeType: "application/octet-stream",
		buffer: Buffer.from("bad"),
	});
	await page.getByRole("alert").waitFor();
	await upload.setInputFiles({
		name: "weigh-station.md",
		mimeType: "text/markdown",
		buffer: Buffer.from(issue),
	});
	await page.waitForFunction(
		(expected) => document.querySelector("textarea")?.value === expected,
		issue,
	);
	const submitted = issue + " Keep both exported names.";
	await task.fill(submitted);
	await button("Ask Captain for a plan").click();
	await Promise.race([
		button("Approve plan").waitFor({ timeout: 370000 }),
		page
			.getByRole("alert")
			.waitFor({ timeout: 370000 })
			.then(async () => {
				throw Error(await page.getByRole("alert").innerText());
			}),
	]);
	assert.equal(latest.brief, submitted);
	assert.equal(latest.approved, false);
	assert.ok(latest.tasks.every((t) => !t.run));
	const mission = latest.id,
		planned = latest.tasks.map(
			({ id, file, role, goal, criterion, needs }) => ({
				id,
				file,
				role,
				goal,
				criterion,
				needs,
			}),
		);
	await page.screenshot({
		path: join(out, steering ? "steering-initial.png" : "project-plan.png"),
	});
	await button("Approve plan").click();
	await button("Prepare interface").click();
	await button("Approve interface").click();
	const context = {
		page,
		button,
		awaitState,
		latest: () => latest,
		epoch: () => epoch,
		out,
		root,
		state,
		mission,
	};
	const intervention = steering ? await steerDuring(context) : null;
	await button("Dispatch workers").click();
	await awaitState((t) => t?.actions.includes("integrate"));
	await button("Integrate candidates").click();
	await button("Run proof checks").waitFor({ timeout: 100000 });
	await button("Run proof checks").click();
	await awaitState((t) => t?.events.some((e) => e.kind === "CHECKS_RECORDED"));
	await button("Request Guardian review").click();
	await awaitState((t) =>
		t?.events.some((e) => e.kind === "GUARDIAN_REVIEWED"),
	);
	await button("Check delivery").click();
	await awaitState((t) => t?.events.some((e) => e.kind === "DELIVERY_CHECKED"));
	await button("Review combined diff").click();
	const diff = await page.locator("pre.diff").innerText();
	assert.match(diff, /diff --git a\/net-weight.mjs/);
	assert.match(diff, /diff --git a\/weight-label.mjs/);
	await page.getByText("Test results", { exact: true }).click();
	await page.screenshot({
		path: join(out, steering ? "steering-diff.png" : "project-diff.png"),
	});
	const sha = latest.sha;
	await page.reload();
	await button("Mission control").waitFor();
	assert.equal(latest.sha, sha);
	if (intervention) await verifyRelease({ ...context, steering: intervention });
	const reopened = new Projects(state).resume();
	assert.equal(reopened.snapshot().sha, sha);
	assert.equal(reopened.inspect("handoff").diff.trim(), diff.trim());
	await reopened.close();
	const store = new Missions(state);
	try {
		const v = store.view(mission);
		const workers = v.tasks
			.filter((t) => t.run)
			.map((t) => {
				const r = review(state, t.run);
				assert.equal(r.baseline.passed, false);
				assert.equal(r.verified.passed, true);
				return {
					task: t.check,
					run: t.run,
					commit: t.candidate,
					before: r.baseline.native.counts,
					after: r.verified.native.counts,
					baseline: r.baseline.oracle.assertions,
					verified: r.verified.oracle.assertions,
				};
			});
		const proof = store.proofs.report({
			id: mission,
			plan: v.digest,
			contract: v.contract.digest,
			sha,
		});
		assert.equal(proof.covered, 3);
		assert.equal(workers.length, 2);
		assert.equal(git(repo, "rev-parse", "HEAD").trim(), base);
		assert.equal(git(repo, "status", "--porcelain"), "");
		assert.deepEqual(errors, []);
		const planner = JSON.parse(store.view(mission, 1).receipt).attempts;
		assert.ok(planner.length && planner.every((a) => a.rawSha256));
		const result = {
			result: "PASS",
			provider: v.mode,
			repo: "weigh-station",
			base,
			mission,
			task: submitted,
			plan: planned,
			planner,
			workers,
			sha,
			diff,
			criteria: proof.criteria,
			guardian: proof.guardian,
			deliveryChecked: true,
			originalUnchanged: true,
			browser: browser.version(),
			approvedBeforeDispatch: true,
			restoredFromDisk: true,
			intake: [
				"Selected repository with the folder chooser",
				"Uploaded Markdown and edited the task in the browser",
				"Reviewed the real local Captain plan before dispatch",
			],
		};
		writeFileSync(
			join(out, steering ? "steering-project.json" : "project-live.json"),
			JSON.stringify(result, null, 2) + "\n",
		);
		console.log("PASS", sha);
	} finally {
		store.close();
	}
} finally {
	await browser?.close();
	if (server.connected) server.send("close");
	await closed;
	temp?.remove();
}
