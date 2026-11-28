import { randomUUID } from "node:crypto";
import {
	existsSync,
	readdirSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs";
import {
	dirname,
	isAbsolute,
	join,
	parse,
	relative,
	resolve,
	sep,
} from "node:path";
import { assertSeparateRoots, git, platform, sha256 } from "./fixture.ts";

export type Request = {
	repo: string;
	file: string;
	test: string;
	cases: string;
	bug: string;
	// Verifier-owned UTF-8 JSON copied at enrollment, never read from the worker.
	additionalCases?: string;
};
export type Enrollment = Request & {
	base: string;
	branch: string;
	suiteHash: string;
	testHash: string;
};
export function safePath(path: string) {
	if (
		path.length > 160 ||
		!path
			.split("/")
			.every(
				(p) =>
					/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p) &&
					!p.endsWith(".") &&
					!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(p),
			)
	)
		throw new Error("Unsupported repository-relative path");
	return path;
}
export function directory(path: string) {
	const abs = resolve(path);
	let current = parse(abs).root;
	for (const part of relative(current, abs).split(sep).filter(Boolean)) {
		current = join(current, part);
		const stat = lstatSync(current);
		if (!stat.isDirectory() || stat.isSymbolicLink())
			throw new Error("Linked or missing directory");
	}
	return realpathSync(abs);
}
function regular(root: string, path: string) {
	const file = join(root, safePath(path));
	directory(dirname(file));
	const stat = lstatSync(file);
	if (
		!stat.isFile() ||
		stat.isSymbolicLink() ||
		stat.nlink !== 1 ||
		stat.size > 65536
	)
		throw new Error("Expected bounded regular file");
	return file;
}
export function snapshot(repo: string, sha: string, file: string) {
	if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Expected exact commit");
	const path = safePath(file);
	const entry = git(repo, "ls-tree", sha, "--", path).trimEnd();
	if (
		!/^100644 blob [0-9a-f]{40}\t/.test(entry) ||
		entry.split("\t")[1] !== path
	)
		throw new Error("Unsupported Git entry");
	const size = Number(git(repo, "cat-file", "-s", `${sha}:${path}`));
	if (size > 65536) throw new Error("Git blob exceeds size limit");
	const data = git(repo, "show", `${sha}:${path}`);
	if (Buffer.byteLength(data) !== size || data.includes("\0"))
		throw new Error("Expected UTF-8 text");
	return data;
}
export function inspectProjectRepository(path: string, state: string) {
	if (!isAbsolute(path)) throw Error("Choose an absolute repository folder");
	const repo = directory(path);
	const managed = directory(state);
	assertSeparateRoots(repo, platform);
	assertSeparateRoots(managed, platform);
	assertSeparateRoots(managed, repo);
	const metadata = directory(join(repo, ".git"));
	// Read a local config as data, before running any porcelain against this repository.
	const config = join(metadata, "config");
	if (
		!lstatSync(config).isFile() ||
		existsSync(join(metadata, "commondir")) ||
		existsSync(join(metadata, "objects", "info", "alternates"))
	)
		throw new Error("Unsupported Git metadata");
	const keys = git(
		managed,
		"config",
		"--no-includes",
		"--file",
		config,
		"--name-only",
		"--list",
	)
		.trim()
		.split(/\r?\n/);
	if (
		keys.some(
			(k) =>
				!/^(core\.(repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|autocrlf|precomposeunicode)|remote\.[\w.-]+\.(url|fetch)|branch\.[\w./-]+\.(remote|merge)|user\.(name|email))$/.test(
					k,
				),
		)
	)
		throw new Error("Unsupported local Git configuration");
	if (
		realpathSync.native(git(repo, "rev-parse", "--show-toplevel").trim()) !==
		realpathSync.native(repo)
	)
		throw new Error("Expected repository root");
	const base = git(repo, "rev-parse", "--revs-only", "HEAD").trim() || null;
	const branch = git(repo, "symbolic-ref", "--short", "HEAD").trim();
	const entries = base
		? git(repo, "ls-tree", "-rz", base).split("\0").filter(Boolean)
		: [];
	if (
		entries.length > 256 ||
		entries.some(
			(e) =>
				!/^100(644|755) blob [a-f0-9]{40}\t/.test(e) ||
				(e.split("\t")[1] !== ".gitignore" &&
					!safePath(e.split("\t")[1] ?? "")),
		)
	)
		throw new Error("Unsupported or linked Git tree");
	if (
		git(repo, "ls-files", "-v", "-z")
			.split("\0")
			.some((entry) => entry && !entry.startsWith("H ")) ||
		git(
			repo,
			"--no-optional-locks",
			"status",
			"--porcelain=v1",
			"--untracked-files=all",
		)
	)
		throw new Error("Dirty original repository");
	return {
		repo,
		base,
		branch,
		files: entries.map((e) => e.slice(e.indexOf("\t") + 1)),
	};
}
type Repo = ReturnType<typeof inspectProjectRepository>;
export function freshStamp(r: Repo) {
	if (
		!r.files.every((f) =>
			/^(README(?:\.md|\.txt)?|LICEN[CS]E(?:\.md|\.txt)?|\.gitignore)$/i.test(
				f,
			),
		)
	)
		return null;
	if (readdirSync(r.repo).some((f) => f !== ".git" && !r.files.includes(f)))
		throw Error("Use a fresh repository without other working files");
	return sha256(JSON.stringify([r.repo, r.branch, r.base]));
}

export function inspectRepository(path: string, state: string) {
	const r = inspectProjectRepository(path, state);
	if (!r.base) throw Error("Coding requires a committed baseline");
	return { ...r, base: r.base };
}
export function enroll(request: Request, state: string): Enrollment {
	if (
		!isAbsolute(request.repo) ||
		!request.bug.trim() ||
		(request.additionalCases !== undefined &&
			Buffer.byteLength(request.additionalCases) > 16384) ||
		request.bug.length > 1200
	)
		throw new Error(
			"Supply absolute repository path and bounded bug description",
		);
	const { repo, base, branch } = inspectRepository(request.repo, state);
	const { file, test, cases } = request;
	if (
		![file, test, cases].every(safePath) ||
		!file.endsWith(".mjs") ||
		/(^|\/)(test|tests|checks|__tests__)(\/|$)|\.(test|spec)\.mjs$/i.test(
			file,
		) ||
		!test.endsWith(".test.mjs") ||
		!cases.endsWith(".cases.json") ||
		new Set([file, test, cases].map((p) => p.toLowerCase())).size !== 3
	)
		throw new Error(
			"Expected one source, one protected Node test and one case suite",
		);
	for (const path of [file, test, cases]) {
		const working = readFileSync(regular(repo, path), "utf8").replaceAll(
			"\r\n",
			"\n",
		);
		if (working !== snapshot(repo, base, path).replaceAll("\r\n", "\n"))
			throw new Error("Original file differs from commit");
	}
	return {
		...request,
		repo,
		base,
		branch,
		suiteHash: sha256(snapshot(repo, base, cases)),
		testHash: sha256(snapshot(repo, base, test)),
	};
}
export function checkout(runDir: string, e: Enrollment) {
	const worker = join(runDir, "candidate");
	git(
		runDir,
		"clone",
		"--quiet",
		"--local",
		"--no-hardlinks",
		"--no-checkout",
		"--",
		e.repo,
		worker,
	);
	git(worker, "remote", "remove", "origin");
	git(
		worker,
		"switch",
		"--quiet",
		"-c",
		`studio-attempt-${randomUUID()}`,
		e.base,
	);
	assertSeparateRoots(join(worker, ".git"), join(e.repo, ".git"));
	return worker;
}
export function candidate(
	worker: string,
	e: Enrollment,
	file: string,
	source: string,
) {
	if (file !== e.file || Buffer.byteLength(source) > 8192)
		throw new Error("Edit outside approved scope");
	const head = git(worker, "rev-parse", "HEAD").trim();
	if (
		git(worker, "status", "--porcelain") ||
		(head !== e.base &&
			git(worker, "diff", "--name-only", e.base, head).trim() !== e.file)
	)
		throw new Error("Unexpected worker changes");
	if (source === snapshot(worker, head, file))
		throw new Error("Model returned unchanged source");
	writeFileSync(regular(worker, file), source);
	git(worker, "add", "--", file);
	if (git(worker, "diff", "--cached", "--name-only").trim() !== file)
		throw new Error("Unexpected staged paths");
	git(worker, "commit", "-qm", `Propose repair for ${file}`);
	const sha = git(worker, "rev-parse", "HEAD").trim();
	if (
		git(worker, "diff", "--name-only", e.base, sha).trim() !== file ||
		sha256(snapshot(worker, sha, e.test)) !== e.testHash ||
		sha256(snapshot(worker, sha, e.cases)) !== e.suiteHash
	)
		throw new Error("Candidate scope or check integrity mismatch");
	return sha;
}
export function patch(worker: string, e: Enrollment, sha: string) {
	return git(
		worker,
		"diff",
		"--no-ext-diff",
		"--no-textconv",
		"--full-index",
		e.base,
		sha,
		"--",
		e.file,
	);
}
export function runDirectory(state: string, id: string, create = false) {
	if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))
		throw new Error("Invalid run ID");
	const dir = join(directory(state), id);
	if (create) mkdirSync(dir, { mode: 0o700 });
	return directory(dir);
}
