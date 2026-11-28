import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "./fixture.ts";
import type { IdeaPlan } from "./idea-plan.ts";
import { localCompletion, weightsHash } from "./local-process.ts";

export type FormStep = { action: string; values: string[]; expected: string };
export type FormPlan = {
	title: string;
	fields: string[];
	actions: string[];
	storage: string;
	persistent: boolean;
	steps: FormStep[];
};
const word = { type: "string", minLength: 1, maxLength: 80 };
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
const schema = object({
	title: word,
	fields: list(word, 1, 4),
	actions: list(word, 1, 3),
	storage: word,
	persistent: { type: "boolean" },
	steps: list(
		object({
			action: word,
			values: list({ type: "string", maxLength: 160 }, 1, 4),
			expected: word,
		}),
		2,
		10,
	),
});
export function parseForm(raw: string): FormPlan {
	const form = JSON.parse(raw) as FormPlan;
	const clean = (s: unknown, max: number, empty = false) =>
		typeof s === "string" &&
		s.length <= max &&
		(empty || !!s.trim()) &&
		!Array.from(s).some((c) => c.charCodeAt(0) < 32);
	const labels = (v: unknown, max: number) =>
		Array.isArray(v) &&
		v.length >= 1 &&
		v.length <= max &&
		v.every((s) => clean(s, 80)) &&
		new Set(v.map((s) => s.toLowerCase())).size === v.length;
	if (
		!form ||
		!clean(form.title, 80) ||
		!clean(form.storage, 80) ||
		typeof form.persistent !== "boolean" ||
		!labels(form.fields, 4) ||
		!labels(form.actions, 3) ||
		!Array.isArray(form.steps) ||
		form.steps.length < 2 ||
		form.steps.length > 10 ||
		form.steps.some(
			(s) =>
				!s ||
				!form.actions.includes(s.action) ||
				!clean(s.expected, 80) ||
				!Array.isArray(s.values) ||
				s.values.length !== form.fields.length ||
				s.values.some((v) => !clean(v, 160, true)),
		) ||
		form.actions.some((a) => !form.steps.some((s) => s.action === a)) ||
		new Set(form.steps.map((s) => JSON.stringify(s))).size < 2
	)
		throw Error(
			"Each action needs a concrete check with one input per field and an exact visible result.",
		);
	return form;
}
export const formFiles = [
	"server/operation.mjs",
	"client/index.html",
	"server.mjs",
	"client/form.js",
	"client/form.css",
];
export async function draftForm(
	idea: string,
	privateDir: string,
	signal: AbortSignal,
) {
	mkdirSync(privateDir, { mode: 0o700 });
	const attempts = [];
	const system =
		"Plan a small single-page local form app. Use the owner's title, field labels, button labels and exact result strings. Give an ordered walkthrough of concrete input/output examples including edge cases. Each step sets EVERY field, in the declared order, and presses one named button. Use empty string for an empty field. The result must be the literal short text the user should see, without quotes or explanation. Preserve all examples in the brief. Use persistent=true only when records must survive restart. All steps share one app. Return JSON.";
	let feedback = "";
	for (let turn = 1; turn <= 2; turn++) {
		const prompt = idea + feedback;
		const properties = { ...schema.properties };
		if (/\bno (?:storage|persistence)\b/i.test(idea))
			properties.persistent = { type: "boolean", const: false };
		const out = await localCompletion(
			system,
			prompt,
			privateDir,
			signal,
			JSON.stringify({ ...schema, properties }),
		);
		writeFileSync(
			join(privateDir, "prompt-" + turn + ".txt"),
			system + "\n" + prompt,
			{ flag: "wx" },
		);
		writeFileSync(join(privateDir, "response-" + turn + ".txt"), out.raw, {
			flag: "wx",
		});
		attempts.push({
			stage: "form-plan",
			model: weightsHash,
			runtime: out.runtime,
			durationMs: out.durationMs,
			promptHash: sha256(system + "\n" + prompt),
			responseHash: sha256(out.raw),
		});
		try {
			const form = parseForm(out.raw);
			form.storage = form.persistent
				? "Local SQLite key/value records, retained across app restarts"
				: "No saved records";
			const plan: IdeaPlan = {
				title: form.title,
				screens: [form.fields.join(" · ") + " → " + form.actions.join(" / ")],
				data: [form.storage],
				form,
				examples: form.steps.map((s) => ({
					when:
						form.fields
							.map((f, i) => f + " = " + JSON.stringify(s.values[i]))
							.join(", ") +
						" → " +
						s.action,
					expect: s.expected,
				})),
				tasks: [
					{
						role: "backend",
						file: "server/operation.mjs",
						goal: "Implement the approved actions and storage behavior.",
						after: [],
					},
					{
						role: "frontend",
						file: "client/index.html",
						goal: "Build the accessible form, actions and visible result.",
						after: [1],
					},
				],
			};
			return { plan, attempts };
		} catch (e) {
			if (turn === 2) throw e;
			feedback = "\nCorrect the plan: " + String(e);
		}
	}
	throw Error("Form planning failed");
}
