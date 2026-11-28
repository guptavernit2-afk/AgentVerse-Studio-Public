import { appChecks } from "./http-app.ts";
import { isDeepStrictEqual } from "node:util";
import { check, container, image, suite } from "./check.ts";
import { sha256 } from "./fixture.ts";
import type { Plan } from "./missions.ts";
import { type Enrollment, snapshot } from "./workspace.ts";

export type Stage = {
	task: string;
	method: string;
	input: string;
	output: string;
};
export type Contract = {
	integration: string;
	stages: Stage[];
	cases: { name: string; args: unknown[]; expected: unknown[] }[];
};
export type Registered = {
	version: number;
	digest: string;
	spec: Contract;
	approved: boolean;
	adopted: boolean;
};
export function codeScopes(plan: Plan) {
	return plan.brief.checks.flatMap((c) =>
		c.kind === "code" ? [{ task: c.id, scope: c.scope }] : [],
	);
}
function keys(
	value: unknown,
	list: string[],
): asserts value is Record<string, unknown> {
	if (
		!value ||
		typeof value !== "object" ||
		Array.isArray(value) ||
		Object.keys(value).length !== list.length ||
		list.some((k) => !Object.hasOwn(value, k))
	)
		throw Error("Unexpected contract fields");
}
function label(value: unknown, max = 200): string {
	if (typeof value !== "string" || !value.trim() || value.length > max)
		throw Error("Invalid contract text");
	return value.trim();
}
export function parseContract(raw: string, plan: Plan): Contract {
	if (Buffer.byteLength(raw) > 16384) throw Error("Contract size limit");
	const v: unknown = JSON.parse(raw);
	keys(v, ["integration", "stages", "cases"]);
	const integration = label(v.integration, 40),
		roles = plan.draft.tasks.filter((t) => t.role === "integration");
	const target = roles.find((t) => t.check === integration);
	const scopes = codeScopes(plan);
	if (
		plan.draft.tasks.some(
			(task) =>
				task.role !== "integration" &&
				task.role !== "connector" &&
				task.needs.length,
		)
	)
		throw Error("This pipeline requires independent code stages");
	if (
		roles.length !== 1 ||
		!target ||
		scopes.length < 1 ||
		!Array.isArray(v.stages) ||
		v.stages.length !== scopes.length
	)
		throw Error("Expected one integration task covering all code stages");
	const stages = v.stages.map((s: unknown) => {
		keys(s, ["task", "method", "input", "output"]);
		const task = label(s.task, 40),
			method = label(s.method, 100),
			scope = scopes.find((c) => c.task === task)?.scope;
		if (!scope || !target.needs.includes(task))
			throw Error("Unregistered contract stage");
		const checked = snapshot(scope.repo, scope.base, scope.cases);
		if (sha256(checked) !== scope.suiteHash || suite(checked).export !== method)
			throw Error("Contract export differs from registered suite");
		return { task, method, input: label(s.input), output: label(s.output) };
	});
	if (new Set(stages.map((s) => s.task)).size !== scopes.length)
		throw Error("Duplicate contract stage");
	if (!Array.isArray(v.cases) || v.cases.length < 1 || v.cases.length > 32)
		throw Error("Invalid contract cases");
	const cases = v.cases.map((c: unknown) => {
		keys(c, ["name", "args", "expected"]);
		if (
			!Array.isArray(c.args) ||
			!Array.isArray(c.expected) ||
			c.expected.length !== stages.length
		)
			throw Error("Supply one expected value per stage");
		return { name: label(c.name, 100), args: c.args, expected: c.expected };
	});
	if (new Set(cases.map((c) => c.name)).size !== cases.length)
		throw Error("Duplicate contract case");
	return { integration, stages, cases };
}
const pipeline = `import fs from "node:fs";
const {stages,inputs}=JSON.parse(fs.readFileSync(0,"utf8"));
const functions=[];
for(const {source,method} of stages){const mod=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));functions.push(mod[method]);}
const traces=[];for(const initial of inputs){let args=initial;const trace=[];for(const fn of functions){const value=await fn(...args);if(value===undefined)throw Error("Undefined stage output");trace.push(value);args=[value];}traces.push(trace);}process.stdout.write(JSON.stringify(traces));`;
export async function runPipeline(
	repo: string,
	sha: string,
	spec: Contract,
	scopes: { task: string; scope: Enrollment }[],
	signal: AbortSignal,
	inputs: unknown[][],
) {
	const stages = spec.stages.map((s) => {
		const scope = scopes.find((c) => c.task === s.task)?.scope;
		if (!scope) throw Error("Missing stage scope");
		return { method: s.method, source: snapshot(repo, sha, scope.file) };
	});
	const p = await container(pipeline, { stages, inputs }, repo, signal, false);
	if (p.exit !== 0)
		throw Error(`Pipeline process failed: ${p.stderr.slice(-500)}`);
	const traces: unknown = JSON.parse(p.stdout);
	if (
		!Array.isArray(traces) ||
		traces.length !== inputs.length ||
		traces.some((t) => !Array.isArray(t) || t.length !== stages.length)
	)
		throw Error("Incomplete pipeline outputs");
	return { traces: traces as unknown[][], p };
}
export async function checkPipeline(
	repo: string,
	sha: string,
	spec: Contract,
	scopes: { task: string; scope: Enrollment }[],
	signal: AbortSignal,
) {
	const { traces, p } = await runPipeline(
		repo,
		sha,
		spec,
		scopes,
		signal,
		spec.cases.map((c) => c.args),
	);
	const cases = spec.cases.map((c, i) => ({
		...c,
		actual: traces[i],
		passed: isDeepStrictEqual(traces[i], c.expected),
	}));
	return {
		sha,
		image,
		exit: p.exit,
		durationMs: p.durationMs,
		cases,
		passed: cases.every((c) => c.passed),
	};
}
export async function mergedChecks(
	repo: string,
	sha: string,
	contract: Registered,
	plan: Plan,
	signal: AbortSignal,
) {
	const scopes = codeScopes(plan),
		components = [];
	for (const { task, scope } of scopes)
		components.push({ task, proof: await check(repo, sha, scope, signal) });
	const pipeline = await checkPipeline(
		repo,
		sha,
		contract.spec,
		scopes,
		signal,
	);
	const http = plan.brief.app
		? await appChecks(repo, sha, plan.brief.app, signal)
		: undefined;
	return {
		sha,
		...(http ? { http } : {}),
		contract: contract.digest,
		components,
		pipeline,
		passed:
			components.every((v) => v.proof.passed) &&
			pipeline.passed &&
			(http?.passed ?? true),
	};
}
export type MergedProof = Awaited<ReturnType<typeof mergedChecks>>;
