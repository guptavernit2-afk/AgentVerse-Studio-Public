import { isDeepStrictEqual } from "node:util";
import { suite } from "./check.ts";
import { type Contract, parseContract } from "./contracts.ts";
import { sha256 } from "./fixture.ts";
import type { Missions, Plan } from "./missions.ts";
import { validateDraft } from "./planner.ts";
import { snapshot } from "./workspace.ts";
export type Directive = {
	task: string;
	role: "frontend" | "backend";
	instruction: string;
	args: unknown[];
	expected: unknown[];
};
export type RevisionInfo = {
	steering: true;
	from: number;
	previous: string;
	protectedExamples: Contract["cases"];
	task: string;
	instruction: string;
	spec: Contract;
	rule: { criterion: string; args: unknown[]; expected: unknown[] };
	impact: ReturnType<typeof impact>;
};
export function revisionInfo(receipt: string): RevisionInfo | null {
	return receipt.startsWith('{"steering":true,') ? JSON.parse(receipt) : null;
}
export function criterionFor(
	method: string,
	args: unknown[],
	expected: unknown,
) {
	return `Given ${method}(${args.map((x) => JSON.stringify(x)).join(", ")}), expect ${JSON.stringify(expected)}.`;
}
function impact(plan: Plan, spec: Contract, target: string) {
	const index = spec.stages.findIndex((s) => s.task === target);
	return {
		affected: spec.stages
			.slice(index)
			.map((s) => s.task)
			.concat(
				plan.draft.tasks
					.filter(
						(t) =>
							t.role === "connector" &&
							t.needs.includes(target) &&
							!spec.stages.slice(index).some((s) => s.task === t.check),
					)
					.map((t) => t.check),
				spec.integration,
			),
		retain: spec.stages
			.slice(0, index)
			.filter(
				(s) =>
					!plan.draft.tasks
						.find((t) => t.check === s.task)
						?.needs.includes(target),
			)
			.map((s) => s.task),
		tests: plan.brief.checks.flatMap((c) =>
			c.kind === "code"
				? [{ task: c.id, test: c.scope.test, cases: c.scope.cases }]
				: [],
		),
		pipeline: spec.cases.map((c) => c.name),
	};
}
export function changePlan(
	store: Missions,
	id: string,
	digest: string,
	raw: unknown,
) {
	const old = store.plan(id),
		current = store.integration.current(id, old.revision);
	if (old.digest !== digest || !current?.approved || !store.view(id).approved)
		throw Error("Current approved plan and interface required");
	if (
		!raw ||
		typeof raw !== "object" ||
		Object.keys(raw).sort().join(",") !== "args,expected,instruction,role,task"
	)
		throw Error("Incomplete requirement change");
	const d = raw as Directive;
	if (
		typeof d.instruction !== "string" ||
		d.instruction.trim().length < 8 ||
		d.instruction.length > 280 ||
		!["backend", "frontend"].includes(d.role) ||
		!Array.isArray(d.args) ||
		!Array.isArray(d.expected) ||
		d.expected.length !== current.spec.stages.length ||
		JSON.stringify([d.args, d.expected]).length > 1600
	)
		throw Error(
			"Supply a scoped instruction and one expected result per stage",
		);
	const plan = structuredClone(old),
		spec: Contract = structuredClone(current.spec),
		idx = spec.stages.findIndex((s) => s.task === d.task),
		stage = spec.stages[idx],
		reg = plan.brief.checks.find((c) => c.id === d.task),
		task = plan.draft.tasks.find((t) => t.check === d.task),
		link = plan.draft.tasks.find((t) => t.check === spec.integration),
		end = plan.brief.checks.find((c) => c.id === spec.integration);
	if (
		!stage ||
		!task ||
		reg?.kind !== "code" ||
		!link ||
		end?.kind !== "integration"
	)
		throw Error("Choose an existing coding task");
	const args = idx === 0 ? d.args : [d.expected[idx - 1]],
		expected = d.expected[idx];
	const fixed = suite(
		snapshot(reg.scope.repo, reg.scope.base, reg.scope.cases),
	);
	if (
		fixed.cases.some(
			(c) =>
				isDeepStrictEqual(c.args, args) &&
				!isDeepStrictEqual(c.expected, expected),
		)
	)
		throw Error(
			"This expectation conflicts with a protected repository case. Update the committed check in a new project.",
		);
	const extra = reg.scope.additionalCases
		? suite(reg.scope.additionalCases).cases
		: [];
	let name = "Owner revision " + (old.revision + 1);
	while ([...fixed.cases, ...extra, ...spec.cases].some((c) => c.name === name))
		name += "+";
	const updated = extra
		.filter((c) => !isDeepStrictEqual(c.args, args))
		.concat([{ name, args, expected }]);
	reg.scope.additionalCases = JSON.stringify({
		export: fixed.export,
		cases: updated,
	});
	suite(reg.scope.additionalCases);
	const criterion = criterionFor(stage.method, args, expected);
	reg.criteria = [criterion];
	task.criterion = criterion;
	task.role = d.role;
	task.goal = d.instruction.trim();
	const protectedExamples =
		revisionInfo(store.view(id).receipt)?.protectedExamples ??
		current.spec.cases;
	const existing = protectedExamples.find((c) =>
		isDeepStrictEqual(c.args, d.args),
	);
	if (existing && !isDeepStrictEqual(existing.expected, d.expected))
		throw Error("The new trace conflicts with a protected interface example");
	if (!existing)
		spec.cases = spec.cases
			.filter((c) => !isDeepStrictEqual(c.args, d.args))
			.concat([{ name, args: d.args, expected: d.expected }]);
	if (spec.cases.length > 32) throw Error("Interface example limit reached");
	const rule = {
		criterion:
			"Given pipeline inputs " +
			JSON.stringify(d.args) +
			", expect the stage outputs " +
			JSON.stringify(d.expected) +
			".",
		args: d.args,
		expected: d.expected,
	};
	link.criterion = rule.criterion;
	end.criteria = [rule.criterion];
	stage.output = task.goal.slice(0, 200).trim();
	parseContract(JSON.stringify(spec), plan);
	const change: RevisionInfo = {
		steering: true,
		from: old.revision,
		previous: current.digest,
		protectedExamples,
		task: d.task,
		instruction: task.goal,
		spec,
		rule,
		impact: impact(old, spec, d.task),
	};
	validateDraft(JSON.stringify(plan.draft), plan.brief);
	return {
		plan,
		change,
		signature: sha256(JSON.stringify([digest, change, plan.draft, plan.brief])),
	};
}
