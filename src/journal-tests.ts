import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { localCompletion, weightsHash } from "./local-process.ts";
import { platform, sha256 } from "./fixture.ts";
import type { IdeaPlan } from "./idea-plan.ts";

type Scenario = {
	name: string;
	date: string;
	values: number[];
	expected: number;
};
export type JournalCase = Scenario & {
	kind: "open" | "record" | "sum" | "reject" | "window";
	requirement: string;
};
type Request = {
	kind: JournalCase["kind"];
	requirement: string;
	description: string;
	amounts: number[];
};
export function journalRequests(plan: IdeaPlan): Request[] {
	const rule = (pattern: RegExp) =>
		plan.examples.find((e) => pattern.test(e.rule ?? ""));
	const opening = plan.examples[0],
		record = rule(/record.*date.*(?:seven|7)[- ]day/i),
		sum = rule(/\d.*\d.*total/i),
		reject = rule(/reject negative/i);
	const amount = (s: string) =>
		[...s.matchAll(/(-?\d+(?:\.\d+)?)\s*mm\b/gi)].map((m) => Number(m[1]));
	const frontend = plan.tasks.find((t) => t.role === "frontend");
	const a = amount(record?.when ?? ""),
		values = amount(sum?.rule ?? ""),
		negative = amount(reject?.when ?? "");
	if (
		!opening?.rule ||
		!record?.rule ||
		!sum?.rule ||
		!reject?.rule ||
		a[0] === undefined ||
		values.length !== 3 ||
		negative.length !== 1 ||
		negative[0] === undefined ||
		negative[0] >= 0 ||
		values[0] === undefined ||
		values[1] === undefined ||
		values[0] + values[1] !== values[2] ||
		plan.examples.some((e) => ![opening, record, sum, reject].includes(e)) ||
		!plan.data.some((r) => /^[A-Za-z]\w* \(date, \w+\)$/.test(r)) ||
		!frontend ||
		!/selected date and six preceding dates/i.test(frontend.goal)
	)
		throw Error(
			"This generator needs an approved dated measurement journal with a seven-day window, numeric examples and negative rejection.",
		);
	return [
		{
			kind: "open",
			requirement: opening.rule,
			description:
				"Open the journal and check that the form and entries list are visible.",
			amounts: [],
		},
		{
			kind: "record",
			requirement: record.rule,
			description: record.when + " " + record.expect,
			amounts: [a[0]],
		},
		{
			kind: "sum",
			requirement: sum.rule,
			description: sum.when + " " + sum.expect,
			amounts: values.slice(0, 2),
		},
		{
			kind: "reject",
			requirement: reject.rule,
			description: reject.when + " " + reject.expect,
			amounts: [negative[0]],
		},
		{
			kind: "window",
			requirement: frontend.goal,
			description:
				"Choose four different positive measurements at offsets -7, -6, 0 and +1 days from the selected date. Only the second and third readings count toward the displayed total.",
			amounts: [],
		},
	];
}
const fixed = (value: number) => ({ type: "number", enum: [value] });
function schema(r: Request) {
	const numeric = { type: "integer", minimum: 1, maximum: 20 };
	const count = r.kind === "window" ? 4 : r.amounts.length;
	return {
		type: "object",
		additionalProperties: false,
		required: ["name", "date", "values", "expected"],
		properties: {
			name: { type: "string", minLength: 4, maxLength: 70 },
			date: {
				type: "string",
				pattern: "^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$",
			},
			values: {
				type: "array",
				minItems: count,
				maxItems: count,
				items: r.kind === "window" ? numeric : { type: "number" },
			},
			expected:
				r.kind === "record" || r.kind === "sum"
					? fixed(r.amounts.reduce((sum, n) => sum + n, 0))
					: r.kind === "window"
						? { type: "number" }
						: fixed(0),
		},
	};
}
export function readScenario(raw: string, request: Request): JournalCase {
	const c = JSON.parse(raw);
	if (
		!c ||
		Object.keys(c).sort().join() !== "date,expected,name,values" ||
		typeof c.name !== "string" ||
		!c.name.trim() ||
		c.name.length > 70 ||
		/[\r\n]/.test(c.name) ||
		typeof c.date !== "string" ||
		!/^20\d\d-\d\d-\d\d$/.test(c.date) ||
		Number.isNaN(Date.parse(c.date)) ||
		new Date(c.date).toISOString().slice(0, 10) !== c.date ||
		!Array.isArray(c.values) ||
		!c.values.every(Number.isFinite) ||
		!Number.isFinite(c.expected)
	)
		throw Error("Return a valid date and the requested numeric readings.");
	const window = request.kind === "window";
	if (
		window
			? c.values.length !== 4 ||
				c.values.some((v: number) => !Number.isInteger(v) || v < 1 || v > 20) ||
				new Set(c.values).size !== 4
			: JSON.stringify(c.values) !== JSON.stringify(request.amounts)
	)
		throw Error(
			window
				? "Choose four different positive whole numbers from 1 to 20."
				: "Use these exact inputs in order: " + JSON.stringify(request.amounts),
		);
	const outcome = window
		? c.values[1] + c.values[2]
		: request.kind === "reject"
			? 0
			: request.amounts.reduce((sum, n) => sum + n, 0);
	if (c.expected !== outcome)
		throw Error("For these readings the expected total is " + outcome + ".");
	return {
		kind: request.kind,
		requirement: request.requirement,
		name: c.name.trim(),
		date: c.date,
		values: c.values,
		expected: c.expected,
	};
}
export async function generateJournalTests(
	plan: IdeaPlan,
	dir: string,
	signal: AbortSignal,
) {
	const cases: JournalCase[] = [],
		attempts = [];
	const system =
		"You are the test author. Supply one concrete browser test vector for the approved rule. Use a short descriptive test name and a valid calendar date. Values are the measurements in the specified order. Expected is the displayed total after the operation. Return JSON.";
	for (const request of journalRequests(plan)) {
		let feedback = "";
		for (let turn = 1; turn <= 2; turn++) {
			const prompt =
				request.description +
				"\n" +
				(request.kind === "window"
					? "Use four different small whole numbers. Calculate expected by adding only the two middle values."
					: "Set values to " +
						JSON.stringify(request.amounts) +
						". An empty journal or a rejected entry leaves total zero.") +
				feedback;
			const key = request.kind + "-" + turn;
			writeFileSync(join(dir, key + ".prompt.txt"), system + "\n" + prompt, {
				flag: "wx",
				mode: 0o600,
			});
			const answer = await localCompletion(
				system,
				prompt,
				dir,
				signal,
				JSON.stringify(schema(request)),
			);
			writeFileSync(join(dir, key + ".response.txt"), answer.raw, {
				flag: "wx",
				mode: 0o600,
			});
			attempts.push({
				key,
				runtime: answer.runtime,
				model: weightsHash,
				promptHash: sha256(system + "\n" + prompt),
				responseHash: sha256(answer.raw),
				durationMs: answer.durationMs,
			});
			try {
				cases.push(readScenario(answer.raw, request));
				break;
			} catch (e) {
				if (turn === 2) throw e;
				feedback =
					"\nCorrect the vector. " +
					(e instanceof Error ? e.message : "Invalid vector");
			}
		}
	}
	const source = renderJournalTests(cases);
	return { cases, attempts, source, hash: sha256(source) };
}
export function renderJournalTests(cases: JournalCase[]) {
	const driver = readFileSync(
		join(platform, "checks", "measurement-journal", "browser-driver.mjs"),
		"utf8",
	);
	const source = driver.replace("/* frozen test vectors */ []", () =>
		JSON.stringify(cases, null, 2),
	);
	if (source === driver) throw Error("Test driver has no vector slot");
	return source;
}
