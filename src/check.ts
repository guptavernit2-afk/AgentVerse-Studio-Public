import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { sha256 } from "./fixture.ts";
import { bounded } from "./local-process.ts";
import { type Enrollment, snapshot } from "./workspace.ts";

export const image =
	"node:26.13.1-bookworm@sha256:893ea48106e988a5f91e69629d6472600daa9d0494adf7db87eb0b886ce82255";
export const endpoint =
	process.platform === "win32"
		? "npipe:////./pipe/dockerDesktopLinuxEngine"
		: "unix:///var/run/docker.sock";
type Case = { name: string; args: unknown[]; expected: unknown };
export function suite(bytes: string): { export: string; cases: Case[] } {
	const s = JSON.parse(bytes);
	if (
		!s ||
		typeof s.export !== "string" ||
		!/^[A-Za-z_$][\w$]*$/.test(s.export) ||
		!Array.isArray(s.cases) ||
		!s.cases.length ||
		s.cases.length > 128 ||
		s.cases.some(
			(c: Case) =>
				!c ||
				typeof c.name !== "string" ||
				!c.name ||
				c.name.length > 120 ||
				!Array.isArray(c.args) ||
				!Object.hasOwn(c, "expected"),
		) ||
		new Set(s.cases.map((c: Case) => c.name)).size !== s.cases.length
	)
		throw new Error("Invalid protected cases");
	return s;
}
const nativeProgram = `import fs from "node:fs"; import path from "node:path"; import {spawnSync} from "node:child_process";
const { files, test }=JSON.parse(fs.readFileSync(0,"utf8"));
for(const [name,source] of files){const dest=path.join("/case",name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,source,{flag:"wx",mode:0o444});}
const p=spawnSync(process.execPath,["--test","--test-reporter=tap",test],{cwd:"/case",encoding:"utf8",timeout:12000,maxBuffer:65536});
if(p.error||p.status===null)process.exit(70);
process.stdout.write(p.stdout);process.stderr.write(p.stderr);process.exitCode=p.status;`;
const oracleProgram = `import {readFileSync} from "node:fs";
const {source,method,args}=JSON.parse(readFileSync(0,"utf8"));
const mod=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const values=[];for(const a of args){const v=await mod[method](...a);if(v===undefined||JSON.stringify(v)===undefined)throw Error("Expected JSON return");values.push(v);}
process.stdout.write(JSON.stringify(values));`;
export async function container(
	program: string,
	input: unknown,
	cwd: string,
	signal: AbortSignal,
	native: boolean,
) {
	const name = `studio-phase1-${randomUUID()}`;
	const spec = [
		"create",
		"--rm",
		"--pull=never",
		"-i",
		"--name",
		name,
		"--label",
		`studio.workspace=${sha256(cwd)}`,
		"--network",
		"none",
		"--read-only",
		"--cap-drop",
		"ALL",
		"--security-opt",
		"no-new-privileges",
		"--pids-limit",
		"32",
		"--memory",
		"256m",
		"--cpus",
		"1",
		"--user",
		"node",
	];
	if (native)
		spec.push("--tmpfs", "/case:rw,noexec,nosuid,nodev,size=4m,mode=1777");
	const command = [
		"timeout",
		"-s",
		"KILL",
		"15",
		"node",
		"--input-type=module",
		"-e",
		program,
	];
	const docker = (args: string[], control: AbortSignal, stdin?: string) =>
		bounded("docker", ["--host", endpoint, ...args], {
			cwd,
			signal: control,
			timeout: 25000,
			...(stdin === undefined ? {} : { input: stdin }),
		});
	const cleanup = async () => {
		const clean = await docker(
			["rm", "--force", name],
			new AbortController().signal,
		);
		if (clean.exit !== 0 && !clean.stderr.includes("No such container"))
			throw new Error(`Container cleanup unconfirmed: ${name}`);
	};
	try {
		const setup = await docker([...spec, image, ...command], signal);
		if (setup.exit !== 0)
			throw new Error(`Container creation failed: ${setup.stderr.slice(-350)}`);
		return await docker(
			["start", "--attach", "--interactive", name],
			signal,
			JSON.stringify(input),
		);
	} finally {
		await cleanup();
	}
}
export async function check(
	worker: string,
	revision: string,
	e: Enrollment,
	signal: AbortSignal,
) {
	const source = snapshot(worker, revision, e.file),
		test = snapshot(worker, revision, e.test),
		bytes = snapshot(worker, revision, e.cases);
	if (sha256(bytes) !== e.suiteHash || sha256(test) !== e.testHash)
		throw new Error("Protected suite changed");
	const s = suite(bytes);
	if (e.additionalCases !== undefined) {
		const extra = suite(e.additionalCases);
		if (
			extra.export !== s.export ||
			extra.cases.some((c) => s.cases.some((old) => old.name === c.name))
		)
			throw new Error(
				"Supplemental cases must target the same export with distinct names",
			);
		s.cases.push(...extra.cases);
	}
	const native = await container(
		nativeProgram,
		{
			test: e.test,
			files: [
				[e.file, source],
				[e.test, test],
				[e.cases, bytes],
			],
		},
		worker,
		signal,
		true,
	);
	const counts: Record<string, number> = {};
	for (const k of ["tests", "pass", "fail", "cancelled", "skipped", "todo"]) {
		const matches = [
			...native.stdout.matchAll(new RegExp(`^# ${k} (\\d+)\\s*$`, "gm")),
		];
		if (matches.length !== 1)
			throw new Error(
				`Invalid Node test report: ${(native.stderr + native.stdout).slice(-500)}`,
			);
		counts[k] = Number(matches[0]?.[1]);
	}
	if (
		(native.exit !== 0 && native.exit !== 1) ||
		!counts.tests ||
		Number(counts.fail) + Number(counts.pass) !== counts.tests ||
		counts.skipped ||
		counts.todo ||
		counts.cancelled ||
		(native.exit === 0) !== (counts.fail === 0)
	)
		throw new Error("Incomplete Node test execution");
	const execution = await container(
		oracleProgram,
		{ source, method: s.export, args: s.cases.map((c) => c.args) },
		worker,
		signal,
		false,
	);
	if (execution.exit !== 0)
		throw new Error(
			`Independent function invocation failed: ${execution.stderr.slice(-400)}`,
		);
	const actual: unknown = JSON.parse(execution.stdout);
	if (!Array.isArray(actual) || actual.length !== s.cases.length)
		throw new Error("Incomplete independent answers");
	const assertions = s.cases.map((c, i) => ({
		name: c.name,
		pass: isDeepStrictEqual(actual[i], c.expected),
		...(!isDeepStrictEqual(actual[i], c.expected)
			? { args: c.args, expected: c.expected, actual: actual[i] }
			: {}),
	}));
	return {
		revision,
		sourceSha256: sha256(source),
		testSha256: e.testHash,
		casesSha256: e.suiteHash,
		...(e.additionalCases === undefined
			? {}
			: { additionalCasesSha256: sha256(e.additionalCases) }),
		image,
		native: {
			argv: ["node", "--test", "--test-reporter=tap", e.test],
			...native,
			counts,
		},
		oracle: {
			verifier: "host deepStrictEqual over isolated JSON answers",
			durationMs: execution.durationMs,
			processExit: execution.exit,
			assertions,
		},
		passed: native.exit === 0 && assertions.every((c) => c.pass),
	};
}
export type Proof = Awaited<ReturnType<typeof check>>;
