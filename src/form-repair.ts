import type { FormPlan } from "./form-plan.ts";
import { exampleConstraints } from "./form-constraints.ts";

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
export function repairSchema(form: FormPlan) {
	const contracts = exampleConstraints(form);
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
		lines.push("  if (action === " + JSON.stringify(label) + ") {");
		for (const [i, field] of form.fields.entries()) {
			const name = "abcd"[i],
				kind = a.fields[field],
				input = "values[" + i + "]";
			if (!kind || !types.includes(kind))
				throw Error("Unknown input validation");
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
