import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	lstatSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type MockEvent, parseMockEvent } from "./events.ts";

export const platform = realpathSync(
	fileURLToPath(new URL("../", import.meta.url)),
);
export const oracle = join(platform, "checks", "sum.test.mjs");
export const suiteHash =
	"b08a87b9d0eb638a3f9e3963fda220d6e23dfe1e69b7a7cca114d95ea8ddad1c";
export const broken = "export const sum = (a, b) => a - b;\n";
const fixed = "export const sum = (a, b) => a + b;\n";
export const sha256 = (data: Buffer | string) =>
	createHash("sha256").update(data).digest("hex");

function within(parent: string, child: string) {
	const delta = relative(parent, child);
	return !isAbsolute(delta) && delta !== ".." && !delta.startsWith(`..${sep}`);
}
export function assertSeparateRoots(first: string, second: string) {
	const a = realpathSync(first);
	const b = realpathSync(second);
	if (within(a, b) || within(b, a))
		throw new Error("Overlapping canonical roots");
}
function environment(): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const key of ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "TMPDIR"]) {
		if (process.env[key]) env[key] = process.env[key];
	}
	return env;
}
export function git(cwd: string, ...args: string[]): string {
	return execFileSync(
		"git",
		[
			"-c",
			"user.name=Studio offline fixture",
			"-c",
			"user.email=fixture@example.invalid",
			"-c",
			"commit.gpgSign=false",
			"-c",
			"core.autocrlf=false",
			"-c",
			`core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`,
			...args,
		],
		{
			cwd,
			env: {
				...environment(),
				GIT_CONFIG_NOSYSTEM: "1",
				GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
				GIT_TERMINAL_PROMPT: "0",
				GIT_ALLOW_PROTOCOL: "file",
			},
			encoding: "utf8",
			windowsHide: true,
			timeout: 15000,
			maxBuffer: 1024 * 1024,
		},
	);
}
export function createFixture(extra?: {
	filename: "labels.mjs";
	source: string;
}) {
	if (extra && extra.filename !== "labels.mjs")
		throw new Error("Unknown fixture file");
	const filename = extra?.filename ?? "sum.mjs";
	const scratch = mkdtempDisposableSync(join(tmpdir(), "studio-0a-"));
	try {
		assertSeparateRoots(platform, scratch.path);
		const original = join(scratch.path, "original");
		const worker = join(scratch.path, "worker");
		const verifier = join(scratch.path, "verifier");
		mkdirSync(original);
		mkdirSync(verifier);
		git(original, "init", "-q", "-b", "main");
		writeFileSync(join(original, filename), extra?.source ?? broken, {
			flag: "wx",
		});
		git(original, "add", "--", filename);
		git(original, "commit", "-qm", "Fixture baseline");
		const base = git(original, "rev-parse", "HEAD").trim();
		git(
			scratch.path,
			"clone",
			"-q",
			"--local",
			"--no-hardlinks",
			original,
			worker,
		);
		git(worker, "switch", "-qc", "attempt");
		git(worker, "remote", "remove", "origin");
		assertSeparateRoots(original, worker);
		assertSeparateRoots(worker, verifier);
		assertSeparateRoots(join(original, ".git"), join(worker, ".git"));
		return { original, worker, verifier, base, close: () => scratch.remove() };
	} catch (error) {
		scratch.remove();
		throw error;
	}
}
export type Fixture = ReturnType<typeof createFixture>;

export function* runMock(fixture: Fixture): Generator<MockEvent> {
	const { worker, original, base } = fixture;
	assertSeparateRoots(platform, worker);
	assertSeparateRoots(original, worker);
	if (
		realpathSync(git(worker, "rev-parse", "--absolute-git-dir").trim()) !==
			realpathSync(join(worker, ".git")) ||
		git(worker, "rev-parse", "HEAD").trim() !== base ||
		git(worker, "status", "--porcelain").trim()
	) {
		throw new Error("Expected clean generated fixture");
	}
	const path = join(worker, "sum.mjs");
	if (
		!lstatSync(path).isFile() ||
		lstatSync(path).nlink !== 1 ||
		readFileSync(path, "utf8") !== broken
	) {
		throw new Error("Unexpected fixture input");
	}
	yield parseMockEvent({ mode: "MOCK", type: "attempt.started" });
	yield parseMockEvent({
		mode: "MOCK",
		type: "tool.started",
		tool: "fixture.patch",
	});
	writeFileSync(path, fixed);
	yield parseMockEvent({
		mode: "MOCK",
		type: "tool.finished",
		tool: "fixture.patch",
	});
	yield parseMockEvent({ mode: "MOCK", type: "attempt.completed" });
}

export function verifyCandidate(
	fixture: Fixture,
	candidate: string,
	suite = oracle,
) {
	if (!/^[a-f0-9]{40}$/.test(candidate))
		throw new Error("Expected exact commit SHA");
	if (sha256(readFileSync(suite)) !== suiteHash)
		throw new Error("Protected acceptance suite changed");
	const { worker, verifier } = fixture;
	// Only this known one-file fixture is eligible for host execution in Phase 0A.
	const tree = git(worker, "ls-tree", "-r", candidate).trimEnd();
	if (!/^100644 blob [a-f0-9]{40}\tsum\.mjs$/.test(tree))
		throw new Error("Unexpected candidate tree");
	const source = git(worker, "show", `${candidate}:sum.mjs`);
	if (source !== broken && source !== fixed)
		throw new Error("Unknown candidate content");
	const view = mkdtempDisposableSync(join(verifier, "check-"));
	try {
		const module = join(view.path, "sum.mjs");
		const check = join(view.path, "acceptance.test.mjs");
		writeFileSync(module, source, { flag: "wx" });
		copyFileSync(suite, check);
		if (sha256(readFileSync(check)) !== suiteHash)
			throw new Error("Protected acceptance suite changed");
		const argv = ["--test", "--test-reporter=tap", "acceptance.test.mjs"];
		const begin = performance.now();
		const run = spawnSync(process.execPath, argv, {
			cwd: dirname(check),
			env: { ...environment(), STUDIO_FIXTURE_MODULE: module },
			encoding: "utf8",
			windowsHide: true,
			timeout: 15000,
			maxBuffer: 65536,
		});
		if (run.error || run.status === null)
			throw new Error("Independent verifier execution failed");
		const output = (run.stdout + run.stderr)
			.replaceAll(view.path, "<check>")
			.replaceAll(view.path.replaceAll("\\", "/"), "<check>");
		const counts = Object.fromEntries(
			["tests", "pass", "fail", "skipped"].map((key) => [
				key,
				Number(new RegExp(`^# ${key} (\\d+)$`, "m").exec(output)?.[1] ?? -1),
			]),
		);
		if (
			counts.tests !== 1 ||
			counts.skipped !== 0 ||
			counts.pass !== (run.status === 0 ? 1 : 0) ||
			counts.fail !== (run.status === 0 ? 0 : 1)
		)
			throw new Error("Unexpected protected suite results");
		return {
			requirementRevision: "REQ-SUM@1",
			criterion: "CR-SUM-01",
			checkRevision: "sum@1",
			verifier: "platform-node-test",
			candidate,
			tree: git(worker, "rev-parse", `${candidate}^{tree}`).trim(),
			suiteSha256: suiteHash,
			argv: ["node", ...argv],
			exit: run.status,
			durationMs: Math.round(performance.now() - begin),
			counts,
			observations: output
				.split(/\r?\n/)
				.filter((line) =>
					/^(not ok|ok|# (tests|pass|fail|skipped) )/.test(line),
				),
		};
	} finally {
		view.remove();
	}
}

export function exerciseFixture() {
	const lab = createFixture();
	try {
		const before = verifyCandidate(lab, lab.base);
		if (before.exit !== 1) throw new Error("Broken baseline must fail");
		const events = Array.from(runMock(lab));
		git(lab.worker, "add", "--", "sum.mjs");
		git(lab.worker, "commit", "-qm", "MOCK fixture addition repair");
		const candidate = git(lab.worker, "rev-parse", "HEAD").trim();
		const after = verifyCandidate(lab, candidate);
		const originalHead = git(lab.original, "rev-parse", "HEAD").trim();
		if (
			after.exit !== 0 ||
			candidate === lab.base ||
			originalHead !== lab.base ||
			git(lab.original, "status", "--porcelain") ||
			readFileSync(join(lab.original, "sum.mjs"), "utf8") !== broken
		) {
			throw new Error("Fixture verification or preservation failed");
		}
		return {
			mode: "MOCK",
			layout:
				"external sibling original, worker and verifier; independent Git metadata",
			base: lab.base,
			candidate,
			originalHead,
			originalClean: true,
			events,
			before,
			after,
			diff: git(lab.worker, "diff", "--no-ext-diff", lab.base, candidate, "--"),
		};
	} finally {
		lab.close();
	}
}
