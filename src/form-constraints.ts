import type { FormPlan } from "./form-plan.ts";

export type Constraints = {
	fields: Record<string, string>;
	invalid?: string;
	operation: string;
	key?: string;
	value?: string;
	message?: string;
};

// Check competing input contracts against the operator-visible examples. The
// worker still supplies the calculation, which only executes inside Docker.
function numeric(form: FormPlan, action: string): Constraints | undefined {
	const rows = form.steps.filter((s) => s.action === action);
	const number = (s: string) => s.trim() !== "" && Number.isFinite(Number(s));
	const errors = [
		...new Set(rows.filter((s) => !number(s.expected)).map((s) => s.expected)),
	];
	const invalid = errors[0];
	if (
		!invalid ||
		errors.length !== 1 ||
		rows.filter((s) => number(s.expected)).length < 2
	)
		return;
	const count = form.fields.length;
	for (let mask = 0; mask < 2 ** count; mask++) {
		const whole = (i: number) => !!(mask & (1 << i));
		const fit = rows.every((s) => {
			const valid = s.values.every(
				(v, i) =>
					number(v) &&
					(!whole(i) || (Number.isSafeInteger(Number(v)) && Number(v) > 0)),
			);
			return valid === number(s.expected);
		});
		if (fit)
			return {
				operation: "compute",
				invalid,
				fields: Object.fromEntries(
					form.fields.map((f, i) => [
						f,
						whole(i) ? "positive whole number" : "finite number",
					]),
				),
			};
	}
}

// A record contract is eligible only if reads actually recover a previous
// write and the same rules explain the complete ordered walkthrough.
function records(form: FormPlan): Map<string, Constraints> | undefined {
	if (!form.persistent || form.actions.length < 2 || form.fields.length < 2)
		return;
	for (let mask = 1; mask < 2 ** form.actions.length - 1; mask++) {
		for (const [ki, key] of form.fields.entries())
			for (const [vi, value] of form.fields.entries()) {
				if (ki === vi) continue;
				for (const fold of [false, true]) {
					const contracts = new Map<string, Constraints>(),
						saved = new Map<string, string>();
					let hits = 0,
						consistent = true;
					for (const [i, action] of form.actions.entries()) {
						const write = !!(mask & (1 << i));
						contracts.set(action, {
							key,
							value,
							operation: write ? "write key/value" : "read key/value",
							fields: Object.fromEntries(
								form.fields.map((f) => [
									f,
									f === key
										? fold
											? "required lowercase key"
											: "required text"
										: write && f === value
											? "required text"
											: "raw",
								]),
							),
						});
					}
					for (const row of form.steps) {
						const c = contracts.get(row.action);
						if (!c) throw Error("Unplanned action in repair examples");
						const write = c.operation === "write key/value";
						const k = row.values[ki]?.trim() ?? "",
							v = row.values[vi]?.trim() ?? "",
							id = fold ? k.toLowerCase() : k;
						if (!k || (write && !v)) {
							c.invalid ??= row.expected;
							consistent = c.invalid === row.expected;
						} else if (!write && saved.has(id)) {
							hits++;
							consistent = saved.get(id) === row.expected;
						} else {
							c.message ??= row.expected;
							consistent = c.message === row.expected;
							if (write) saved.set(id, v);
						}
						if (!consistent) break;
					}
					if (
						consistent &&
						hits > 0 &&
						[...contracts.values()].every((c) => c.message !== undefined)
					) {
						for (const c of contracts.values())
							if (c.operation === "read key/value" && !c.invalid && c.message)
								c.invalid = c.message;
						return contracts;
					}
				}
			}
	}
}
export function exampleConstraints(form: FormPlan) {
	const contracts = records(form);
	if (contracts) return contracts;
	const found = new Map<string, Constraints>();
	for (const action of form.actions) {
		const candidate = numeric(form, action);
		if (candidate) found.set(action, candidate);
	}
	return found;
}
