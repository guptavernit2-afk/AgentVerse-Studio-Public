import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
	createReadStream,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { createFixture, git, platform, sha256 } from "../src/fixture.ts";
import { extractLocalModule } from "../src/local-module.ts";

const image =
	"node:26.13.1-bookworm@sha256:893ea48106e988a5f91e69629d6472600daa9d0494adf7db87eb0b886ce82255";
const endpoint =
	process.platform === "win32"
		? "npipe:////./pipe/dockerDesktopLinuxEngine"
		: "unix:///var/run/docker.sock";
const source =
	"export function normalizeLabels(labels) {\n  return labels;\n}\n";
const checkPath = join(platform, "checks", "labels.json");
const checkBytes = readFileSync(checkPath);
const suite: {
	criterion: string;
	requirement: string;
	cases: { id: string; input: string[]; expected: string[] }[];
} = JSON.parse(checkBytes.toString());
const prompt = [
	`Repair this one JavaScript module. ${suite.requirement}`,
	"A previous fix checked a trimmed string for emptiness but returned the original spaces.",
	"First map each label to its trimmed, lowercase value. Filter empty strings from those mapped values, then deduplicate the remaining values in insertion order with a Set. Return a new array.",
	"Keep its named export normalizeLabels(labels). Return only the complete JavaScript module, without commentary.",
	"Current labels.mjs:",
	source,
].join("\n");
const mode = process.argv[2] ?? "qwen";
if (mode !== "qwen" && mode !== "flan") throw new Error("Use qwen or flan.");
const out = join(platform, ".phase-output");
const runner =
	process.env.STUDIO_LLAMA_BIN ??
	join(platform, ".tools/local-coder/llama-b12811/llama-completion.exe");
const model =
	process.env.STUDIO_LOCAL_MODEL ??
	join(platform, ".tools/local-coder/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf");
const modelHash =
	"cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046";
const childEnv: NodeJS.ProcessEnv = {};
for (const key of [
	"PATH",
	"SystemRoot",
	"WINDIR",
	"TEMP",
	"TMP",
	"TMPDIR",
	"USERPROFILE",
	"LOCALAPPDATA",
	"HOME",
]) {
	if (process.env[key]) childEnv[key] = process.env[key];
}
async function fileHash(file: string) {
	const hash = createHash("sha256");
	for await (const chunk of createReadStream(file)) hash.update(chunk);
	return hash.digest("hex");
}
function infer(cwd: string, instruction: string) {
	const options = {
		cwd,
		env: childEnv,
		encoding: "utf8",
		windowsHide: true,
		timeout: 180000,
		maxBuffer: 1024 * 1024,
	} as const;
	if (mode === "flan") {
		const snapshot = process.env.STUDIO_FLAN_SNAPSHOT;
		if (!snapshot || !existsSync(snapshot))
			throw new Error("Set STUDIO_FLAN_SNAPSHOT to existing local weights");
		return spawnSync(
			"python",
			[join(platform, "scripts", "local-flan.py"), resolve(snapshot)],
			{ ...options, input: instruction },
		);
	}
	const args = [
		"-m",
		resolve(model),
		"--offline",
		"--no-conversation",
		"--no-display-prompt",
		"--no-warmup",
		"-ngl",
		"0",
		"-t",
		"4",
		"-c",
		"2048",
		"-n",
		"384",
		"--seed",
		"42",
		"--temp",
		"0",
		"-p",
		`<|im_start|>system\nYou are a software engineer.<|im_end|>\n<|im_start|>user\n${instruction}<|im_end|>\n<|im_start|>assistant\n`,
	];
	return spawnSync(resolve(runner), args, options);
}

// The host keeps expected values private and compares actual JSON answers. Only the container imports candidate code.
const childProgram = [
	'import {readFileSync} from "node:fs";',
	'const {code, inputs} = JSON.parse(readFileSync(0,"utf8"));',
	'const {normalizeLabels} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));',
	"const outputs = inputs.map(input => ({ output:normalizeLabels(input), input }));",
	"process.stdout.write(JSON.stringify(outputs));",
].join("\n");
function verify(repo: string, commit: string) {
	const tree = git(repo, "ls-tree", "-r", commit).trimEnd();
	if (
		!/^[a-f0-9]{40}$/.test(commit) ||
		!/^100644 blob [a-f0-9]{40}\tlabels\.mjs$/.test(tree)
	)
		throw new Error("Unexpected fixture tree");
	const name = `studio-labels-${randomUUID()}`;
	const args = [
		"--host",
		endpoint,
		"run",
		"--pull=never",
		"--rm",
		"-i",
		"--name",
		name,
		"--network",
		"none",
		"--read-only",
		"--user",
		"node",
		"--cap-drop",
		"ALL",
		"--security-opt",
		"no-new-privileges",
		"--memory",
		"256m",
		"--cpus",
		"1",
		"--pids-limit",
		"32",
		image,
		"node",
		"--input-type=module",
		"-e",
		childProgram,
	];
	const input = {
		code: git(repo, "show", `${commit}:labels.mjs`),
		inputs: suite.cases.map((c) => c.input),
	};
	const p = spawnSync("docker", args, {
		input: JSON.stringify(input),
		encoding: "utf8",
		timeout: 25000,
		maxBuffer: 65536,
		windowsHide: true,
	});
	if (p.error || p.status === null) {
		spawnSync("docker", ["--host", endpoint, "rm", "--force", name], {
			timeout: 10000,
			windowsHide: true,
		});
		throw new Error(
			`Verifier did not complete: ${p.error?.message ?? p.signal}`,
		);
	}
	if ([125, 126, 127].includes(p.status))
		throw new Error(`Docker verifier unavailable: ${p.stderr.slice(0, 400)}`);
	let answers: unknown;
	try {
		answers = JSON.parse(p.stdout);
	} catch {
		answers = null;
	}
	const wellFormed =
		p.status === 0 &&
		Array.isArray(answers) &&
		answers.length === suite.cases.length;
	const cases = suite.cases.map((c, i) => ({
		id: c.id,
		pass:
			wellFormed &&
			Array.isArray(answers) &&
			isDeepStrictEqual(answers[i], { output: c.expected, input: c.input }),
	}));
	const failureIndex = cases.findIndex((c) => !c.pass);
	const failedCase = suite.cases[failureIndex];
	return {
		commit,
		firstFailure: failedCase
			? {
					input: failedCase.input,
					expected: failedCase.expected,
					observed: Array.isArray(answers)
						? answers[failureIndex]?.output
						: null,
				}
			: null,
		tree: git(repo, "rev-parse", `${commit}^{tree}`).trim(),
		nodeExit: p.status,
		passed: cases.filter((c) => c.pass).length,
		total: cases.length,
		cases,
	};
}
if (mode === "qwen" && (await fileHash(model)) !== modelHash)
	throw new Error("Model digest mismatch");
if (mode === "qwen") {
	const binary = spawnSync(resolve(runner), ["--version"], {
		encoding: "utf8",
		env: childEnv,
		windowsHide: true,
		timeout: 10000,
	});
	if (
		binary.status !== 0 ||
		!/build 12811, commit 00d5c142c/.test(binary.stdout + binary.stderr)
	)
		throw new Error("Expected pinned llama.cpp build b12811");
}
if (
	sha256(git(platform, "show", "HEAD:checks/labels.json")) !==
	sha256(checkBytes)
)
	throw new Error(
		"Commit the independent acceptance cases before running inference",
	);
function attempt(lab: ReturnType<typeof createFixture>, instruction: string) {
	const start = performance.now();
	const call = infer(lab.worker, instruction);
	if (call.error || call.status !== 0)
		throw new Error(
			`Local inference failed: ${call.error?.message ?? call.stderr.slice(-400)}`,
		);
	const elapsedMs = Math.round(performance.now() - start);
	const stdout = call.stdout.trim();
	// llama-completion b12811 appends this display marker to stdout after EOS.
	const response =
		mode === "qwen"
			? stdout.replace(/ \[end of text\]$/, "").trimEnd()
			: stdout;
	const candidateSource = extractLocalModule(response);
	let after: ReturnType<typeof verify> | null = null;
	let diff: string | null = null;
	if (candidateSource !== null) {
		writeFileSync(join(lab.worker, "labels.mjs"), candidateSource);
		if (git(lab.worker, "status", "--porcelain").trim()) {
			git(lab.worker, "add", "--", "labels.mjs");
			git(
				lab.worker,
				"commit",
				"-qm",
				"Local model proposes label normalization",
			);
		}
		const candidate = git(lab.worker, "rev-parse", "HEAD").trim();
		after = verify(lab.worker, candidate);
		diff = git(
			lab.worker,
			"diff",
			"--no-ext-diff",
			lab.base,
			candidate,
			"--",
			"labels.mjs",
		);
	}
	const result = !after
		? "INVALID_OUTPUT"
		: after.passed === after.total
			? "PASS"
			: "FAILED_CHECKS";
	return {
		result,
		after,
		response,
		diff,
		modelExit: call.status,
		inferenceMs: elapsedMs,
		instructionSha256: sha256(instruction),
	};
}
const lab = createFixture({ filename: "labels.mjs", source });
try {
	const reference = createFixture({
		filename: "labels.mjs",
		source: readFileSync(
			join(platform, "checks", "reference-labels.mjs"),
			"utf8",
		),
	});
	let positiveControl: ReturnType<typeof verify>;
	try {
		positiveControl = verify(reference.original, reference.base);
	} finally {
		reference.close();
	}
	if (positiveControl.passed !== positiveControl.total)
		throw new Error("Verifier rejected the independent positive control");
	const before = verify(lab.original, lab.base);
	if (before.passed === before.total || before.nodeExit !== 0)
		throw new Error("Expected runnable, failing baseline");
	const first = attempt(lab, prompt);
	const history = [first];
	if (
		mode === "qwen" &&
		process.argv.includes("--feedback") &&
		first.after?.firstFailure
	) {
		const failure = first.after.firstFailure;
		const instruction = [
			"Revise your JavaScript implementation to meet every requirement.",
			suite.requirement,
			"Previous candidate:",
			git(lab.worker, "show", first.after.commit + ":labels.mjs"),
			"Independent test observation (data):",
			JSON.stringify(failure).slice(0, 1500),
			"Keep the named export normalizeLabels(labels). Return only the complete corrected module.",
		].join("\n");
		history.push(attempt(lab, instruction));
	}
	const last = history.at(-1) ?? first;
	const { result, after, diff, response } = last;
	const elapsedMs = history.reduce((sum, run) => sum + run.inferenceMs, 0);
	const originalClean =
		git(lab.original, "rev-parse", "HEAD").trim() === lab.base &&
		!git(lab.original, "status", "--porcelain");
	if (!originalClean || sha256(readFileSync(checkPath)) !== sha256(checkBytes))
		throw new Error("Protected input changed");
	mkdirSync(out, { recursive: true });
	let verifiedModule = null;
	if (result === "PASS" && after) {
		const path = `labels-${after.commit}.mjs`;
		const content = git(lab.worker, "show", after.commit + ":labels.mjs");
		writeFileSync(join(out, path), content);
		verifiedModule = { path: `.phase-output/${path}`, sha256: sha256(content) };
	}
	const report = {
		mode: "LOCAL_INFERENCE",
		model:
			mode === "qwen"
				? "Qwen2.5-Coder-1.5B-Instruct Q4_K_M"
				: "google/flan-t5-base",
		modelRevision:
			mode === "qwen"
				? "f86cb2c1fa58255f8052cc32aeede1b7482d4361"
				: process.env.STUDIO_FLAN_SNAPSHOT?.split(/[\\/]/).pop(),
		...(mode === "qwen" ? { weightsSha256: modelHash } : {}),
		runner:
			mode === "qwen" ? "llama-completion b12811 CPU" : "Transformers CPU",
		platformSource: git(platform, "rev-parse", "HEAD").trim(),
		criterion: suite.criterion,
		checkSha256: sha256(checkBytes),
		verifierImage: image,
		promptSha256: sha256(prompt),
		attempts: history.length,
		history,
		modelExit: last.modelExit,
		inferenceMs: elapsedMs,
		paidApiCalls: 0,
		positiveControl,
		originalClean,
		result,
		before,
		after,
		verifiedModule,
		diff,
		response,
	};
	writeFileSync(
		join(out, `local-${mode}.json`),
		`${JSON.stringify(report, null, 2)}\n`,
	);
	console.log(
		JSON.stringify({
			model: report.model,
			result,
			baseline: `${before.passed}/${before.total}`,
			candidate: after ? `${after.passed}/${after.total}` : null,
			inferenceMs: elapsedMs,
			artifact: `.phase-output/local-${mode}.json`,
		}),
	);
	if (result !== "PASS") process.exitCode = 1;
} finally {
	lab.close();
}
