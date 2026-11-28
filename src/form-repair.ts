import type { FormPlan } from "./form-plan.ts";
import { exampleConstraints } from "./form-constraints.ts";
import type { Observation } from "./form-check.ts";

const types = [
	"raw",
	"trim",
	"required text",
	"required lowercase key",
	"positive whole number",
	"finite number",
];
const choice = (values: string[]) => ({ type: "string", enum: values });
const record = (properties: Record<string, unknown>) => ({
	type: "object",
	properties,
	required: Object.keys(properties),
	additionalProperties: false,
});

export function validationRepairAction(form: FormPlan, checks: Observation[]) {
	if (
		form.persistent ||
		checks.length !== form.steps.length ||
		!checks.every((check, i) => check.step === i + 1)
	)
		return;
	const failures = form.steps.filter((_, i) => !checks[i]?.passed);
	const action = failures[0]?.action;
	if (!action) return;
	const contract = exampleConstraints(form).get(action);
	if (
		contract?.operation === "compute" &&
		failures.every(
			(step) => step.action === action && step.expected === contract.invalid,
		)
	)
		return action;
}

export function repairSchema(form: FormPlan, validationAction?: string) {
	const contracts = exampleConstraints(form);
	if (validationAction) {
		const contract = contracts.get(validationAction);
		if (!contract?.invalid) throw Error("Missing numeric validation contract");
		return JSON.stringify(
			record({
				fields: record(
					Object.fromEntries(
						form.fields.map((f) => [
							f,
							choice(
								contract.fields[f] === "finite number"
									? ["finite number"]
									: ["positive whole number", "finite number"],
							),
						]),
					),
				),
				invalid: choice([contract.invalid]),
			}),
		);
	}
	return JSON.stringify(
		record(
			Object.fromEntries(
				form.actions.map((action) => {
					const match = contracts.get(action);
					const messages = [
						...new Set(
							form.steps
								.filter((step) => step.action === action)
								.map((step) => step.expected),
						),
					];
					return [
						action,
						record({
							fields: record(
								Object.fromEntries(
									form.fields.map((f) => [
										f,
										choice(match?.fields[f] ? [match.fields[f]] : types),
									]),
								),
							),
							invalid: choice(
								match?.invalid
									? [match.invalid]
									: [...new Set([...messages, "Invalid input"])],
							),
							operation: choice(
								match
									? [match.operation]
									: ["compute", "write key/value", "read key/value", "custom"],
							),
							key: choice(match?.key ? [match.key] : form.fields),
							value: choice(match?.value ? [match.value] : form.fields),
							message: choice(match?.message ? [match.message] : messages),
							expression: { type: "string", maxLength: 900 },
						}),
					];
				}),
			),
		),
	);
}
export const repairInstruction =
	"Repair each button independently. fields chooses input validation and normalization per field. For a field unused by that button select raw (it may be blank). Use required lowercase key for case-insensitive keys, required text for nonempty case-preserving values, positive whole number for positive integer counts. invalid is the exact output for invalid inputs. operation is compute, write key/value (upsert and return message), read key/value (return saved value or message if absent), or custom. Choose key and value fields by label. message means success text for writes or missing-record text for reads. For compute, expression is ONLY a JavaScript expression using validated variables a,b,c,d in field order. For custom use a JS expression using a,b,c,d and store. For unused expression write empty string. Follow the approved behavior and the exact results of each example.";
type ActionRepair = {
	fields: Record<string, string>;
	invalid: string;
	operation: string;
	key: string;
	value: string;
	message: string;
	expression: string;
};
function validationLines(
	form: FormPlan,
	a: Pick<ActionRepair, "fields" | "invalid">,
) {
	const lines: string[] = [];
	for (const [i, field] of form.fields.entries()) {
		const name = "abcd"[i],
			kind = a.fields[field],
			input = "values[" + i + "]";
		if (!kind || !types.includes(kind)) throw Error("Unknown input validation");
		const numeric =
			kind === "positive whole number" || kind === "finite number";
		const expression = numeric
			? "Number(" + input + ")"
			: kind === "raw"
				? input
				: input +
					".trim()" +
					(kind === "required lowercase key" ? ".toLowerCase()" : "");
		lines.push("    const " + name + " = " + expression + ";");
		const invalid = numeric
			? "!" +
				input +
				".trim() || " +
				(kind === "positive whole number"
					? "!Number.isSafeInteger(" + name + ") || " + name + " <= 0"
					: "!Number.isFinite(" + name + ")")
			: kind.startsWith("required")
				? "!" + name
				: "";
		if (invalid)
			lines.push(
				"    if (" + invalid + ") return " + JSON.stringify(a.invalid) + ";",
			);
	}
	return lines;
}

export function addInputValidation(
	form: FormPlan,
	action: string,
	raw: string,
	prior: string,
) {
	const guard = JSON.parse(raw);
	const contract = exampleConstraints(form).get(action);
	const header =
		/^export function operate\s*\(\s*action\s*,\s*values\s*,\s*store\s*\)\s*\{/;
	if (
		contract?.operation !== "compute" ||
		!contract.invalid ||
		guard?.invalid !== contract.invalid ||
		!form.fields.every(
			(field) =>
				guard.fields?.[field] === "finite number" ||
				(guard.fields?.[field] === "positive whole number" &&
					contract.fields[field] === "positive whole number"),
		) ||
		!header.test(prior)
	)
		throw Error("Invalid input validation repair");
	const lines = [
		"  if (action === " + JSON.stringify(action) + ") {",
		...validationLines(form, guard),
		// The existing calculation still receives strings. Use the same numeric
		// interpretation as the guard for inputs such as "1e2".
		"    values = [" +
			form.fields.map((_, i) => "String(" + "abcd"[i] + ")").join(", ") +
			"];",
		"  }",
	];
	return prior.replace(
		header,
		(signature) => signature + "\n" + lines.join("\n") + "\n",
	);
}

export function repairedModule(form: FormPlan, raw: string) {
	const actions = JSON.parse(raw) as Record<string, ActionRepair>;
	const lines = ["export function operate(action, values, store) {"];
	for (const label of form.actions) {
		const a = actions[label];
		if (
			!a ||
			!form.fields.includes(a.key) ||
			!form.fields.includes(a.value) ||
			typeof a.invalid !== "string" ||
			typeof a.message !== "string" ||
			typeof a.expression !== "string"
		)
			throw Error("Incomplete action repair");
		lines.push(
			"  if (action === " + JSON.stringify(label) + ") {",
			...validationLines(form, a),
		);
		const key = "abcd"[form.fields.indexOf(a.key)],
			value = "abcd"[form.fields.indexOf(a.value)];
		if (a.operation === "write key/value")
			lines.push(
				"    store.set(String(" + key + "), String(" + value + "));",
				"    return " + JSON.stringify(a.message) + ";",
			);
		else if (a.operation === "read key/value")
			lines.push(
				"    return store.get(String(" +
					key +
					")) ?? " +
					JSON.stringify(a.message) +
					";",
			);
		else if (["compute", "custom"].includes(a.operation) && a.expression.trim())
			lines.push("    return String(" + a.expression + ");");
		else throw Error("Unknown action operation or missing calculation");
		lines.push("  }");
	}
	return [...lines, '  throw Error("Unknown action");', "}", ""].join("\n");
}
