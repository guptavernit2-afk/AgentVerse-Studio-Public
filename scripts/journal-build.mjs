import { readFileSync } from "node:fs";
import { join } from "node:path";
import { journalCandidate, draftFiles } from "../src/journal-candidate.ts";
const [op, state, digest, file, ...feedback] = process.argv.slice(2);
if (!op || !state || !/^[a-f0-9]{64}$/.test(digest ?? ""))
	throw Error(
		"Supply operation, private project state, and exact approved plan digest",
	);
const current = readFileSync(join(state, "current-project"), "utf8").trim();
if (!current.startsWith("idea:")) throw Error("Choose an idea project");
const c = journalCandidate(state, current.slice(5), digest);
if (op === "draft") await draftFiles(c, AbortSignal.timeout(1800000));
else if (op === "repair" && feedback.length)
	await draftFiles(c, AbortSignal.timeout(240000), {
		file,
		reason: feedback.join(" "),
	});
else if (op === "verify") {
	const { verifyJournal } = await import("../src/journal-verify.ts");
	const r = await verifyJournal(c, AbortSignal.timeout(300000));
	console.log(r.result, r.sha, r.tests, r.suiteHash);
} else throw Error("Unknown build operation");
