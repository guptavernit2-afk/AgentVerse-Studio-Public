import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright-core";
import { git, sha256 } from "../src/fixture.ts";
import { copyState } from "../src/backup.ts";
import { Projects } from "../src/projects.ts";
import { assembleIdeaPlan, ideaRules } from "../src/idea-plan.ts";

const specs = [
	{
		key: "workshop",
		repo: "workshop",
		idea: "Plan a workshop signup desk with two seats. Put the third guest on a waiting list. When a seated guest cancels, promote the first waiting guest. Show both lists.",
		reject: true,
		checks: [
			{ name: "two seats", index: 0, combined: [/two|2/i, /seat/i] },
			{
				name: "third signup joins waiting list",
				index: 1,
				combined: [/third|3rd|three|3/i],
				expect: [
					/(?:add|put|plac|join|assign|goes|enter|mov|sent|on|to).{0,55}wait|waits? (?:for|until)/i,
				],
				forbidden: [/cancel/i],
			},
			{
				name: "first waiting guest takes cancelled seat",
				index: 2,
				when: [/cancel/i],
				expect: [/first|front|next/i, /promot|seat|mov/i],
				forbidden: [/seat.{0,18}(?:now |remain[s]? |still |is )empty/i],
			},
			{
				name: "both lists visible",
				index: 3,
				combined: [
					/both|waiting.*seat|seat.*waiting/i,
					/show|display|view|see|visible/i,
				],
			},
		],
	},
	{
		key: "rain",
		repo: "rain",
		idea: "Plan a rain journal. Record rainfall in millimeters by date and display a seven-day total. Entries of 3 mm and 7 mm in one week should total 10 mm. Reject negative measurements.",
		reject: false,
		checks: [
			{
				name: "dated measurements and weekly display",
				index: 1,
				combined: [
					/date|day|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d|\d{4}-\d{2}-\d{2}/i,
					/millimeter|mm/i,
					/total|sum/i,
				],
			},
			{
				name: "seven-day total",
				index: 2,
				combined: [/week|seven.day|7.day/i, /\b3\b|three/i, /\b7\b|seven/i],
				expect: [/\b10\b|ten/i],
				forbidden: [/does not meet|not equal|not meet/i],
			},
			{
				name: "negative measurement rejection",
				index: 3,
				combined: [/negative|below zero|less than zero|-[0-9]/i],
				expect: [/reject|error|invalid|prevent|cannot|not allow|refus/i],
				forbidden: [/negative (?:measurement|value|amount) of 0\b/i],
			},
		],
	},
];
const parent = process.env.STUDIO_SHOWCASE_ROOT ?? tmpdir();
const root = mkdtempSync(join(parent, "idea-trials-")),
	out = resolve(".phase-output");
mkdirSync(out, { recursive: true });
const record = {
	result: "FAIL",
	platformCommit: git(process.cwd(), "rev-parse", "HEAD").trim(),
	startedUtc: new Date().toISOString(),
	mode: "LOCAL_QWEN",
	projects: [],
};
function save() {
	writeFileSync(
		join(out, "phase8a-ideas.json"),
		JSON.stringify(record, null, 2) + "\n",
	);
}
function inventory(repo) {
	const rows = [];
	function walk(prefix) {
		for (const entry of readdirSync(join(repo, prefix), {
			withFileTypes: true,
		}).sort((a, b) => a.name.localeCompare(b.name))) {
			const path = prefix + entry.name;
			assert.ok(entry.isFile() || entry.isDirectory());
			rows.push([
				path,
				entry.isDirectory() ? "dir" : sha256(readFileSync(join(repo, path))),
			]);
			if (entry.isDirectory()) walk(path + "/");
		}
	}
	walk("");
	return {
		entries: rows.length,
		digest: sha256(JSON.stringify(rows)),
		head: git(repo, "rev-parse", "--revs-only", "HEAD").trim() || null,
	};
}
function workerState(state) {
	const count = (file, sql) => {
		if (!existsSync(join(state, file))) return 0;
		const db = new DatabaseSync(join(state, file), { readOnly: true });
		try {
			return db.prepare(sql).get().n;
		} finally {
			db.close();
		}
	};
	const counts = {
		reservations: count(
			"missions.sqlite",
			"SELECT COUNT(*) n FROM history WHERE kind='LEASE_RESERVED'",
		),
		runs: count("studio.sqlite", "SELECT COUNT(*) n FROM runs"),
		workerDirectories: readdirSync(state, { withFileTypes: true }).filter(
			(e) => e.isDirectory() && !e.name.endsWith("-captain"),
		).length,
	};
	assert.deepEqual(counts, { reservations: 0, runs: 0, workerDirectories: 0 });
	return counts;
}
let browser;
try {
	const fixtures = specs.map((s) => {
		const repo = join(root, s.repo),
			state = join(root, s.key + "-state");
		mkdirSync(repo);
		mkdirSync(state);
		git(repo, "init", "-q", "-b", "main");
		if (!s.reject) {
			writeFileSync(join(repo, "README.md"), "# Rain journal\n");
			git(repo, "add", "README.md");
			git(repo, "commit", "-qm", "Fresh repository");
		}
		return { ...s, repo, state, before: inventory(repo) };
	});
	writeFileSync(
		join(root, "inputs.json"),
		JSON.stringify(
			fixtures.map((f) => ({
				idea: f.idea,
				before: f.before,
				checks: f.checks.map((c) =>
					Object.fromEntries(
						Object.entries(c).map(([k, v]) => [
							k,
							Array.isArray(v) ? v.map(String) : v,
						]),
					),
				),
			})),
			null,
			2,
		),
	);
	browser = await chromium.launch({ channel: "msedge" });
	for (const f of fixtures) {
		const result = { key: f.key, idea: f.idea, before: f.before };
		record.projects.push(result);
		save();
		try {
			const server = spawn(
				process.execPath,
				["scripts/town.ts", "--port", "0"],
				{
					windowsHide: true,
					env: { ...process.env, STUDIO_PROJECT_STATE: f.state },
					stdio: ["ignore", "pipe", "pipe", "ipc"],
				},
			);
			const ended = once(server, "exit");
			const ctx = await browser.newContext(),
				page = await ctx.newPage();
			page.setDefaultTimeout(15000);
			let frame;
			try {
				const origin = await Promise.race([
					once(server.stdout, "data").then(([b]) => b.toString().trim()),
					ended.then(() => {
						throw Error("Town exited before listening");
					}),
				]);
				page.on("websocket", (ws) =>
					ws.on("framereceived", (m) => {
						frame = JSON.parse(String(m.payload));
					}),
				);
				await page.goto(origin);
				const btn = (name) => page.getByRole("button", { name, exact: true });
				await btn("New project").click();
				await page.getByLabel("Local repository path").fill(f.repo);
				await btn("Inspect repository").click();
				await page.getByText("Describe your app.", { exact: false }).waitFor();
				assert.equal(await page.getByRole("checkbox").count(), 0);
				await page.getByLabel("Talk to Captain", { exact: true }).fill(f.idea);
				const reply = page.waitForResponse(
					(r) => r.url().endsWith("/api/project/idea"),
					{ timeout: 380000 },
				);
				await btn("Ask Captain for a plan").click();
				const planned = await reply;
				assert.equal(
					planned.status(),
					201,
					"Captain response: " + (await planned.text()).slice(0, 350),
				);
				const panel = page.getByRole("region", { name: "Captain idea plan" });
				await panel.waitFor();
				await btn("Reject idea plan").waitFor();
				assert.equal(frame.town.idea.decision, "pending");
				assert.equal(frame.town.mode, "LOCAL_QWEN");
				assert.equal(frame.town.brief, f.idea);
				assert.deepEqual(frame.town.actions, ["approve", "reject-plan"]);
				const id = frame.town.id,
					db = new DatabaseSync(join(f.state, "ideas.sqlite"), {
						readOnly: true,
					});
				let raw;
				try {
					raw = JSON.parse(
						db.prepare("SELECT body FROM idea_plan WHERE id=?").get(id).body,
					);
				} finally {
					db.close();
				}
				const replies = new Map();
				for (const [index, turn] of raw.attempts.entries()) {
					replies.set(
						turn.stage,
						readFileSync(
							join(
								f.state,
								id + "-captain",
								"response-" + (index + 1) + ".txt",
							),
							"utf8",
						),
					);
					for (const [file, hash] of [
						["prompt", turn.promptHash],
						["response", turn.responseHash],
					])
						assert.equal(
							sha256(
								readFileSync(
									join(
										f.state,
										id + "-captain",
										file + "-" + (index + 1) + ".txt",
									),
								),
							),
							hash,
						);
				}
				assert.deepEqual(
					assembleIdeaPlan(ideaRules(f.idea), replies),
					frame.town.idea.plan,
				);
				Object.assign(result, {
					id,
					digest: frame.town.digest,
					plan: raw.plan,
					attempts: raw.attempts,
					filesSelected: 0,
					testFixturesSupplied: 0,
				});
				save();
				result.acceptance = f.checks.map((check) => {
					const { when, expect } = raw.plan.examples[check.index];
					const combined = when + " " + expect;
					return {
						name: check.name,
						passed:
							(check.when ?? []).every((r) => r.test(when)) &&
							(check.expect ?? []).every((r) => r.test(expect)) &&
							(check.combined ?? []).every((r) => r.test(combined)) &&
							!(check.forbidden ?? []).some((r) => r.test(combined)),
					};
				});
				save();
				assert.deepEqual(inventory(f.repo), f.before);
				result.afterPlanning = inventory(f.repo);
				const post = (path, body) =>
					page.evaluate(
						async ({ path, body }) => {
							const r = await fetch(path, {
								method: "POST",
								headers: { "Content-Type": "application/json", "X-Town": "1" },
								body: JSON.stringify(body),
							});
							return r.status;
						},
						{ path, body },
					);
				const request = {
					epoch: frame.epoch,
					digest: frame.town.digest,
					contract: null,
				};
				result.dispatchDenied = await post("/api/command", {
					...request,
					action: "start",
				});
				assert.equal(result.dispatchDenied, 409);
				assert.equal(
					await post("/api/command", {
						...request,
						digest: "stale",
						action: "approve",
					}),
					409,
				);
				if (f.reject) {
					await btn("Reject idea plan").click();
					await panel.getByText("Plan rejected.", { exact: true }).waitFor();
					result.approvalAfterRejection = await post("/api/command", {
						...request,
						action: "approve",
					});
					assert.equal(result.approvalAfterRejection, 409);
				} else {
					const backup = join(root, "test-backup"),
						restore = join(root, "approval-test-copy");
					await copyState(f.state, backup, false);
					await copyState(backup, restore, true);
					const copy = new Projects(restore).resume();
					try {
						copy.command("approve", frame.town.digest, null);
						assert.equal(copy.snapshot().idea.decision, "approved");
						assert.throws(() => copy.command("start", frame.town.digest, null));
						result.approvalCopy = workerState(restore);
					} finally {
						await copy.close();
					}
				}
				await page.reload();
				await panel
					.getByText(
						f.reject ? "Plan rejected." : "Awaiting your plan decision.",
						{ exact: true },
					)
					.waitFor();
				await panel.getByText("Proposed files and assignments").click();
				await panel.screenshot({
					path: join(out, "phase8a-" + f.key + ".png"),
				});
			} finally {
				await ctx.close();
				if (server.connected) server.send("close");
				await ended;
			}
			const reopened = new Projects(f.state).resume();
			try {
				result.decision = reopened.snapshot().idea.decision;
				assert.equal(result.decision, f.reject ? "rejected" : "pending");
				assert.equal(reopened.snapshot().digest, result.digest);
			} finally {
				await reopened.close();
			}
			result.afterDecision = inventory(f.repo);
			assert.deepEqual(result.afterDecision, f.before);
			result.workers = workerState(f.state);
			assert.ok(
				result.acceptance.every((c) => c.passed),
				"Captain examples missed requested behavior: " +
					JSON.stringify(result.acceptance),
			);
			save();
			console.log(f.key, result.decision);
		} catch (e) {
			result.error = String(e.message).split("\n")[0].slice(0, 360);
			console.error(f.key, result.error);
			save();
		}
	}
	const failed = record.projects.filter((p) => p.error);
	if (failed.length)
		throw Error(
			"Planning trial failed: " +
				failed.map((p) => p.key + " " + p.error).join(", "),
		);
	assert.notDeepEqual(
		record.projects[0].plan.examples,
		record.projects[1].plan.examples,
	);
	assert.notEqual(record.projects[0].plan.title, record.projects[1].plan.title);
	record.result = "PASS";
} catch (e) {
	record.error = String(e.message).split("\n")[0].slice(0, 500);
	throw e;
} finally {
	record.finishedUtc = new Date().toISOString();
	save();
	writeFileSync(join(out, "phase8a-private-root.txt"), root);
	await browser?.close();
}
