import { join } from "node:path";
import { assertSeparateRoots, git } from "./fixture.ts";
import { directory, type Enrollment, enroll, snapshot } from "./workspace.ts";

export type Member = {
	task: string;
	run: string;
	file: string;
	sha: string;
	scope: Enrollment;
};
export function checkOriginal(scope: Enrollment, state: string) {
	const e = enroll(scope, state);
	if (
		e.base !== scope.base ||
		e.branch !== scope.branch ||
		e.testHash !== scope.testHash ||
		e.suiteHash !== scope.suiteHash
	)
		throw Error(
			"Stale original base or check; create a new reviewed candidate",
		);
}
export function startMerge(dir: string, repo: string, base: string) {
	const work = join(dir, "workspace");
	git(
		dir,
		"clone",
		"--quiet",
		"--local",
		"--no-hardlinks",
		"--no-checkout",
		"--",
		directory(repo),
		work,
	);
	git(work, "remote", "remove", "origin");
	assertSeparateRoots(join(repo, ".git"), join(work, ".git"));
	git(work, "switch", "--quiet", "-c", "studio-integration", base);
	git(work, "switch", "--quiet", "-c", "studio-staging", base);
	return work;
}
export function verifyHistory(
	repo: string,
	base: string,
	sha: string,
	file: string,
) {
	if (
		![base, sha].every((s) => /^[0-9a-f]{40}$/.test(s)) ||
		sha === base ||
		git(repo, "merge-base", base, sha).trim() !== base
	)
		throw Error("Stale candidate base");
	const commits = git(
		repo,
		"rev-list",
		"--reverse",
		"--parents",
		sha,
		`^${base}`,
	)
		.trim()
		.split("\n");
	if (commits.length > 2) throw Error("Unsupported candidate history");
	let parent = base;
	for (const item of commits) {
		const [commit, p, ...others] = item.trim().split(" ");
		if (!commit || p !== parent || others.length)
			throw Error("Candidate is not a linear attempt on its approved base");
		if (
			git(
				repo,
				"diff",
				"--no-renames",
				"--name-status",
				"-z",
				parent,
				commit,
				"--",
			) !== `M\0${file}\0`
		)
			throw Error("Unauthorized candidate path or protected contract change");
		snapshot(repo, commit, file);
		parent = commit;
	}
}
export function mergeMember(
	work: string,
	worker: string,
	base: string,
	sha: string,
	file: string,
) {
	verifyHistory(worker, base, sha, file);
	git(
		work,
		"fetch",
		"--quiet",
		"--no-tags",
		"--no-write-fetch-head",
		"--",
		directory(worker),
		sha,
	);
	try {
		git(work, "merge", "--no-ff", "--no-edit", "--no-stat", "-s", "ort", sha);
	} catch (error) {
		const conflicts = git(work, "diff", "--name-only", "--diff-filter=U", "-z")
			.split("\0")
			.filter(Boolean);
		if (conflicts.length)
			throw Error(`Merge conflict quarantined: ${conflicts.join(", ")}`);
		throw error;
	}
}
export function verifyTree(
	work: string,
	base: string,
	sha: string,
	members: Member[],
) {
	const changed = git(
		work,
		"diff",
		"--no-renames",
		"--name-only",
		"-z",
		base,
		sha,
		"--",
	)
		.split("\0")
		.filter(Boolean)
		.sort();
	const allowed = members.map((m) => m.file).sort();
	if (JSON.stringify(changed) !== JSON.stringify(allowed))
		throw Error("Merged tree violates path scope");
	for (const m of members) {
		if (
			git(work, "merge-base", sha, m.sha).trim() !== m.sha ||
			snapshot(work, sha, m.file) !== snapshot(work, m.sha, m.file)
		)
			throw Error("Merged bytes differ from scoped candidate");
	}
}
export function promote(work: string, base: string, sha: string) {
	if (git(work, "status", "--porcelain"))
		throw Error("Dirty integration workspace");
	const head = git(work, "rev-parse", "refs/heads/studio-integration").trim();
	if (head !== base && head !== sha)
		throw Error("Unexpected integration HEAD; quarantined");
	if (head === base) {
		if (git(work, "merge-base", base, sha).trim() !== base)
			throw Error(
				"Integration candidate does not descend from the expected base",
			);
		git(work, "switch", "--quiet", "--detach", sha);
		git(
			work,
			"update-ref",
			"-m",
			"Promote verified integration",
			"refs/heads/studio-integration",
			sha,
			base,
		);
	}
	git(work, "switch", "--quiet", "studio-integration");
	if (
		git(work, "rev-parse", "HEAD").trim() !== sha ||
		git(work, "status", "--porcelain")
	)
		throw Error("Promotion HEAD mismatch");
}
