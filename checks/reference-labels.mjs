// Verifier positive control. This file is never passed to either model.
export function normalizeLabels(labels) {
	const seen = new Set();
	for (const original of labels) {
		const label = original.trim().toLowerCase();
		if (label) seen.add(label);
	}
	return [...seen];
}
