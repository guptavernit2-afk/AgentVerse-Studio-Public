import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { release, tmpdir } from "node:os";
import { basename, dirname, join, resolve, delimiter } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2).filter((a) => a !== "--");
if (["1", "1-offline","2","2-offline","3","3-offline","4","4-offline","5","5-offline","6-intake","6-intake-offline","6","6-offline","7","7-offline","8a","8a-offline","8b","8b-offline","8c","8c-offline","8d","8d-offline"].includes(args.join(" "))) {
	await import("./verify-phase1.mjs");
	process.exit(process.exitCode ?? 0);
}
if (args.join(" ") !== "0A")
	throw new Error(
		"Choose 0A, 1-offline, 1, 2-offline, 2, 3-offline or 3.",
	);
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const out = resolve(".phase-output");
mkdirSync(out, { recursive: true });
const pnpm = process.env.STUDIO_PNPM_CLI || process.env.npm_execpath;
if (!pnpm || !/pnpm\.(c?js|mjs)$/i.test(basename(pnpm)))
	throw new Error(
		"Invoke via pinned pnpm or set STUDIO_PNPM_CLI to its JS entry",
	);
const scanner =
	process.env.STUDIO_GITLEAKS ||
	resolve(
		".tools/scanner",
		process.platform === "win32" ? "gitleaks.exe" : "gitleaks",
	);
const store = process.env.STUDIO_PNPM_STORE;
if (!store)
	throw new Error("STUDIO_PNPM_STORE must identify a prepared offline store");
const env = {
	...process.env,
	PATH: dirname(process.execPath) + delimiter + process.env.PATH,
	CI: "true",
	NO_COLOR: "1",
	FORCE_COLOR: "0",
	npm_config_update_notifier: "false",
};
const git = (...argv) =>
	execFileSync("git", argv, { encoding: "utf8", windowsHide: true }).trimEnd();
const scratch = mkdtempDisposableSync(join(tmpdir(), "studio-gate-"));
const report = {
	gate: "0A",
	mode: "MOCK",
	live: "NOT RUN",
	result: "FAIL",
	candidate: git("rev-parse", "HEAD"),
	startedUtc: new Date().toISOString(),
	environment: {
		os: process.platform,
		osRelease: release(),
		arch: process.arch,
		node: process.version,
		git: git("--version"),
	},
	steps: [],
};
const artifact = join(out, "gate-0a.json");
function save() {
	writeFileSync(artifact, `${JSON.stringify(report, null, 2)}\n`);
}
function sanitize(value) {
	let text = String(value);
	for (const [literal, placeholder] of [
		[scratch.path, "<scratch>"],
		[root, "<checkout>/"],
		[store, "<store>"],
		[tmpdir(), "<temp>"],
	]) {
		text = text
			.replaceAll(literal, placeholder)
			.replaceAll(literal.replaceAll("\\", "/"), placeholder);
	}
	return text;
}
function run(id, exe, argv, display, expected = 0) {
	const start = performance.now();
	const p = spawnSync(exe, argv, {
		env,
		encoding: "utf8",
		windowsHide: true,
		timeout: 120000,
		maxBuffer: 2 * 1024 * 1024,
	});
	const output = sanitize((p.stdout || "") + (p.stderr || ""));
	const step = {
		id,
		argv: display,
		exit: p.status,
		expected,
		durationMs: Math.round(performance.now() - start),
	};
	report.steps.push(step);
	if (p.error || p.status !== expected) {
		step.diagnostic = output.slice(-2200);
		throw new Error(`${id} failed: ${p.error?.message || output.slice(-1300)}`);
	}
	console.log(`${id} exit=${p.status}`);
	return { output, step };
}
function pm(id, argv) {
	return run(
		id,
		process.execPath,
		[pnpm, ...argv],
		["pnpm", ...argv.map((a) => (a === store ? "<store>" : a))],
	);
}
function requireCheck(condition, reason) {
	if (!condition) throw new Error(reason);
}
function observed(id, detail) {
	report.steps.push({ id, detail });
}
try {
	requireCheck(process.version === "v26.13.1", "Node version mismatch");
	requireCheck(
		!git("status", "--porcelain", "--untracked-files=all") &&
			!existsSync("node_modules"),
		"Fresh clean checkout without node_modules required",
	);
	const version = pm("pnpm-version", ["--version"]).output.trim();
	requireCheck(version === "11.25.0", "pnpm version mismatch");
	report.environment.pnpm = version;
	const gitleaks = run(
		"scanner-version",
		scanner,
		["version"],
		["gitleaks", "version"],
	).output.trim();
	requireCheck(gitleaks === "8.30.0", "Gitleaks version mismatch");
	report.environment.gitleaks = gitleaks;
	observed(
		"preflight",
		"Clean Git checkout; exact tools; node_modules absent.",
	);
	pm("frozen-install", [
		"install",
		"--offline",
		"--frozen-lockfile",
		"--ignore-scripts",
		"--store-dir",
		store,
	]);
	pm("lint", ["run", "lint"]);
	pm("typecheck", ["run", "typecheck"]);
	for (const id of ["unit", "integration", "security"]) {
		const { output, step } = pm(id, ["run", `test:${id}`]);
		const counts = {};
		for (const key of [
			"tests",
			"pass",
			"fail",
			"cancelled",
			"skipped",
			"todo",
		]) {
			const match = new RegExp(`^# ${key} (\\d+)\\s*$`, "m").exec(output);
			requireCheck(match, `Missing TAP count ${key} for ${id}`);
			counts[key] = Number(match[1]);
		}
		step.counts = counts;
		requireCheck(
			counts.tests > 0 &&
				counts.tests === counts.pass &&
				!counts.fail &&
				!counts.cancelled &&
				!counts.skipped &&
				!counts.todo,
			`Incomplete mandatory suite ${id}`,
		);
		step.cases = output
			.split(/\r?\n/)
			.filter((line) => /^ok \d+ - /.test(line));
	}
	pm("build", ["run", "build"]);
	const { exerciseFixture } = await import("../dist/fixture.js");
	report.fixture = exerciseFixture();
	observed(
		"built-fixture",
		"Compiled adapter; independent protected test at baseline and candidate. See fixture.",
	);
	const records = [
		"docs/adr/0001-stack.md",
		"docs/adr/0002-runtime.md",
		"docs/adr/0003-isolation.md",
		"docs/research/comparison.md",
		"docs/security/phase-0.md",
		"docs/phases/0a-plan.md",
		"AGENTS.md",
		"README.md",
	];
	for (const path of records)
		requireCheck(
			readFileSync(path, "utf8").trim().length > 0,
			`Missing record ${path}`,
		);
	requireCheck(
		createHash("sha256").update(readFileSync("PRD.md")).digest("hex") ===
			"c54536bfe287e8ef7df30ddac58621c7e9a992021f98f6949af8eb5a172fca0a",
		"PRD baseline changed",
	);
	observed("decision-records", records);
	const snapshot = join(scratch.path, "snapshot");
	mkdirSync(snapshot);
	const paths = git("ls-files", "-z").split("\0").filter(Boolean);
	for (const path of paths) {
		requireCheck(
			!/(^|\/)(\.env($|\.)|auth\.json$|\.npmrc$|runtime-data\/|\.tools\/|node_modules\/)|\.(pem|key|p12)$/i.test(
				path,
			),
			"Sensitive or generated tracked path",
		);
		requireCheck(
			lstatSync(path).isFile(),
			"Unexpected non-regular tracked entry",
		);
		const target = join(snapshot, path);
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(path, target);
	}
	function scan(id, src, expected = 0) {
		const opts = ["dir", "--no-banner", "--redact=100", "--exit-code=23", src];
		return run(
			id,
			scanner,
			opts,
			["gitleaks", ...opts.slice(0, -1), `<${id}>`],
			expected,
		);
	}
	scan("tracked-secret-scan", snapshot).step.files = paths.length;
	const canary = join(scratch.path, "scanner-control");
	mkdirSync(canary);
	writeFileSync(
		join(canary, "sample.txt"),
		["gh", "p_"].join("") +
			createHash("sha256")
				.update("offline synthetic detector fixture")
				.digest("hex")
				.slice(0, 36),
	);
	scan("scanner-positive-control", canary, 23);
	const evidence = join(scratch.path, "evidence");
	mkdirSync(evidence);
	writeFileSync(join(evidence, "sanitized.json"), JSON.stringify(report));
	scan("evidence-secret-scan", evidence);
	const matrix = JSON.parse(readFileSync("checks/gate-0a.json", "utf8"));
	for (const [gate, ids] of Object.entries(matrix)) {
		requireCheck(
			ids.length &&
				ids.every((id) => report.steps.some((step) => step.id === id)),
			`Missing evidence for ${gate}`,
		);
	}
	requireCheck(
		!git("status", "--porcelain", "--untracked-files=all"),
		"Gate modified tracked source",
	);
	report.result = "PASS";
} catch (error) {
	report.error = sanitize(error.message);
	console.error(report.error);
	process.exitCode = 1;
} finally {
	report.finishedUtc = new Date().toISOString();
	save();
	scratch.remove();
}
console.log(`Gate 0A ${report.result} | .phase-output/gate-0a.json`);
