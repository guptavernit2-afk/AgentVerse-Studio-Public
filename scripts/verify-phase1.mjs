import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { release } from "node:os";
import { join, resolve } from "node:path";

const phase = process.argv.at(-1);
const form = phase === "8d" || phase === "8d-offline";
const journal = form || phase === "8c" || phase === "8c-offline";
const baseline = journal || phase === "8b" || phase === "8b-offline";
const idea = baseline || phase === "8a" || phase === "8a-offline";
const phase7 = idea || phase === "7" || phase === "7-offline";
const phase6 = phase7 || phase === "6" || phase === "6-offline";
const intake = phase6 || phase === "6-intake" || phase === "6-intake-offline";
const phase5 = intake || phase === "5" || phase === "5-offline";
const phase4 = phase5 || phase === "4" || phase === "4-offline";
const phase3 = phase4 || phase === "3" || phase === "3-offline";
const phase2 = phase3 || phase === "2" || phase === "2-offline";
const full = [
	"1",
	"2",
	"3",
	"4",
	"5",
	"6-intake",
	"6",
	"7",
	"8a",
	"8b",
	"8c",
	"8d",
].includes(phase);
const output = resolve(".phase-output");
mkdirSync(output, { recursive: true });
const report = {
	result: "FAIL",
	gate: phase,
	platformCommit: execFileSync("git", ["rev-parse", "HEAD"], {
		encoding: "utf8",
	}).trim(),
	environment: {
		platform: process.platform,
		release: release(),
		node: process.version,
	},
	startedUtc: new Date().toISOString(),
	steps: [],
};
function execute(name, args, kind) {
	const p = spawnSync(process.execPath, args, {
		encoding: "utf8",
		windowsHide: true,
		timeout: ["scripts/project-e2e.mjs", "scripts/idea-e2e.mjs"].includes(
			args[0],
		)
			? 960000
			: phase4
				? 420000
				: 240000,
		maxBuffer: 1024 * 1024,
	});
	const display = args[0]?.startsWith("scripts/attest-phase")
		? args.map((v, i) =>
				i === 0 ? v : i % 2 === 1 ? "<private-state>" : "<id>",
			)
		: args;
	const step = { name, argv: ["node", ...display], exit: p.status };
	report.steps.push(step);
	if (p.error || p.status !== 0)
		throw new Error(
			`${name} failed: ${p.error?.message ?? (p.stdout + p.stderr).slice(-1800)}`,
		);
	if (kind === "tap") {
		const counts = {};
		for (const key of [
			"tests",
			"pass",
			"fail",
			"cancelled",
			"skipped",
			"todo",
		]) {
			const match = new RegExp(`^# ${key} (\\d+)\\s*$`, "m").exec(p.stdout);
			assert.ok(match);
			counts[key] = Number(match[1]);
		}
		assert.ok(
			counts.tests > 0 &&
				counts.tests === counts.pass &&
				counts.fail + counts.skipped + counts.cancelled + counts.todo === 0,
		);
		step.counts = counts;
		step.cases = p.stdout.split(/\r?\n/).filter((s) => /^ok \d+ - /.test(s));
	}
	console.log(`${name} exit=${p.status}`);
	return p.stdout;
}
try {
	execute("Gate 0A", ["scripts/verify.mjs", "0A"]);
	const previous = JSON.parse(readFileSync(join(output, "gate-0a.json")));
	assert.equal(previous.result, "PASS");
	assert.equal(previous.candidate, report.platformCommit);
	execute("Protected suite tamper control", ["scripts/check-gate-failure.mjs"]);
	execute(
		"Phase 1 offline regressions",
		["--test", "--test-reporter=tap", "tests/phase1.test.ts"],
		"tap",
	);
	if (full) {
		execute(
			"Docker MOCK and cancellation",
			["--test", "--test-reporter=tap", "tests/phase1-docker.test.ts"],
			"tap",
		);
		const state = process.env.STUDIO_PHASE1_STATE,
			id = process.env.STUDIO_PHASE1_RUN;
		if (!state || !id)
			throw new Error("A completed local run is required for the full gate");
		const proof = JSON.parse(
			execute("Replay exact real-model candidate", [
				"scripts/attest-phase1.ts",
				state,
				id,
			]),
		);
		assert.equal(proof.mode, "LOCAL_QWEN");
		assert.equal(proof.result, "PASS");
		writeFileSync(
			join(output, "phase1-local.json"),
			`${JSON.stringify(proof, null, 2)}\n`,
		);
		report.live = {
			id,
			base: proof.base,
			candidate: proof.candidate,
			patchSha256: proof.patchSha256,
		};
	} else report.live = "NOT RUN in offline lane";
	if (phase2) {
		execute(
			"Phase 2 planner and scheduler controls",
			["--test", "--test-reporter=tap", "tests/phase2.test.ts"],
			"tap",
		);
		if (full) {
			const names = [
				"STUDIO_PHASE2_STATE",
				"STUDIO_PHASE2_MISSION",
				"STUDIO_PHASE2_HOLDOUT_STATE",
				"STUDIO_PHASE2_HOLDOUT",
			];
			const fixtures = names.map((key) => {
				if (!process.env[key]) throw new Error(`Missing ${key}`);
				return process.env[key];
			});
			const evidence = JSON.parse(
				execute("Replay local planner and two independent coding candidates", [
					"scripts/attest-phase2.ts",
					...fixtures,
				]),
			);
			assert.equal(evidence.result, "PASS");
			writeFileSync(
				join(output, "phase2-local.json"),
				`${JSON.stringify(evidence, null, 2)}\n`,
			);
			report.phase2Mission = evidence.live.id;
		}
	}
	if (phase3) {
		execute(
			"Phase 3 Git and contract controls",
			["--test", "--test-reporter=tap", "tests/phase3.test.ts"],
			"tap",
		);
		if (full) {
			execute(
				"Phase 3 merged failure and crash controls",
				["--test", "--test-reporter=tap", "tests/phase3-docker.test.ts"],
				"tap",
			);
			if (!process.env.STUDIO_PHASE3_FIXTURE)
				throw Error("Missing private Phase 3 fixture");
			const result = JSON.parse(
				execute("Independent replay of both merged local-model trees", [
					"scripts/attest-phase3.ts",
					process.env.STUDIO_PHASE3_FIXTURE,
				]),
			);
			assert.equal(result.result, "PASS");
			writeFileSync(
				join(output, "phase3-local.json"),
				`${JSON.stringify(result, null, 2)}\n`,
			);
			report.integrated = result.live.sha;
		}
	}
	if (phase4) {
		if (full)
			execute(
				"Phase 4 repair and manual evidence controls",
				["--test", "--test-reporter=tap", "tests/phase4-docker.test.ts"],
				"tap",
			);
		execute(
			"Proof registry, review boundary and invariants",
			["--test", "--test-reporter=tap", "tests/phase4.test.ts"],
			"tap",
		);
		if (full) {
			const result = JSON.parse(
				execute(
					"Exact-criterion proof, missing-proof denial and independent local Guardian",
					["scripts/attest-phase4.ts", process.env.STUDIO_PHASE3_FIXTURE],
				),
			);
			assert.equal(result.result, "PASS");
			writeFileSync(
				join(output, "phase4-local.json"),
				JSON.stringify(result, null, 2) + "\n",
			);
		}
	}
	if (phase5) {
		execute(
			"Town event and session controls",
			["--test", "--test-reporter=tap", "tests/phase5.test.ts"],
			"tap",
		);
		if (full) {
			for (const mode of ["mock", "live"])
				execute("Browser lifecycle " + mode, ["scripts/town-e2e.mjs", mode]);
		}
	}
	if (intake) {
		execute(
			"Repo intake and protected scope",
			["--test", "--test-reporter=tap", "tests/project.test.mjs"],
			"tap",
		);
		if (full)
			execute("Fresh repo through the local Captain and delivery", [
				"scripts/project-e2e.mjs",
			]);
	}
	if (phase6) {
		execute(
			"Requirement revisions, retry and preview isolation",
			["--test", "--test-reporter=tap", "tests/steering.test.mjs"],
			"tap",
		);
		if (full)
			execute("Live mid-run revision, isolated preview, export and restore", [
				"scripts/project-e2e.mjs",
				"--steer",
			]);
	}
	if (phase7) {
		execute(
			"Backup integrity, restore and HTTP enrollment",
			["--test", "--test-reporter=tap", "tests/phase7.test.mjs"],
			"tap",
		);
		if (full) {
			execute(
				"Isolated full-stack runtime, restart and host crash",
				["--test", "--test-reporter=tap", "tests/http-app.test.mjs"],
				"tap",
			);
			execute("20 tasks, 1000 events, UI latency and reconnect", [
				"scripts/phase7-performance.mjs",
			]);
			report.phase7 = JSON.parse(
				execute("Independent two-project replay and cold restore", [
					"scripts/attest-phase7.mjs",
				]),
			);
			assert.equal(report.phase7.result, "PASS");
		}
	}
	if (idea) {
		execute(
			"Fresh repository, plan scope and stale intake controls",
			["--test", "--test-reporter=tap", "tests/idea.test.mjs"],
			"tap",
		);
		if (full) {
			execute(
				"Two fresh ideas, real Captain, rejection and zero worker dispatch",
				["scripts/idea-e2e.mjs"],
			);
			const outcome = JSON.parse(
				readFileSync(join(output, "phase8a-ideas.json")),
			);
			assert.equal(outcome.result, "PASS");
			report.ideaPlans = outcome.projects.map((p) => ({
				id: p.id,
				digest: p.digest,
				decision: p.decision,
			}));
		}
	}
	if (baseline) {
		execute(
			"Generated test vector and boundary controls",
			["--test", "--test-reporter=tap", "tests/journal-tests.test.mjs"],
			"tap",
		);
		if (full) {
			execute("Approved frozen suite replay and independent browser controls", [
				"scripts/attest-idea-baseline.mjs",
			]);
			report.baseline = JSON.parse(
				readFileSync(join(output, "8b-replay.json"), "utf8"),
			);
			assert.equal(report.baseline.result, "PASS");
		}
	}
	if(journal){
		execute("Build provenance and preview evidence controls",["--test","--test-reporter=tap","tests/journal-build.test.mjs"],"tap");
		if(full)report.journal=JSON.parse(execute("Replay five frozen browser tests and SQLite restart",["scripts/attest-journal-build.mjs"]));
	}
	if (form) {
		execute("MOCK form plan and dispatch controls",["--test","--test-reporter=tap","tests/form-build.test.mjs"],"tap");
		if (full) report.forms=JSON.parse(execute("Replay both approved app diffs with independent API and browser checks",["scripts/attest-form-build.mjs"]));
	}
	report.result = "PASS";
} catch (e) {
	report.error = e.message;
	console.error(e.message);
	process.exitCode = 1;
} finally {
	report.finishedUtc = new Date().toISOString();
	writeFileSync(
		join(
			output,
			form ? "gate-8d.json" : journal ? "gate-8c.json" : baseline
				? "gate-8b.json"
				: idea
					? "gate-8a.json"
					: phase7
						? "gate-phase7.json"
						: phase6
							? "gate-phase6.json"
							: intake
								? "gate-project-intake.json"
								: phase5
									? "gate-phase5.json"
									: phase4
										? "gate-phase4.json"
										: phase3
											? "gate-phase3.json"
											: phase2
												? "gate-phase2.json"
												: "gate-phase1.json",
		),
		`${JSON.stringify(report, null, 2)}\n`,
	);
	console.log(`Gate ${report.gate} ${report.result}`);
}
