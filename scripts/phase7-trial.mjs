import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { git, sha256 } from "../src/fixture.ts";
import { Missions } from "../src/missions.ts";
import { review } from "../src/workbench.ts";
import { appChecks, AppPreview } from "../src/http-app.ts";
import { lendingOracle, subtitleOracle } from "../tests/phase7-oracles.mjs";
const recovery = process.argv.includes("--corrective-replay");
const [root, key] = process.argv.slice(2),
	frozen = JSON.parse(readFileSync(join(root, "frozen.json"))),
	repo = join(root, key),
	state = join(root, key + (recovery ? "-replay-state" : "-state")),
	out = resolve(".phase-output", "phase7-" + key + (recovery ? "-replay" : ""));
mkdirSync(out, { recursive: true });
const fixture = frozen.repos[key];
assert.equal(sha256(readFileSync("tests/phase7-oracles.mjs")), frozen.oracle);
assert.equal(git(repo, "rev-parse", "HEAD").trim(), fixture.base);
const report = {
	result: "FAIL",
	project: key,
	base: fixture.base,
	oracle: frozen.oracle,
	started: new Date().toISOString(),
	mode: "LOCAL_QWEN",
	trial: recovery
		? "corrective replay after recorded failure"
		: "first exposure",
	steps: [],
	workers: [],
};
const resume = process.argv.includes("--resume");
if (resume) {
	const previous = JSON.parse(readFileSync(join(out, "trial.json")));
	assert.equal(previous.base, fixture.base);
	assert.equal(previous.oracle, frozen.oracle);
	assert.equal(previous.result, "FAIL");
	assert.ok(previous.mission);
	writeFileSync(
		join(out, "attempt-" + Date.now() + ".json"),
		JSON.stringify(previous, null, 2) + "\n",
	);
	Object.assign(report, previous);
	report.failures = [
		...(report.failures ?? []),
		{ error: previous.error, utc: previous.finished },
	];
	delete report.error;
}
function save() {
	writeFileSync(
		join(out, "trial.json"),
		JSON.stringify(report, null, 2) + "\n",
	);
}
function step(name) {
	report.steps.push({ name, utc: new Date().toISOString() });
	save();
	console.log(name);
}
const server = spawn(process.execPath, ["scripts/town.ts", "--port", "0"], {
	env: { ...process.env, STUDIO_PROJECT_STATE: state },
	windowsHide: true,
	stdio: ["ignore", "pipe", "pipe", "ipc"],
});
let stderr = "";
server.stderr.on("data", (b) => {
	stderr = (stderr + b.toString()).slice(-4000);
});
const ended = once(server, "exit");
let browser, frame, page;
try {
	const origin = await Promise.race([
		once(server.stdout, "data").then(([b]) => b.toString().trim()),
		ended.then(() => {
			throw Error(stderr);
		}),
	]);
	if (!resume && key === "subtitle") {
		report.baseline = await subtitleOracle(repo, fixture.base);
		assert.ok(report.baseline.some((x) => !x.passed));
	} else if (!resume) {
		const p = JSON.parse(readFileSync(join(repo, "studio-app.json")));
		report.baseline = await appChecks(
			repo,
			fixture.base,
			p,
			AbortSignal.timeout(90000),
		);
		assert.equal(report.baseline.passed, false);
	}
	if (!resume) step("Reproduced failure on frozen baseline");
	browser = await chromium.launch({ channel: "msedge" });
	const ctx = await browser.newContext({
		viewport: { width: 1360, height: 900 },
	});
	page = await ctx.newPage();
	page.on("websocket", (ws) =>
		ws.on("framereceived", (f) => {
			frame = JSON.parse(String(f.payload));
		}),
	);
	const btn = (name) => page.getByRole("button", { name, exact: true });
	const wait = async (pred, ms = 300000) => {
		const end = Date.now() + ms;
		while (Date.now() < end) {
			const t = frame?.town;
			if (
				t?.error ||
				t?.tasks.some((x) => ["FAILED", "NEEDS_ATTENTION"].includes(x.status))
			)
				throw Error(t.error || JSON.stringify(t.tasks));
			if (t && pred(t)) return t;
			const alert = page.getByRole("alert");
			if ((await alert.count()) && (await alert.isVisible()))
				throw Error(await alert.innerText());
			await page.waitForTimeout(150);
		}
		throw Error("Timed out at " + JSON.stringify(frame?.town?.tasks));
	};
	await page.goto(origin);
	if (!resume) {
		await btn("New project").click();
		await page.getByLabel("Local repository path").fill(repo);
		await btn("Inspect repository").click();
		await page.getByRole("checkbox").first().waitFor();
		await page
			.getByLabel("Talk to Captain", { exact: true })
			.fill(frozen.brief[key]);
		await btn("Ask Captain for a plan").click();
		await wait((t) => t.brief === frozen.brief[key] && !t.approved, 380000);
		report.mission = frame.town.id;
		assert.ok(frame.town.tasks.every((t) => !t.run));
		report.plan = frame.town.tasks;
		step("Captain proposed a real plan");
		const approve = async () => {
			await btn("Approve plan").click();
			await btn("Prepare interface").click();
			await btn("Approve interface").click();
			await wait((t) => t.actions.includes("start"));
		};
		await approve();
		if (key === "lending") {
			await btn("Steer workers").click();
			const selected = page.getByLabel("Task", { exact: true });
			const task = (file) => frame.town.tasks.find((x) => x.file === file);
			await selected.selectOption(task("03-view.mjs").id);
			await page.getByLabel("Assigned role").selectOption("frontend");
			await page
				.getByLabel("Instruction for the next worker turn")
				.fill(frozen.change.instruction);
			await page
				.getByLabel("Pipeline input arguments (JSON)")
				.fill(JSON.stringify(frozen.change.args));
			await page
				.getByLabel("Expected stage outputs (JSON)")
				.fill(JSON.stringify(frozen.change.expected));
			await btn("Review impact").click();
			await btn("Apply revision for approval").waitFor();
			await btn("Start selected worker").click();
			await wait((t) =>
				t.tasks.some(
					(x) => x.file === "03-view.mjs" && x.status === "GENERATING",
				),
			);
			report.oldRun = task("03-view.mjs").run;
			await btn("Apply revision for approval").click();
			await wait((t) => t.revision === 2 && !t.busy);
			assert.equal(frame.town.approved, false);
			assert.ok(
				frame.town.change.previousTasks.some(
					(t) => t.run === report.oldRun && t.status === "STALE",
				),
			);
			step("Applied overdue filter revision during the real frontend turn");
			await btn("Review revised plan").click();
			await approve();
		}
	} else {
		await btn("Mission control").click();
		assert.equal(frame.town.id, report.mission);
		const failed = frame.town.tasks.filter((t) => t.status === "FAILED");
		if (failed.length) {
			await btn("Steer workers").click();
			for (const t of failed) {
				await page.getByLabel("Task", { exact: true }).selectOption(t.id);
				await btn("Retry selected worker").click();
				await btn("Start selected worker").waitFor();
			}
			await page.keyboard.press("Escape");
			await btn("Mission control").click();
			step("Retried within original mission budget");
		}
	}
	if (frame.town.actions.includes("start"))
		await btn("Dispatch workers").click();
	if (!frame.town.sha) {
		await wait((t) => t.actions.includes("integrate"), 500000);
		step("Independently tested scoped worker candidates");
		await btn("Integrate candidates").click();
		await wait((t) => t.actions.includes("verify"));
		step("Integrated candidates");
	}
	const recorded = (kind) => frame.town.events.some((e) => e.kind === kind);
	if (!recorded("CHECKS_RECORDED")) await btn("Run proof checks").click();
	await wait((t) => t.events.some((e) => e.kind === "CHECKS_RECORDED"));
	if (!recorded("GUARDIAN_REVIEWED"))
		await btn("Request Guardian review").click();
	await wait((t) => t.events.some((e) => e.kind === "GUARDIAN_REVIEWED"));
	if (!recorded("DELIVERY_CHECKED")) await btn("Check delivery").click();
	await wait((t) => t.events.some((e) => e.kind === "DELIVERY_CHECKED"));
	const sha = frame.town.sha;
	report.sha = sha;
	await btn("Review combined diff").click();
	await page.locator("pre.diff").waitFor();
	const diff = await page.locator("pre.diff").innerText();
	writeFileSync(join(out, "tested.patch"), diff.trimEnd() + "\n");
	await page.screenshot({ path: join(out, "diff.png") });
	await page.keyboard.press("Escape");
	await btn("Mission control").click();
	await btn("Preview and export").click();
	const store = new Missions(state);
	let work;
	try {
		const v = store.view(report.mission);
		work = join(state, v.integration.workspace, "workspace");
		report.final = store.proofs.finalReceipt(
			{ id: v.id, plan: v.digest, contract: v.contract.digest, sha },
			frame.town.release.artifact,
		);
		report.finalChecks = report.final.evidence.proof.components.map((c) => ({
			task: c.task,
			native: c.proof.native.counts,
			assertions: c.proof.oracle.assertions,
		}));
		report.guardian = report.final.report.guardian;
		report.workers = [];
		for (const task of v.tasks.filter((t) => t.run)) {
			const r = review(state, task.run);
			assert.equal(r.record.mode, "LOCAL_QWEN");
			assert.ok(!r.baseline.passed && r.verified.passed);
			report.workers.push({
				task: task.check,
				role: task.role,
				run: task.run,
				sha: task.candidate,
				before: r.baseline.oracle.assertions,
				after: r.verified.oracle.assertions,
			});
			writeFileSync(join(out, task.check + ".patch"), r.diff);
		}
		if (key === "lending") {
			assert.ok(v.tasks.some((t) => t.role === "connector" && t.run));
			assert.ok(v.tasks.some((t) => t.role === "backend" && t.run));
			assert.ok(v.tasks.some((t) => t.role === "frontend" && t.run));
		}
	} finally {
		store.close();
	}
	if (key === "lending") {
		await btn("Start isolated preview").click();
		const link = page.getByRole("link", {
			name: "Open candidate preview",
			exact: false,
		});
		await link.waitFor({ timeout: 90000 });
		const child = await ctx.newPage();
		report.browser = await lendingOracle(
			child,
			await link.getAttribute("href"),
		);
		await child.screenshot({ path: join(out, "app.png") });
		await child.close();
		await btn("Stop preview").click();
		await wait((t) => !t.release.preview);
	} else {
		report.holdout = await subtitleOracle(work, sha);
		assert.ok(report.holdout.every((c) => c.passed));
	}
	if (frame.town.release.decision !== "approved")
		await btn("Approve delivery").click();
	await wait((t) => t.release.decision === "approved");
	const d = page.waitForEvent("download");
	await btn("Download verified ZIP").click();
	const zip = join(out, "candidate.zip");
	await (await d).saveAs(zip);
	report.zip = sha256(readFileSync(zip));
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-replay7-"));
	try {
		const names = execFileSync("tar", ["-tf", zip], { encoding: "utf8" })
			.trim()
			.split(/\r?\n/);
		const files = git(work, "ls-tree", "-r", "--name-only", sha)
			.trim()
			.split("\n");
		assert.deepEqual(
			names.toSorted(),
			[
				...files,
				"AGENTVERSE-README.txt",
				"AGENTVERSE-DELIVERY.json",
			].toSorted(),
		);
		execFileSync("tar", ["-xf", zip, "-C", temp.path]);
		for (const f of files)
			assert.equal(
				readFileSync(join(temp.path, f), "utf8"),
				git(work, "show", sha + ":" + f),
			);
		git(temp.path, "init", "-q", "-b", "main");
		git(temp.path, "add", "--", ...files);
		git(temp.path, "commit", "-qm", "Replay exported source");
		const head = git(temp.path, "rev-parse", "HEAD").trim();
		assert.equal(
			git(temp.path, "rev-parse", "HEAD^{tree}"),
			git(work, "rev-parse", sha + "^{tree}"),
		);
		if (key === "lending") {
			const profile = JSON.parse(
				readFileSync(join(temp.path, "studio-app.json")),
			);
			report.exportHttp = await appChecks(
				temp.path,
				head,
				profile,
				AbortSignal.timeout(90000),
			);
			assert.ok(report.exportHttp.passed);
			const view = new AppPreview();
			try {
				const url = await view.start(
					temp.path,
					head,
					profile,
					() => true,
					AbortSignal.timeout(120000),
				);
				const child = await ctx.newPage();
				report.exportBrowser = await lendingOracle(child, url);
				await child.close();
			} finally {
				await view.stop();
			}
		} else {
			report.exportHoldout = await subtitleOracle(temp.path, head);
			assert.ok(report.exportHoldout.every((c) => c.passed));
		}
	} finally {
		temp.remove();
	}
	assert.equal(git(repo, "rev-parse", "HEAD").trim(), fixture.base);
	assert.equal(git(repo, "status", "--porcelain"), "");
	report.originalClean = true;
	step("Independently replayed exported tree");
	report.result = "PASS";
} catch (e) {
	report.error = e.message;
	console.error(e.message);
	if (page)
		await page.screenshot({ path: join(out, "failure.png") }).catch(() => {});
	process.exitCode = 1;
} finally {
	report.finished = new Date().toISOString();
	save();
	await browser?.close();
	if (server.connected) server.send("close");
	await ended;
}
