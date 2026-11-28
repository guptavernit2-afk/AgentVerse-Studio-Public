import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { git, platform, sha256 } from "./fixture.ts";
import { formFiles, parseForm, type FormPlan } from "./form-plan.ts";
import { browserChecks, checkCandidate, formSuiteHash } from "./form-check.ts";
import { compareFormChecks, type FormChecks } from "./form-retention.ts";
import { freshEntry } from "./idea-baseline.ts";
import {
	localCompletion,
	weightsHash,
	functionBodySchema,
	functionSource,
	bounded,
} from "./local-process.ts";
import { generatedSource } from "./journal-code.ts";
import {
	directory,
	freshStamp,
	inspectProjectRepository,
	snapshot,
} from "./workspace.ts";
import type { IdeaPlan } from "./idea-plan.ts";
import {
	addInputValidation,
	repairInstruction,
	repairedModule,
	repairSchema,
	validationRepairAction,
} from "./form-repair.ts";

export const formProfile = {
	profile: "node-http-sqlite-v1" as const,
	files: formFiles,
	connector: "server.mjs",
	checks: [],
};
const backend = "server/operation.mjs",
	frontend = "client/index.html";
const assetRoot = join(platform, "checks", "form-app");
function assets(form: FormPlan) {
	const server = readFileSync(join(assetRoot, "server.mjs"), "utf8").replace(
		"/* approved form */ null",
		() =>
			JSON.stringify({
				fields: form.fields,
				actions: form.actions,
				persistent: form.persistent,
			}),
	);
	return new Map([
		["server.mjs", server],
		["client/form.js", readFileSync(join(assetRoot, "form.js"), "utf8")],
		["client/form.css", readFileSync(join(assetRoot, "form.css"), "utf8")],
	]);
}
function approved(db: DatabaseSync, state: string, id: string, digest: string) {
	const row = db
		.prepare(
			"SELECT body FROM idea_plan WHERE id=? AND digest=? AND decision='approved'",
		)
		.get(id, digest);
	if (typeof row?.body !== "string" || sha256(row.body) !== digest)
		throw Error("Approve this exact plan before Build");
	const body = JSON.parse(row.body) as {
		repo: string;
		stamp: string;
		idea: string;
		plan: IdeaPlan;
	};
	const form = parseForm(JSON.stringify(body.plan.form));
	const repo = inspectProjectRepository(body.repo, state);
	if (freshStamp(repo) !== body.stamp)
		throw Error("Approved repository baseline changed");
	return { repo, form, brief: body.idea };
}
function workTree(repo: string, base: string) {
	if (git(repo, "status", "--porcelain"))
		throw Error("Candidate has uncommitted files");
	const sha = git(repo, "rev-parse", "HEAD").trim();
	if (
		git(repo, "merge-base", base, sha).trim() !== base ||
		git(repo, "diff", "--name-only", base, sha)
			.trim()
			.split(/\r?\n/)
			.sort()
			.join() !== [...formFiles].sort().join()
	)
		throw Error("Candidate differs from the approved file scope");
	return { sha, patch: git(repo, "diff", "--binary", base, sha) };
}
function writeAppFile(repo: string, file: string, source: string) {
	mkdirSync(dirname(join(repo, file)), { recursive: true });
	writeFileSync(join(repo, file), source);
	git(repo, "add", "--", file);
}
const directions = {
	[backend]:
		"Write only an ES module exporting function operate(action, values, store). action is the literal button label. values is the array of input strings in field order. Return the exact displayed string for every input (including numeric results as strings). Implement the general rule. For persistent apps use ONLY store.get(key) returning string or null and store.set(key, value) for SQLite. These methods are synchronous. Do not import anything or start a server.",
	[frontend]:
		"Write one complete HTML page. Use a labelled text input (type=text) per field, in the approved order, exact accessible labels. Include one form with a submit button for each action, exact button text. Use novalidate. Include output id=result aria-live=polite. Use ONLY external stylesheet /client/form.css and external deferred script /client/form.js in the head. The script reads all form inputs in order, posts the name of the pressed button, and sets #result. Use a main, h1 and a responsive viewport. No inline code or sample data.",
};
const signature = "export function operate(action, values, store)";
class InvalidFormSubmission extends Error {}
function workerSource(
	file: string,
	raw: string,
	form: FormPlan,
	structuredRepair: boolean,
	validation?: { action: string; prior: string },
) {
	if (validation)
		return addInputValidation(form, validation.action, raw, validation.prior);
	if (structuredRepair) return repairedModule(form, raw);
	if (file !== backend) return generatedSource(raw);
	const wrapped = functionSource(signature, raw);
	const body = wrapped.slice((signature + " {\n").length, -3).trim();
	// Some completions put a complete named function in the lines array.
	if (
		/^export function operate\s*\(\s*action\s*,\s*values\s*,\s*store\s*\)\s*\{/.test(
			body,
		)
	)
		return body + "\n";
	return wrapped;
}
function controls(form: FormPlan) {
	const escapeLabel = (label: string) =>
		label
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;");
	return [
		"<form novalidate>",
		...form.fields.map(
			(label, i) =>
				'<label for="f' +
				i +
				'">' +
				escapeLabel(label) +
				'</label><input type="text" id="f' +
				i +
				'">',
		),
		...form.actions.map(
			(label) => '<button type="submit">' + escapeLabel(label) + "</button>",
		),
		'</form><output id="result" aria-live="polite"></output>',
	].join("\n");
}
async function worker(
	repo: string,
	dir: string,
	file: keyof typeof directions,
	brief: string,
	form: FormPlan,
	feedback: string,
	signal: AbortSignal,
	useBodyRepair = false,
	validationAction?: string,
) {
	const role = file === backend ? "backend" : "frontend";
	const structuredRepair = file === backend && !!feedback && !useBodyRepair;
	const system = validationAction
		? "Repair input validation for the specified button. All valid calculations already pass. Choose finite number for finite numeric inputs, or positive whole number for positive integer counts. Use the approved invalid-input message. The retained calculation handles valid inputs."
		: structuredRepair
			? repairInstruction
			: file === backend
				? "You are the backend engineer. Write the BODY of a JavaScript function as an array of source lines. Its parameters action, values and store already exist. Do not write an outer declaration, import, export or wrapper. Return a primitive string."
				: "You are the local frontend engineer. Return only a complete HTML document.";
	const prior = validationAction
		? snapshot(repo, git(repo, "rev-parse", "HEAD").trim(), file)
		: existsSync(join(repo, file))
			? readFileSync(join(repo, file), "utf8")
			: "";
	mkdirSync(dir);
	let diagnosis = "";
	let reviewer = null;
	if (feedback) {
		const instruction =
			"Review this failed implementation. Explain the cause of each failed observation using the supplied source. Give precise repair instructions for the worker, including exact APIs or expressions where useful. No replacement file.";
		const caseFile = [
			directions[file],
			brief,
			prior,
			"Actual verifier observations: " + feedback,
		].join("\n");
		const advice = await localCompletion(instruction, caseFile, dir, signal);
		diagnosis = advice.raw.slice(0, 2200);
		writeFileSync(
			join(dir, "review-prompt.txt"),
			instruction + "\n" + caseFile,
		);
		writeFileSync(join(dir, "review-response.txt"), advice.raw);
		reviewer = {
			runtime: advice.runtime,
			model: weightsHash,
			durationMs: advice.durationMs,
			promptHash: sha256(instruction + "\n" + caseFile),
			responseHash: sha256(advice.raw),
		};
	}
	const prompt = [
		prior && "Current source of the retained candidate:\n" + prior,
		"Approved behavior: " + brief,
		structuredRepair &&
			"Approved inputs and exact results: " + JSON.stringify(form.steps),
		structuredRepair &&
			!validationAction &&
			"In expression use " +
				form.fields.map((field, i) => "abcd"[i] + " for " + field).join(", ") +
				". Write the expression for the approved calculation.",
		validationAction &&
			"Only repair validation for button " +
				JSON.stringify(validationAction) +
				".",
		"Input mapping: " +
			form.fields.map((label, i) => "values[" + i + "] is " + label).join(", "),
		!structuredRepair && directions[file],
		file === frontend &&
			"Include these accessible controls verbatim inside main. The runtime handles submission.\n" +
				controls(form),
		file === backend &&
			!structuredRepair &&
			"The signature is " +
				signature +
				". For database actions the provided store maps a normalized key directly to its string value. For arithmetic validate the original inputs before computing, including all examples.",
		feedback && "Verifier feedback: " + feedback,
		diagnosis && "Local reviewer's diagnosis:\n" + diagnosis,
		feedback &&
			!validationAction &&
			"Produce a corrected replacement addressing each reported failure.",
	]
		.filter(Boolean)
		.join("\n");
	writeFileSync(join(dir, "prompt.txt"), system + "\n" + prompt);
	const out = await localCompletion(
		system,
		prompt,
		dir,
		signal,
		structuredRepair
			? repairSchema(form, validationAction)
			: file === backend
				? functionBodySchema
				: undefined,
		file !== backend,
	);
	writeFileSync(join(dir, "response.txt"), out.raw);
	let source: string;
	try {
		source = workerSource(
			file,
			out.raw,
			form,
			structuredRepair,
			validationAction ? { action: validationAction, prior } : undefined,
		);
	} catch (err) {
		throw new InvalidFormSubmission(
			file +
				": " +
				(err instanceof Error ? err.message : "Invalid worker output"),
		);
	}
	writeAppFile(repo, file, source);
	if (git(repo, "diff", "--cached", "--name-only").trim())
		git(
			repo,
			"commit",
			"-qm",
			role + " agent: " + (feedback ? "repair " : "build ") + file,
		);
	const receipt = {
		role,
		structuredRepair,
		validationAction,
		reviewer,
		file,
		runtime: out.runtime,
		model: weightsHash,
		durationMs: out.durationMs,
		promptHash: sha256(system + "\n" + prompt),
		responseHash: sha256(out.raw),
		sourceHash: sha256(source),
		sha: git(repo, "rev-parse", "HEAD").trim(),
	};
	writeFileSync(join(dir, "receipt.json"), JSON.stringify(receipt));
	return receipt;
}
type Turn = Awaited<ReturnType<typeof worker>>;
type RunCheck = FormChecks;
type Report = {
	run: string;
	sha: string;
	base: string;
	digest: string;
	suiteHash: string;
	patchHash: string;
	baselineHash: string;
	attempts: { sha: string; checks: RunCheck; round?: number }[];
	turns: { folder: string; receipt: Turn }[];
};
function green(checks: RunCheck, n: number) {
	return [checks.backend, checks.browser].every(
		(list) =>
			list.length === n && list.every((c, i) => c.passed && c.step === i + 1),
	);
}

function repairTargets(checks: RunCheck, form: FormPlan, rejected: string) {
	const fixes = new Map<keyof typeof directions, string>();
	const failures = checks.backend.filter((c) => !c.passed);
	const explain = (list: typeof failures) =>
		JSON.stringify(list.map((c) => ({ ...c, input: form.steps[c.step - 1] }))) +
		rejected;
	if (failures.length) fixes.set(backend, explain(failures));
	const ui = checks.browser.find((c) => !c.passed);
	if (
		ui &&
		(!failures.length || /textbox|button|locator\.fill/.test(ui.detail))
	)
		fixes.set(frontend, explain([ui]));
	return fixes;
}

type RetainedReport = {
	run: string;
	round: number;
	sha: string;
	base: string;
	digest: string;
	suiteHash: string;
	checksHash: string;
	patchHash: string;
};

function retainedForm(
	db: DatabaseSync,
	state: string,
	id: string,
	digest: string,
	form: FormPlan,
	base: string | null,
) {
	if (
		!db
			.prepare(
				"SELECT name FROM sqlite_master WHERE type='table' AND name='form_retained'",
			)
			.get()
	)
		return null;
	const row = db
		.prepare("SELECT report, hash FROM form_retained WHERE id=? AND digest=?")
		.get(id, digest);
	if (!row) return null;
	if (typeof row.report !== "string" || sha256(row.report) !== row.hash)
		throw Error("Retained build receipt changed");
	const r = JSON.parse(row.report) as RetainedReport;
	if (
		!/^run-[a-zA-Z0-9]+$/.test(r.run) ||
		![1, 2, 3].includes(r.round) ||
		r.digest !== digest ||
		r.suiteHash !== formSuiteHash(form) ||
		(base !== null && r.base !== base) ||
		!/^[a-f0-9]{40}$/.test(r.sha) ||
		!/^[a-f0-9]{40}$/.test(r.base)
	)
		throw Error("Retained build scope changed");
	const root = directory(join(state, "form-" + digest, r.run)),
		repo = directory(join(root, "candidate"));
	const bytes = readFileSync(join(root, "checks-" + r.round + ".json"), "utf8");
	if (sha256(bytes) !== r.checksHash)
		throw Error("Retained check evidence changed");
	const { checks, sha, suiteHash } = JSON.parse(bytes) as {
		checks: RunCheck;
		sha: string;
		suiteHash: string;
	};
	const patch = git(repo, "diff", "--binary", r.base, r.sha);
	if (
		sha !== r.sha ||
		suiteHash !== r.suiteHash ||
		sha256(patch) !== r.patchHash ||
		git(repo, "rev-parse", "refs/heads/trial-round-" + r.round).trim() !== sha
	)
		throw Error("Retained candidate changed");
	return { ...r, checks, patch };
}

export function readRetainedForm(state: string, id: string, digest: string) {
	const db = new DatabaseSync(join(state, "ideas.sqlite"), { readOnly: true });
	try {
		const { form, repo } = approved(db, state, id, digest);
		const kept = retainedForm(db, state, id, digest, form, repo.base);
		return (
			kept && {
				sha: kept.sha,
				round: kept.round,
				patch: kept.patch,
				required: form.steps.length,
				apiPassed: kept.checks.backend.filter((c) => c.passed).length,
				browserPassed: kept.checks.browser.filter((c) => c.passed).length,
			}
		);
	} finally {
		db.close();
	}
}
function proveFiles(root: string, repo: string, r: Report, form: FormPlan) {
	for (const [file, source] of assets(form))
		if (snapshot(repo, r.sha, file) !== source)
			throw Error("Runtime scaffold differs from the checked source");
	function proveWorkerFile(file: string, revision: string): string {
		const sourceHash = sha256(snapshot(repo, revision, file));
		const turn = r.turns.findLast(
			(t) =>
				t.receipt.file === file &&
				t.receipt.sourceHash === sourceHash &&
				git(repo, "merge-base", t.receipt.sha, revision).trim() ===
					t.receipt.sha,
		);
		if (!turn || !/^turn-\d+$/.test(turn.folder))
			throw Error("Missing local worker receipt");
		const reviewer = turn.receipt.reviewer;
		if (
			reviewer &&
			(reviewer.model !== weightsHash ||
				sha256(readFileSync(join(root, turn.folder, "review-prompt.txt"))) !==
					reviewer.promptHash ||
				sha256(readFileSync(join(root, turn.folder, "review-response.txt"))) !==
					reviewer.responseHash)
		)
			throw Error("Local reviewer evidence changed");
		const bytes = readFileSync(join(root, turn.folder, "response.txt"), "utf8");
		const action = turn.receipt.validationAction;
		const source = workerSource(
			file,
			bytes,
			form,
			!!turn.receipt.structuredRepair,
			action
				? {
						action,
						prior: proveWorkerFile(
							file,
							git(repo, "rev-parse", turn.receipt.sha + "^").trim(),
						),
					}
				: undefined,
		);
		if (
			turn.receipt.model !== weightsHash ||
			sha256(bytes) !== turn.receipt.responseHash ||
			sha256(source) !== turn.receipt.sourceHash ||
			sha256(readFileSync(join(root, turn.folder, "prompt.txt"))) !==
				turn.receipt.promptHash ||
			snapshot(repo, turn.receipt.sha, file) !== source ||
			sha256(source) !== sourceHash
		)
			throw Error("Candidate differs from the local worker response");
		return source;
	}
	for (const file of [frontend, backend]) proveWorkerFile(file, r.sha);
}
export function readFormReview(state: string, id: string, digest: string) {
	const db = new DatabaseSync(join(state, "ideas.sqlite"), { readOnly: true });
	try {
		const { form, repo: original } = approved(db, state, id, digest);
		if (
			!db
				.prepare("SELECT name FROM sqlite_master WHERE name='form_review'")
				.get()
		)
			return null;
		const row = db
			.prepare("SELECT report,hash FROM form_review WHERE id=? AND digest=?")
			.get(id, digest);
		if (!row) return null;
		if (typeof row.report !== "string" || sha256(row.report) !== row.hash)
			throw Error("Build receipt changed");
		const r = JSON.parse(row.report) as Report,
			last = r.attempts.at(-1);
		if (
			!/^run-[a-zA-Z0-9]+$/.test(r.run) ||
			r.digest !== digest ||
			(original.base !== null && original.base !== r.base) ||
			r.suiteHash !== formSuiteHash(form) ||
			!last ||
			last.sha !== r.sha ||
			!green(last.checks, form.steps.length)
		)
			throw Error("Incomplete build verification");
		const root = directory(join(state, "form-" + digest, r.run)),
			repo = directory(join(root, "candidate"));
		const { sha, patch } = workTree(repo, r.base);
		if (
			sha !== r.sha ||
			sha256(patch) !== r.patchHash ||
			readFileSync(join(root, "tested.patch"), "utf8") !== patch ||
			sha256(readFileSync(join(root, "baseline.json"))) !== r.baselineHash
		)
			throw Error("Tested candidate or evidence changed");
		proveFiles(root, repo, r, form);
		for (const [index, attempt] of r.attempts.entries()) {
			const saved = readFileSync(
				join(root, "checks-" + (attempt.round ?? index + 1) + ".json"),
				"utf8",
			);
			if (
				saved !==
				JSON.stringify({
					sha: attempt.sha,
					suiteHash: r.suiteHash,
					checks: attempt.checks,
				})
			)
				throw Error("Attempt evidence changed");
		}
		const tests = form.steps.length * 2;
		return {
			repo,
			sha,
			base: r.base,
			digest,
			suiteHash: r.suiteHash,
			patch,
			tests,
			passed: tests,
			attempts: r.attempts.length,
			history: r.attempts.map(({ sha, checks, round }, index) => ({
				round: round ?? index + 1,
				sha,
				apiPassed: checks.backend.filter((c) => c.passed).length,
				browserPassed: checks.browser.filter((c) => c.passed).length,
				required: form.steps.length,
			})),
		};
	} finally {
		db.close();
	}
}
export async function buildForm(
	state: string,
	id: string,
	digest: string,
	signal: AbortSignal,
	progress: (s: string) => void,
) {
	const db = new DatabaseSync(join(state, "ideas.sqlite"));
	let lease: DatabaseSync | undefined;
	try {
		const { repo: original, form, brief } = approved(db, state, id, digest);
		const parent = join(state, "form-" + digest);
		mkdirSync(parent, { recursive: true });
		directory(parent);
		// SQLite releases this per-plan lock even after process termination.
		lease = new DatabaseSync(join(parent, "lease.sqlite"));
		lease.exec("BEGIN IMMEDIATE");
		if (readFormReview(state, id, digest)) return;
		const root = mkdtempSync(join(parent, "run-")),
			repo = join(root, "candidate");
		const suiteHash = formSuiteHash(form);
		progress("Checking the empty repository");
		const entry = await freshEntry(original, "client/index.html");
		let red: Awaited<ReturnType<typeof browserChecks>>;
		try {
			red = await browserChecks(entry.url, form, signal);
			if (
				red.status !== 404 ||
				entry.requested.length !== 1 ||
				red.cases.length
			)
				throw Error(
					"Expected the app page to be missing from the original revision",
				);
		} finally {
			entry.server.closeAllConnections();
			await new Promise<void>((ok) => entry.server.close(() => ok()));
		}
		const baseline = JSON.stringify({
			original: original.base,
			suiteHash,
			status: red.status,
			requested: entry.requested.length,
		});
		writeFileSync(join(root, "baseline.json"), baseline);
		approved(db, state, id, digest);
		git(
			root,
			"clone",
			"--quiet",
			"--no-hardlinks",
			"--no-checkout",
			"--",
			original.repo,
			repo,
		);
		if (original.base) git(repo, "switch", "-qc", "review/form", original.base);
		else
			git(repo, "commit", "--allow-empty", "-qm", "Empty private review base");
		git(repo, "remote", "remove", "origin");
		const base = git(repo, "rev-parse", "HEAD").trim();
		for (const [file, source] of assets(form)) writeAppFile(repo, file, source);
		git(repo, "commit", "-qm", "Add form runtime scaffold");
		const turns: Report["turns"] = [],
			attempts: Report["attempts"] = [];
		// The review checkout only moves after testing. Workers can fail or be
		// interrupted without replacing the retained tree.
		const workspace = join(root, "worker");
		git(repo, "worktree", "add", "--quiet", "--detach", workspace, "HEAD");
		const scaffold = git(repo, "rev-parse", "HEAD").trim();
		let best: { sha: string; round: number; checks: RunCheck } | undefined;
		let retained = retainedForm(db, state, id, digest, form, original.base);
		let turnNumber = 0,
			useBodyRepair = false;
		let fix = new Map<keyof typeof directions, string>([
			[backend, ""],
			[frontend, ""],
		]);
		for (let round = 1; round <= 3; round++) {
			const parentSha = best?.sha ?? scaffold;
			git(workspace, "switch", "--quiet", "--detach", parentSha);
			let submissionError = "";
			for (const [file, feedback] of fix) {
				approved(db, state, id, digest);
				progress(
					(feedback ? "Repairing " : "Building ") +
						file +
						" · attempt " +
						round,
				);
				const folder = "turn-" + ++turnNumber;
				try {
					const receipt = await worker(
						workspace,
						join(root, folder),
						file,
						brief,
						form,
						feedback,
						signal,
						useBodyRepair,
						file === backend && best && !useBodyRepair
							? validationRepairAction(form, best.checks.backend)
							: undefined,
					);
					turns.push({ folder, receipt });
				} catch (err) {
					if (!(err instanceof InvalidFormSubmission)) throw err;
					submissionError = err.message;
					break;
				}
			}
			if (submissionError) {
				writeFileSync(
					join(root, "selection-" + round + ".json"),
					JSON.stringify({
						round,
						parentSha,
						retainedSha: best?.sha ?? null,
						submissionError,
					}),
				);
				useBodyRepair = true;
				for (const [file, reason] of fix)
					fix.set(
						file,
						reason +
							"\nPrevious submission could not be materialized: " +
							submissionError,
					);
				continue;
			}
			const { sha, patch } = workTree(workspace, base);
			git(repo, "branch", "trial-round-" + round, sha);
			progress("Testing the API and browser at " + sha.slice(0, 8));
			const syntax = await bounded(
				process.execPath,
				["--check", "--input-type=module"],
				{
					cwd: root,
					input: snapshot(repo, sha, backend),
					timeout: 5000,
					signal,
				},
			);
			const checks: RunCheck =
				syntax.exit === 0
					? await checkCandidate(repo, sha, formProfile, form, signal)
					: {
							backend: [
								{
									step: 0,
									passed: false,
									detail: "Syntax check failed: " + syntax.stderr.slice(0, 380),
								},
							],
							browser: [],
						};
			attempts.push({ sha, checks, round });
			const checkBytes = JSON.stringify({ sha, suiteHash, checks });
			writeFileSync(join(root, "checks-" + round + ".json"), checkBytes);
			approved(db, state, id, digest);
			signal.throwIfAborted();
			const delta = best && compareFormChecks(best.checks, checks);
			const promoted = !best || !!delta?.improved;
			if (promoted) {
				git(repo, "switch", "--quiet", "--detach", sha);
				best = { sha, round, checks };
			}
			if (!best) throw Error("Missing tested candidate");
			writeFileSync(
				join(root, "selection-" + round + ".json"),
				JSON.stringify({
					round,
					parentSha,
					sha,
					retainedSha: best.sha,
					promoted,
					lost: delta?.lost ?? [],
					gained: delta?.gained ?? [],
				}),
			);
			if (green(checks, form.steps.length)) {
				approved(db, state, id, digest);
				signal.throwIfAborted();
				if (
					formSuiteHash(form) !== suiteHash ||
					workTree(repo, base).patch !== patch
				)
					throw Error("Verification scope changed");
				const report: Report = {
					run: root.slice(parent.length + 1),
					sha,
					base,
					digest,
					suiteHash,
					patchHash: sha256(patch),
					baselineHash: sha256(baseline),
					attempts,
					turns,
				};
				proveFiles(root, repo, report, form);
				writeFileSync(join(root, "tested.patch"), patch);
				const bytes = JSON.stringify(report);
				db.exec(
					"CREATE TABLE IF NOT EXISTS form_review(id TEXT,digest TEXT,report TEXT NOT NULL,hash TEXT NOT NULL,PRIMARY KEY(id,digest))",
				);
				db.prepare("INSERT INTO form_review VALUES(?,?,?,?)").run(
					id,
					digest,
					bytes,
					sha256(bytes),
				);
				return;
			}
			if (!retained || compareFormChecks(retained.checks, checks).improved) {
				const report: RetainedReport = {
					run: root.slice(parent.length + 1),
					round,
					sha,
					base,
					digest,
					suiteHash,
					checksHash: sha256(checkBytes),
					patchHash: sha256(patch),
				};
				const bytes = JSON.stringify(report);
				db.exec(
					"CREATE TABLE IF NOT EXISTS form_retained(id TEXT,digest TEXT,report TEXT NOT NULL,hash TEXT NOT NULL,PRIMARY KEY(id,digest))",
				);
				db.prepare("INSERT OR REPLACE INTO form_retained VALUES(?,?,?,?)").run(
					id,
					digest,
					bytes,
					sha256(bytes),
				);
				retained = { ...report, checks, patch };
			}
			useBodyRepair = !promoted;
			const rejected = promoted
				? ""
				: "\nLast repair discarded. Lost checks: " +
					(delta?.lost.join(", ") || "none; no additional checks passed") +
					". Last observation from the discarded candidate: " +
					([...checks.backend, ...checks.browser].find((c) => !c.passed)
						?.detail ?? "No additional examples passed.");
			fix = repairTargets(best.checks, form, rejected);
		}
		throw Error(
			"Build failed verification after 3 attempts. " +
				(retained
					? "Kept tested candidate " + retained.sha + "."
					: "No candidate could be tested."),
		);
	} finally {
		lease?.close();
		db.close();
	}
}
