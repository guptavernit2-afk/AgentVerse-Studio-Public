import { lstatSync, readFileSync } from "node:fs";
import { suite } from "./check.ts";
import { sha256 } from "./fixture.ts";
import { localCompletion } from "./local-process.ts";
import { type Enrollment, enroll, snapshot } from "./workspace.ts";

export type Check =
	| { id: string; kind: "code"; scope: Enrollment; criteria: string[] }
	| { id: string; kind: "integration"; criteria: string[] };
export type Brief = {
	brief: string;
	checks: Check[];
	app?: import("./http-app.ts").AppProfile;
};
export type Task = {
	check: string;
	role: "frontend" | "backend" | "connector" | "integration";
	goal: string;
	criterion: string;
	needs: string[];
};
export type Draft = { tasks: Task[] };
export type Observation = { raw: string; runtime: string; durationMs: number };
export type Planner = (
	instruction: string,
	cwd: string,
	signal: AbortSignal,
	schema: string,
) => Promise<Observation>;
export const localPlanner: Planner = (instruction, cwd, signal, schema) =>
	localCompletion(
		"You are the project planner. Write only the requested JSON plan.",
		instruction,
		cwd,
		signal,
		schema,
	);
const idPattern = /^[a-z][a-z0-9-]{0,39}$/;
function fields(
	value: unknown,
	keys: string[],
): asserts value is Record<string, unknown> {
	if (
		!value ||
		typeof value !== "object" ||
		Array.isArray(value) ||
		Object.keys(value).length !== keys.length ||
		keys.some((key) => !Object.hasOwn(value, key))
	)
		throw new Error("Unexpected or missing fields");
}
function string(value: unknown, max: number, min = 1): string {
	if (
		typeof value !== "string" ||
		value.trim().length < min ||
		value.length > max ||
		Array.from(value).some(
			(ch) => ch.charCodeAt(0) < 32 && !"\t\n\r".includes(ch),
		)
	)
		throw new Error("Invalid text field");
	return value.trim();
}
export function loadBrief(file: string, state: string): Brief {
	const stat = lstatSync(file);
	if (!stat.isFile() || stat.size > 16384)
		throw new Error("Expected bounded brief file");
	return parseBrief(JSON.parse(readFileSync(file, "utf8")), state);
}
export function parseBrief(input: unknown, state: string): Brief {
	fields(input, ["repo", "brief", "checks"]);
	const brief = string(input.brief, 1200, 10),
		repo = string(input.repo, 512);
	if (
		!Array.isArray(input.checks) ||
		input.checks.length < 1 ||
		input.checks.length > 8
	)
		throw new Error("Expected 1 to 8 registered checks");
	const checks: Check[] = input.checks.map((c: unknown) => {
		const integration =
			!!c && typeof c === "object" && "kind" in c && c.kind === "integration";
		fields(
			c,
			integration
				? ["id", "kind", "criterion"]
				: ["id", "file", "test", "cases"],
		);
		const id = string(c.id, 40);
		if (!idPattern.test(id)) throw new Error("Invalid check ID");
		if (integration)
			return { id, kind: "integration", criteria: [criterion(c.criterion)] };
		const scope = enroll(
			{
				repo,
				bug: brief,
				file: string(c.file, 160),
				test: string(c.test, 160),
				cases: string(c.cases, 160),
			},
			state,
		);
		const contract = suite(snapshot(repo, scope.base, scope.cases));
		const criteria = contract.cases
			.slice(0, 3)
			.map((c) =>
				criterion(
					`Given ${contract.export}(${c.args.map((a) => JSON.stringify(a)).join(", ")}), expect ${JSON.stringify(c.expected)}.`,
				),
			);
		return { id, kind: "code", scope, criteria };
	});
	const sources = checks.flatMap((c) => (c.kind === "code" ? [c.scope] : []));
	if (
		!sources.length ||
		new Set(checks.map((c) => c.id)).size !== checks.length ||
		new Set(sources.map((s) => s.file.toLowerCase())).size !== sources.length ||
		sources.some((s) => s.base !== sources[0]?.base)
	)
		throw new Error("Duplicate or inconsistent scope");
	return { brief, checks };
}
export function validateDraft(raw: string, brief: Brief): Draft {
	if (Buffer.byteLength(raw) > 16384) throw new Error("Oversized plan");
	const parsed: unknown = JSON.parse(raw);
	fields(parsed, ["tasks"]);
	if (!Array.isArray(parsed.tasks)) {
		const keyed = parsed.tasks;
		fields(
			keyed,
			brief.checks.map((c) => c.id),
		);
		parsed.tasks = Object.entries(keyed).map(([check, value]) => {
			fields(value, ["role", "goal", "criterion", "needs"]);
			return { check, ...value };
		});
	}
	if (
		!Array.isArray(parsed.tasks) ||
		parsed.tasks.length !== brief.checks.length
	)
		throw new Error("Plan must cover every check exactly once");
	const ids = new Set(brief.checks.map((c) => c.id));
	const tasks: Task[] = parsed.tasks.map((t: unknown) => {
		fields(t, ["check", "role", "goal", "criterion", "needs"]);
		const check = string(t.check, 40),
			registered = brief.checks.find((c) => c.id === check);
		if (!registered) throw new Error("Unknown check or writable scope");
		if (
			typeof t.criterion !== "string" ||
			!registered.criteria?.includes(t.criterion)
		)
			throw new Error("Criterion must match an example bound to its own check");
		const role = t.role;
		const connector =
			!!brief.app &&
			registered.kind === "code" &&
			registered.scope.file === brief.app.connector;
		if (
			(role === "connector") !== connector ||
			!["frontend", "backend", "connector", "integration"].includes(
				String(role),
			)
		)
			throw new Error("Unknown role");
		if ((role === "integration") !== (registered.kind === "integration"))
			throw new Error("Role cannot execute this check");
		if (
			!Array.isArray(t.needs) ||
			!t.needs.every((x: unknown) => typeof x === "string" && ids.has(x)) ||
			new Set(t.needs).size !== t.needs.length
		)
			throw new Error("Invalid dependency");
		return {
			check,
			role: role as Task["role"],
			goal: string(t.goal, 300, 8),
			criterion: criterion(t.criterion),
			needs: t.needs as string[],
		};
	});
	if (new Set(tasks.map((t) => t.check)).size !== tasks.length)
		throw new Error("Duplicate task");
	const resolved = new Set<string>();
	if (
		new Set(tasks.map((t) => t.criterion.toLowerCase())).size !== tasks.length
	)
		throw new Error(
			"Give each check a distinct criterion for its own behavior",
		);
	for (let step = 0; step < tasks.length; step++)
		for (const t of tasks)
			if (t.needs.every((id) => resolved.has(id))) resolved.add(t.check);
	if (resolved.size !== tasks.length) throw new Error("Dependency cycle");
	for (const t of tasks)
		if (
			t.role === "integration" &&
			tasks.some((p) => p.role !== "integration" && !t.needs.includes(p.check))
		)
			throw new Error("Integration requires every coding prerequisite");
	if (brief.app) {
		const code = tasks.filter((t) => t.role !== "integration"),
			link = code.find((t) => t.role === "connector");
		if (
			!link ||
			code.length < 3 ||
			!code.some((t) => t.role === "frontend") ||
			!code.some((t) => t.role === "backend") ||
			code.some((t) => t !== link && !link.needs.includes(t.check))
		)
			throw Error(
				"The app needs frontend and backend candidates before connector wiring",
			);
	}
	return { tasks };
}
export function planDigest(brief: Brief, draft: Draft, revision: number) {
	return sha256(JSON.stringify({ revision, brief, draft }));
}
function criterion(value: unknown) {
	const text = string(value, 300, 12);
	if (
		!/^given\s+.{3,}\bexpect\s+.{1,}/i.test(text) ||
		/as expected|works correctly|correct (output|result)/i.test(text)
	)
		throw new Error(
			"Every criterion must use Given <specific example>, expect <observable value>",
		);
	return text;
}
export async function propose(
	brief: Brief,
	cwd: string,
	planner: Planner,
	signal: AbortSignal,
	observe: (
		attempt: Observation & { instruction: string; error?: string },
	) => void,
) {
	const ids = brief.checks.map((c) => c.id);
	const codingIds = brief.checks
		.filter((c) => c.kind === "code")
		.map((c) => c.id);
	const taskShapes = Object.fromEntries(
		brief.checks.map((c) => [
			c.id,
			{
				type: "object",
				properties: {
					role: {
						type: "string",
						enum:
							c.kind === "integration"
								? ["integration"]
								: brief.app && c.scope.file === brief.app.connector
									? ["connector"]
									: ["frontend", "backend"],
					},
					goal: { type: "string" },
					criterion: { type: "string", enum: c.criteria },
					needs: brief.app
						? {
								enum: [
									c.kind === "integration"
										? codingIds
										: c.scope.file === brief.app.connector
											? codingIds.filter((k) => k !== c.id)
											: [],
								],
							}
						: ids.length === codingIds.length + 1 && codingIds.length === 1
							? { enum: [c.kind === "integration" ? codingIds : []] }
							: {
									type: "array",
									items: { type: "string", enum: ids },
									maxItems: ids.length,
								},
				},
				required: ["role", "goal", "criterion", "needs"],
				additionalProperties: false,
			},
		]),
	);
	const schema = JSON.stringify({
		type: "object",
		properties: {
			tasks: {
				type: "object",
				properties: taskShapes,
				required: ids,
				additionalProperties: false,
			},
		},
		required: ["tasks"],
		additionalProperties: false,
	});
	const registry = brief.checks.map((c) =>
		c.kind === "code"
			? {
					check: c.id,
					source: c.scope.file,
					test: c.scope.test,
					allowedCriteria: c.criteria,
				}
			: {
					check: c.id,
					type: "integration review",
					allowedCriteria: c.criteria,
				},
	);
	const prompt = [
		"Plan implementation for this engineering brief:",
		brief.brief,
		"Available checks:",
		JSON.stringify(registry),
		"Choose exactly one criterion verbatim from that check's allowedCriteria. Write your own task goal, choose the role and determine dependencies.",
		"Write one task for each check. Assign a role by responsibility: frontend owns the user-facing presentation, backend owns business logic, integration validates combined behavior. Give each task a concrete implementation goal and a testable expected outcome based on the brief. Independent fixes have an empty needs array. Integration needs the IDs of all coding checks. Tasks cannot depend on themselves.",
	].join("\n");
	let instruction = prompt;
	if (prompt.length > 7200)
		throw new Error("Brief and check examples exceed the local planner limit");
	for (let turn = 1; turn <= 2; turn++) {
		const response = await planner(instruction, cwd, signal, schema);
		let draft: Draft;
		try {
			draft = validateDraft(response.raw, brief);
		} catch (e) {
			const error = e instanceof Error ? e.message : String(e);
			observe({ ...response, instruction, error });
			if (turn === 2) throw new Error(`Planner budget exhausted: ${error}`);
			instruction = `${prompt}\nYour previous plan was rejected: ${error}\nPrevious proposal: ${response.raw.slice(0, 1800)}`;
			continue;
		}
		observe({ ...response, instruction });
		return draft;
	}
	throw new Error("Planner budget exhausted");
}
