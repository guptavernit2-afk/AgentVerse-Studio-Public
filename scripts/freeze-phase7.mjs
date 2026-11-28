import {
	mkdtempSync,
	mkdirSync,
	cpSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { git, sha256 } from "../src/fixture.ts";
export const brief = {
	subtitle:
		"Repair the backend activeCues(cues, ms) lookup. Return the text of every cue active at that millisecond, in original source order. Include the start, exclude the end. Preserve overlaps and empty results.",
	lending:
		"Finish the lending desk starter. Backend loanState(row) returns BACK for returned loans, LATE for due before today, otherwise OUT. Connector wireStatus translates these codes into the HTTP status DTO. Frontend loanView(dto) provides a text label and overdue flag for the browser. Keep the SQLite checkout, duplicate check and returns API working.",
};
export const change = {
	instruction:
		"Implement loanView(dto). Return {text:'Overdue',overdue:true} for status overdue, {text:'Returned',overdue:false} for returned and {text:'On loan',overdue:false} for open. The Overdue only filter uses this flag.",
	args: [{ due: "2026-01-11", today: "2026-01-15", returned: false }],
	expected: ["LATE", { status: "overdue" }, { text: "Overdue", overdue: true }],
};
export function freeze(parent) {
	const root = mkdtempSync(join(parent, "phase7-")),
		repos = {};
	for (const key of ["subtitle", "lending"]) {
		const repo = join(root, key);
		cpSync(resolve("checks/phase7", key), repo, { recursive: true });
		git(repo, "init", "-q", "-b", "main");
		git(repo, "add", ".");
		git(repo, "commit", "-qm", "Freeze " + key + " starter and public checks");
		repos[key] = {
			base: git(repo, "rev-parse", "HEAD").trim(),
			tree: git(repo, "rev-parse", "HEAD^{tree}").trim(),
			files: readdirSync(repo)
				.filter((f) => f !== ".git")
				.map((file) => ({
					file,
					sha256: sha256(readFileSync(join(repo, file))),
				})),
		};
	}
	const frozen = {
		frozenUtc: new Date().toISOString(),
		platform: git(process.cwd(), "rev-parse", "HEAD").trim(),
		oracle: sha256(readFileSync("tests/phase7-oracles.mjs")),
		brief,
		change,
		repos,
	};
	writeFileSync(
		join(root, "frozen.json"),
		JSON.stringify(frozen, null, 2) + "\n",
		{ flag: "wx" },
	);
	return root;
}
if (process.argv[1]?.endsWith("freeze-phase7.mjs")) {
	const parent = process.argv[2];
	mkdirSync(parent, { recursive: true });
	console.log(freeze(parent));
}
