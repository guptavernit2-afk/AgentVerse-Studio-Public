import type { checkCandidate } from "./form-check.ts";

export type FormChecks = Awaited<ReturnType<typeof checkCandidate>>;

function passingChecks(checks: FormChecks) {
	const passed = new Set<string>();
	if (
		checks.backend.length &&
		!checks.backend.some(
			(c) => c.step === 0 && c.detail.startsWith("Syntax check failed:"),
		)
	)
		passed.add("syntax");
	if (checks.backend.some((c) => c.step > 0)) passed.add("startup");
	for (const lane of ["backend", "browser"] as const)
		for (const c of checks[lane])
			if (c.passed) passed.add(lane + " step " + c.step);
	return passed;
}

export function compareFormChecks(kept: FormChecks, proposed: FormChecks) {
	const prior = passingChecks(kept);
	const next = passingChecks(proposed);
	const lost = [...prior].filter((check) => !next.has(check));
	const gained = [...next].filter((check) => !prior.has(check));
	return { improved: !lost.length && gained.length > 0, lost, gained };
}
