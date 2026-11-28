import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "./fixture.ts";
import { localCompletion, weightsHash } from "./local-process.ts";
import { safePath } from "./workspace.ts";

export type IdeaPlan = {
	form?: import("./form-plan.ts").FormPlan;
	title: string;
	screens: string[];
	data: string[];
	examples: { rule?: string; when: string; expect: string }[];
	tasks: {
		role: "frontend" | "backend" | "connector";
		file: string;
		goal: string;
		after: number[];
	}[];
};
export type IdeaDecision = "pending" | "approved" | "rejected";
const str = { type: "string", minLength: 1, maxLength: 160 };
const list = (items: unknown, minItems: number, maxItems: number) => ({
	type: "array",
	items,
	minItems,
	maxItems,
});
const object = (properties: Record<string, unknown>) => ({
	type: "object",
	properties,
	required: Object.keys(properties),
	additionalProperties: false,
});
export function ideaRules(idea: string) {
	const clauses = idea
		.trim()
		.split(/(?<=[.!?])\s+|\n+/)
		.map((c) => c.trim())
		.filter(Boolean);
	const size = Math.ceil(clauses.length / 5),
		rules: string[] = [];
	for (let i = 0; i < clauses.length; i += size)
		rules.push(clauses.slice(i, i + size).join(" "));
	return rules.length === 1 ? [...rules, ...rules] : rules;
}
const exampleShape = object({ when: str, expect: str });
const moduleName = {
	type: "string",
	pattern: "^[a-z][a-z0-9-]{0,40}\\.(mjs|js|html|css)$",
};
const name = { type: "string", minLength: 1, maxLength: 40 };
const designSchema = object({
	title: str,
	screens: list(object({ name, action: str }), 1, 3),
	data: list(object({ record: name, fields: list(name, 1, 4) }), 1, 3),
	backend: object({ file: moduleName, goal: str }),
	frontend: object({
		file: moduleName,
		goal: str,
		needsBackend: { type: "boolean" },
	}),
});
function boundedText(value: unknown, max: number) {
	if (
		typeof value !== "string" ||
		!value.trim() ||
		value.length > max ||
		Array.from(value).some((c) => c.charCodeAt(0) < 32)
	)
		throw Error("Expected bounded plain text in idea plan");
	return value.trim();
}
function record(
	v: unknown,
	keys: string[],
): asserts v is Record<string, unknown> {
	if (
		!v ||
		typeof v !== "object" ||
		Array.isArray(v) ||
		Object.keys(v).sort().join() !== [...keys].sort().join()
	)
		throw Error("Unexpected idea plan fields");
}
function items(v: unknown, min: number, max: number): unknown[] {
	if (!Array.isArray(v) || v.length < min || v.length > max)
		throw Error("Idea plan list outside its limit");
	return v;
}
export function parseIdeaPlan(raw: string, rules?: string[]): IdeaPlan {
	if (Buffer.byteLength(raw) > 12000) throw Error("Oversized idea plan");
	const p: unknown = JSON.parse(raw);
	record(p, ["title", "screens", "data", "examples", "tasks"]);
	const files = new Set<string>();
	const tasks = items(p.tasks, 2, 5).map((t, i) => {
		record(t, ["role", "file", "goal", "after"]);
		const role = t.role;
		if (role !== "frontend" && role !== "backend" && role !== "connector")
			throw Error("Unknown proposed role");
		const file = safePath(boundedText(t.file, 120));
		if (
			!/\.(?:m?js|html|css)$/i.test(file) ||
			/(^|\/)(?:node_modules|tests?|checks|dist|\.git)(?:\/|$)|\.(?:spec|test)\./i.test(
				file,
			) ||
			files.has(file.toLowerCase())
		)
			throw Error(
				"Invalid or duplicate proposed application file: " +
					file +
					". Give each task a distinct application file name.",
			);
		files.add(file.toLowerCase());
		const after = items(t.after, 0, 4).map((n) => {
			if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > i)
				throw Error(
					"Task dependencies must name earlier tasks using one-based numbers",
				);
			return n;
		});
		if (new Set(after).size !== after.length)
			throw Error("Duplicate task dependency");
		return {
			role,
			file,
			goal: boundedText(t.goal, 420),
			after,
		} satisfies IdeaPlan["tasks"][number];
	});
	let values: unknown = p.examples;
	if (rules) {
		const keys = rules.map((_, i) => "R" + (i + 1));
		const keyed = p.examples;
		record(keyed, keys);
		values = keys.map((k) => keyed[k]);
	}
	const examples = items(values, 2, 5).map((e, index) => {
		record(e, ["when", "expect"]);
		return {
			...(rules?.[index] ? { rule: rules[index] } : {}),
			when: boundedText(e.when, 360),
			expect: boundedText(e.expect, 360),
		};
	});
	if (
		new Set(
			examples.map((e) => JSON.stringify([e.when, e.expect]).toLowerCase()),
		).size !== examples.length
	)
		throw Error("Acceptance examples must be distinct");
	return {
		title: boundedText(p.title, 100),
		screens: items(p.screens, 1, 4).map((v) => boundedText(v, 280)),
		data: items(p.data, 1, 4).map((v) => boundedText(v, 280)),
		examples,
		tasks,
	};
}
export type IdeaReceipt = {
	stage: string;
	runtime: string;
	model: string;
	durationMs: number;
	promptHash: string;
	responseHash: string;
};

export function assembleIdeaPlan(
	rules: string[],
	replies: Map<string, string>,
) {
	const design = JSON.parse(replies.get("design") ?? "null");
	record(design, ["title", "screens", "data", "backend", "frontend"]);
	const backend = design.backend,
		frontend = design.frontend;
	record(backend, ["goal", "file"]);
	record(frontend, ["goal", "file", "needsBackend"]);
	const filename = (value: unknown) => {
		const name = boundedText(value, 90);
		if (!new RegExp(moduleName.pattern).test(name))
			throw Error("Invalid module name");
		return safePath(name);
	};
	if (typeof frontend.needsBackend !== "boolean")
		throw Error("Invalid task dependency");
	const examples = Object.fromEntries(
		rules.map((_, i) => {
			const key = "R" + (i + 1);
			return [key, JSON.parse(replies.get(key) ?? "null")];
		}),
	);
	return parseIdeaPlan(
		JSON.stringify({
			title: design.title,
			screens: items(design.screens, 1, 3).map((screen) => {
				record(screen, ["name", "action"]);
				return (
					boundedText(screen.name, 40) + " — " + boundedText(screen.action, 160)
				);
			}),
			data: items(design.data, 1, 3).map((row) => {
				record(row, ["record", "fields"]);
				return (
					boundedText(row.record, 40) +
					" (" +
					items(row.fields, 1, 4)
						.map((f) => boundedText(f, 40))
						.join(", ") +
					")"
				);
			}),
			examples,
			tasks: [
				{
					role: "backend",
					file: "server/" + filename(backend.file),
					goal: backend.goal,
					after: [],
				},
				{
					role: "frontend",
					file: "client/" + filename(frontend.file),
					goal: frontend.goal,
					after: frontend.needsBackend ? [1] : [],
				},
			],
		}),
		rules,
	);
}
const numberNames: Record<string, string> = {
	zero: "0",
	one: "1",
	first: "1",
	two: "2",
	second: "2",
	three: "3",
	third: "3",
	four: "4",
	fourth: "4",
	five: "5",
	fifth: "5",
	six: "6",
	sixth: "6",
	seven: "7",
	seventh: "7",
	eight: "8",
	eighth: "8",
	nine: "9",
	ninth: "9",
	ten: "10",
	tenth: "10",
};
function quantities(text: string) {
	const words =
		text
			.toLowerCase()
			.replace(/\b(?:(?:one|1|a|the|each|per)\s+)?(?:week|weekly)\b/g, "7 days")
			.match(/\b\d+(?:\.\d+)?\b|\b[a-z]+\b/g) ?? [];
	return words.flatMap((word) =>
		/^\d/.test(word)
			? [word]
			: Object.hasOwn(numberNames, word)
				? [numberNames[word] ?? word]
				: [],
	);
}
export async function draftIdea(
	idea: string,
	privateDir: string,
	signal: AbortSignal,
) {
	mkdirSync(privateDir, { mode: 0o700 });
	const rules = ideaRules(idea);
	if (!rules.length) throw Error("Enter an app idea");
	const attempts: IdeaReceipt[] = [];
	const replies = new Map<string, string>();
	const ask = async (
		stage: string,
		system: string,
		prompt: string,
		schema: unknown,
	) => {
		signal.throwIfAborted();
		const turn = attempts.length + 1;
		const instruction = system + "\n" + prompt;
		writeFileSync(join(privateDir, "prompt-" + turn + ".txt"), instruction, {
			flag: "wx",
			mode: 0o600,
		});
		const out = await localCompletion(
			system,
			prompt,
			privateDir,
			signal,
			JSON.stringify(schema),
		);
		writeFileSync(join(privateDir, "response-" + turn + ".txt"), out.raw, {
			flag: "wx",
			mode: 0o600,
		});
		attempts.push({
			stage,
			runtime: out.runtime,
			model: weightsHash,
			durationMs: out.durationMs,
			promptHash: sha256(instruction),
			responseHash: sha256(out.raw),
		});
		replies.set(stage, out.raw);
	};
	for (const [index, rule] of rules.entries()) {
		const stage = "R" + (index + 1);
		const required = quantities(rule);
		let feedback = "";
		for (let attempt = 1; attempt <= 2; attempt++) {
			await ask(
				stage,
				'You are a software tester working for the Captain. Translate one requirement into one manual check. In when, put concrete input values and the user\'s action. In expect, state what the app visibly does after that action. Cover every verb in the requirement. Keep the named actors, numbers, units, signs and computed result accurate. Example rule: Double a quantity of 4. Example answer: {"when":"I enter 4 and click Double","expect":"The result displays 8"}.',
				(rule.split(/\s+/).length < 4
					? "Context for references: " + idea + "\n"
					: index
						? "Project: " + rules[0] + "\n"
						: "") +
					"Selected rule: " +
					rule +
					"\nWrite the check. Use I in when. End expect with the actual resulting state or value." +
					(index === 1 && rules[0] === rule
						? " Give a different scenario that exercises an edge case."
						: "") +
					feedback,
				exampleShape,
			);
			try {
				const example = JSON.parse(replies.get(stage) ?? "null");
				record(example, ["when", "expect"]);
				const scenario =
					boundedText(example.when, 360) +
					" " +
					boundedText(example.expect, 360);
				const tokens = quantities(scenario);
				const missing = required.filter((n) => !tokens.includes(n));
				if (missing.length)
					throw Error(
						"Include every stated number, including " +
							missing.join(", ") +
							". Give the actual inputs and exact expected output from this rule: " +
							rule,
					);
				break;
			} catch (e) {
				if (attempt === 2) throw e;
				feedback =
					"\nRevise this example. " +
					(e instanceof SyntaxError
						? "Return complete, short JSON strings."
						: String(e));
			}
		}
	}
	await ask(
		"design",
		"You are the Captain planning a small local web app. Propose screens with their actions and stored records with their fields. Propose a server module for Node and SQLite and a client module for the browser. Choose a filename and one short sentence of responsibilities for each. Write plain English and omit code. Indicate whether the client task needs the server first. Plan only.",
		"Owner's idea: " + idea,
		designSchema,
	);
	const plan = assembleIdeaPlan(rules, replies);
	return { plan, attempts };
}
