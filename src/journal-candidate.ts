import { DatabaseSync } from "node:sqlite";
import {
	existsSync,
	mkdirSync,
	writeFileSync,
	mkdtempSync,
} from "node:fs";
import { join } from "node:path";
import { baselineView } from "./idea-baseline.ts";
import { journalRequests, renderJournalTests } from "./journal-tests.ts";
import type { IdeaPlan } from "./idea-plan.ts";
import { git, sha256 } from "./fixture.ts";
import {
	directory,
	freshStamp,
	inspectProjectRepository,
} from "./workspace.ts";
import { files, writeJournalFile, type AppFile } from "./journal-code.ts";

export function journalCandidate(state: string, id: string, digest: string) {
	directory(state);
	const db = new DatabaseSync(join(state, "ideas.sqlite"), { readOnly: true });
	try {
		const row = db
			.prepare("SELECT body,digest,decision FROM idea_plan WHERE id=?")
			.get(id);
		if (
			row?.decision !== "approved" ||
			row.digest !== digest ||
			typeof row.body !== "string" ||
			sha256(row.body) !== digest
		)
			throw Error("Build requires the exact approved plan");
		const body = JSON.parse(row.body) as {
			repo: string;
			stamp: string;
			idea: string;
			plan: IdeaPlan;
		};
		const original = inspectProjectRepository(body.repo, state);
		const suite = baselineView(db, id, digest);
		if (
			!suite ||
			suite.result !== "RED_BASELINE" ||
			original.base !== suite.base ||
			!original.base ||
			body.stamp !== freshStamp(original) ||
			suite.tests !== 5 ||
			suite.failed !== 5 ||
			suite.source !== renderJournalTests(suite.cases)
		)
			throw Error("Fresh repository or protected baseline changed");
		journalRequests(body.plan);
		if (
			!body.plan.tasks.some((t) => t.file === files[0]) ||
			!body.plan.tasks.some((t) => t.file === files[2])
		)
			throw Error("Unsupported journal file contract");
		const root = join(state, "build-" + digest);
		const brief =
			body.idea +
			" " +
			body.plan.data.join("; ") +
			" " +
			body.plan.tasks.map((t) => t.goal).join(" ");
		return {
			root,
			candidate: join(root, "candidate"),
			suite,
			base: original.base,
			original: original.repo,
			brief,
			id,
			digest,
		};
	} finally {
		db.close();
	}
}
export type Candidate = ReturnType<typeof journalCandidate>;
export function ensureCheckout(c: Candidate) {
	mkdirSync(c.root, { recursive: true });
	directory(c.root);
	if (!existsSync(c.candidate)) {
		git(
			c.root,
			"clone",
			"--quiet",
			"--local",
			"--no-hardlinks",
			"--no-checkout",
			"--",
			c.original,
			c.candidate,
		);
		git(c.candidate, "switch", "-c", "review/rain-journal", c.base);
	}
	directory(c.candidate);
	if (
		git(c.candidate, "rev-parse", "--show-toplevel")
			.trim()
			.replaceAll("\\", "/")
			.toLowerCase() !== c.candidate.replaceAll("\\", "/").toLowerCase() ||
		git(c.candidate, "merge-base", c.base, "HEAD").trim() !== c.base
	)
		throw Error("Unexpected candidate checkout");
}
export async function draftFiles(
	c: Candidate,
	signal: AbortSignal,
	fix?: { file: AppFile; reason: string },
) {
	ensureCheckout(c);
	if (git(c.candidate, "status", "--porcelain").trim())
		throw Error("Candidate has uncommitted edits");
	const list = fix ? [fix.file] : files;
	for (const file of list) {
		if (!files.includes(file)) throw Error("Unknown application file");
		if (!fix && existsSync(join(c.candidate, file))) continue;
		const dir = mkdtempSync(join(c.root, "turn-"));
		const record = await writeJournalFile(
			c.candidate,
			dir,
			file,
			c.brief,
			signal,
			fix?.reason,
		);
		writeFileSync(join(dir, "commit.json"), JSON.stringify(record, null, 2));
		console.log(record.role, file, record.commit, record.durationMs + "ms");
	}
}
export function verifyScope(c: Candidate) {
	ensureCheckout(c);
	if (git(c.candidate, "status", "--porcelain").trim())
		throw Error("Dirty candidate");
	const sha = git(c.candidate, "rev-parse", "HEAD").trim();
	const changed = git(c.candidate, "diff", "--name-only", c.base, sha)
		.trim()
		.split(/\r?\n/)
		.sort();
	if (JSON.stringify(changed) !== JSON.stringify([...files].sort()))
		throw Error("Diff exceeds approved app and its runtime assets");
	const patch = git(c.candidate, "diff", "--binary", c.base, sha);
	return { sha, patch };
}
