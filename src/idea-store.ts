import { AppPreview } from "./http-app.ts";
import { draftForm } from "./form-plan.ts";
import { deliveryZip } from "./delivery-zip.ts";
import {
	buildForm,
	formProfile,
	readFormReview,
	readRetainedForm,
} from "./form-build.ts";
import { journalCandidate, verifyScope } from "./journal-candidate.ts";
import { profile } from "./journal-code.ts";
import { reviewedBuild } from "./journal-verify.ts";
import { journalRequests } from "./journal-tests.ts";
import { baselineView, ideaBaseline } from "./idea-baseline.ts";
import { randomUUID } from "node:crypto";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { git, sha256 } from "./fixture.ts";
import { draftIdea, type IdeaPlan, type IdeaDecision } from "./idea-plan.ts";
import type { Source } from "./town-source.ts";
import type { Town } from "./town-types.ts";
import { freshStamp, inspectProjectRepository } from "./workspace.ts";

export { freshStamp } from "./workspace.ts";
function currentStamp(repo: string, state: string) {
	return freshStamp(inspectProjectRepository(repo, state));
}
function connect(state: string) {
	const db = new DatabaseSync(join(state, "ideas.sqlite"));
	db.exec(
		"PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS idea_plan(id TEXT PRIMARY KEY,digest TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,decision TEXT NOT NULL DEFAULT 'pending' CHECK(decision IN ('pending','approved','rejected')),decided TEXT)",
	);
	return db;
}
type Body = {
	id: string;
	repo: string;
	stamp: string;
	idea: string;
	plan: IdeaPlan;
	attempts: Awaited<ReturnType<typeof draftIdea>>["attempts"];
	revision?: number;
	previous?: string;
	editedUtc?: string;
};
export async function planIdea(
	state: string,
	repo: string,
	stamp: unknown,
	input: unknown,
	signal: AbortSignal,
	form = false,
) {
	if (
		typeof input !== "string" ||
		input.trim().length < 10 ||
		input.length > 1200 ||
		Array.from(input).some((c) => c.charCodeAt(0) < 32 && !"\r\n\t".includes(c))
	)
		throw Error("Enter an idea between 10 and 1,200 characters");
	if (typeof stamp !== "string" || currentStamp(repo, state) !== stamp)
		throw Error("Fresh repository changed. Inspect it again.");
	const id = randomUUID(),
		idea = input.trim();
	const draft = await (form ? draftForm : draftIdea)(
		idea,
		join(state, id + "-captain"),
		signal,
	);
	signal.throwIfAborted();
	if (currentStamp(repo, state) !== stamp)
		throw Error("Repository changed while Captain was planning");
	const body = JSON.stringify({
			id,
			repo,
			stamp,
			idea,
			...draft,
		} satisfies Body),
		db = connect(state);
	try {
		db.prepare(
			"INSERT INTO idea_plan(id,digest,body,created) VALUES(?,?,?,?)",
		).run(id, sha256(body), body, new Date().toISOString());
	} finally {
		db.close();
	}
	return id;
}
export function reviseIdea(
	state: string,
	id: string,
	expected: string,
	records: unknown,
	file: unknown,
	goal: unknown,
) {
	const db = connect(state);
	try {
		db.exec("BEGIN IMMEDIATE");
		const row = db
			.prepare("SELECT body,digest,decision FROM idea_plan WHERE id=?")
			.get(id);
		if (
			!row ||
			row.decision !== "pending" ||
			row.digest !== expected ||
			typeof row.body !== "string" ||
			sha256(row.body) !== expected
		)
			throw Error("Only the current pending plan can be edited");
		const body = JSON.parse(row.body) as Body;
		if (body.plan.form)
			throw Error(
				"Revise the brief to regenerate the form plan and its checks",
			);
		if (body.stamp !== currentStamp(body.repo, state))
			throw Error("Repository changed. Inspect it again.");
		const task = body.plan.tasks.find((t) => t.file === file);
		if (
			!task ||
			typeof goal !== "string" ||
			!goal.trim() ||
			goal.length > 420 ||
			/[\r\n\t]/.test(goal)
		)
			throw Error("Select an existing task and provide a complete description");
		if (
			!Array.isArray(records) ||
			records.length < 1 ||
			records.length > 4 ||
			records.some(
				(r) =>
					typeof r !== "string" ||
					r.length > 280 ||
					!/^[A-Za-z][A-Za-z0-9_ ]* \([A-Za-z][A-Za-z0-9_]*(?:, [A-Za-z][A-Za-z0-9_]*)*\)$/.test(
						r,
					),
			) ||
			new Set(records.map((r) => r.split(" (")[0].toLowerCase())).size !==
				records.length
		)
			throw Error(
				"Use unique record type names with fields, for example Entry (date, value)",
			);
		if (
			task.goal === goal.trim() &&
			JSON.stringify(body.plan.data) === JSON.stringify(records)
		)
			throw Error("This revision has no changes");
		const editedUtc = new Date().toISOString();
		db.exec(
			"CREATE TABLE IF NOT EXISTS idea_revision(id TEXT NOT NULL,digest TEXT NOT NULL,body TEXT NOT NULL,replaced TEXT NOT NULL, PRIMARY KEY(id,digest))",
		);
		db.prepare("INSERT INTO idea_revision VALUES(?,?,?,?)").run(
			id,
			expected,
			row.body,
			editedUtc,
		);
		body.plan.data = records;
		task.goal = goal.trim();
		body.previous = expected;
		body.revision = (body.revision ?? 1) + 1;
		body.editedUtc = editedUtc;
		const serialized = JSON.stringify(body);
		const digest = sha256(serialized);
		db.prepare(
			"UPDATE idea_plan SET body=?,digest=? WHERE id=? AND digest=? AND decision='pending'",
		).run(serialized, digest, id, expected);
		db.exec("COMMIT");
		return digest;
	} finally {
		if (db.isTransaction) db.exec("ROLLBACK");
		db.close();
	}
}
export async function reviseFormIdea(
	state: string,
	id: string,
	digest: string,
	idea: unknown,
	signal: AbortSignal,
) {
	if (
		typeof idea !== "string" ||
		idea.trim().length < 10 ||
		idea.length > 1200 ||
		Array.from(idea).some((c) => c.charCodeAt(0) < 32 && !"\r\n\t".includes(c))
	)
		throw Error("Enter a revised idea between 10 and 1,200 characters");
	const db = connect(state);
	try {
		const row = db
			.prepare(
				"SELECT body FROM idea_plan WHERE id=? AND digest=? AND decision='pending'",
			)
			.get(id, digest);
		if (typeof row?.body !== "string" || sha256(row.body) !== digest)
			throw Error("Plan changed or already decided");
		const body = JSON.parse(row.body) as Body;
		if (
			!body.plan.form ||
			body.idea === idea.trim() ||
			currentStamp(body.repo, state) !== body.stamp
		)
			throw Error("Choose a changed brief for the current form plan");
		const draft = await draftForm(
			idea.trim(),
			join(state, id + "-captain-" + randomUUID()),
			signal,
		);
		signal.throwIfAborted();
		if (currentStamp(body.repo, state) !== body.stamp)
			throw Error("Original repository changed");
		const editedUtc = new Date().toISOString();
		const updated = JSON.stringify({
			...body,
			...draft,
			idea: idea.trim(),
			previous: digest,
			editedUtc,
			revision: (body.revision ?? 1) + 1,
		});
		db.exec("BEGIN IMMEDIATE");
		const change = db
			.prepare(
				"UPDATE idea_plan SET body=?,digest=? WHERE id=? AND digest=? AND decision='pending'",
			)
			.run(updated, sha256(updated), id, digest);
		if (!change.changes) throw Error("Plan changed while Captain was revising");
		db.exec(
			"CREATE TABLE IF NOT EXISTS idea_revision(id TEXT NOT NULL,digest TEXT NOT NULL,body TEXT NOT NULL,replaced TEXT NOT NULL, PRIMARY KEY(id,digest))",
		);
		db.prepare("INSERT INTO idea_revision VALUES(?,?,?,?)").run(
			id,
			digest,
			row.body,
			editedUtc,
		);
		db.exec("COMMIT");
	} finally {
		if (db.isTransaction) db.exec("ROLLBACK");
		db.close();
	}
}
export function openIdea(state: string, id: string): Source {
	const db = connect(state);
	try {
		const controller = new AbortController();
		const preview = new AppPreview();
		let pending: Promise<unknown> | null = null;
		let activity = "";
		const row = db
			.prepare("SELECT body,digest,created FROM idea_plan WHERE id=?")
			.get(id);
		if (!row || typeof row.body !== "string" || sha256(row.body) !== row.digest)
			throw Error("Missing or damaged idea plan");
		const body = JSON.parse(row.body) as Body;
		const digest = String(row.digest),
			created = String(row.created);
		let testProfile: string | null = null;
		try {
			journalRequests(body.plan);
			testProfile = "measurement-journal";
		} catch {
			/* Other app profiles remain available for planning. */
		}
		const root = join(state, "build-" + digest);
		let build: ReturnType<typeof reviewedBuild> = null;
		let formReviewLoaded = false;
		let retained: ReturnType<typeof readRetainedForm> = null;
		let buildError = "";
		let history: NonNullable<NonNullable<Town["idea"]>["history"]> = [];
		const read = () => {
			const decision = db
				.prepare("SELECT digest,decision,decided FROM idea_plan WHERE id=?")
				.get(id);
			if (decision?.digest !== digest)
				throw Error("Plan has been revised. Reopen the latest plan.");
			return decision as { decision: IdeaDecision; decided: string | null };
		};
		const tasks = body.plan.tasks.map((task, i) => ({
			id: "task-" + (i + 1),
			file: task.file,
			role: task.role,
			goal: task.goal,
			criterion: "",
			status: "PROPOSED",
			reason: "Planning only",
			needs: task.after.map((n) => "task-" + n),
			sha: null,
			run: null,
		}));
		function snapshot(): Town {
			const { decision, decided } = read();
			if (decision === "approved") {
				if (body.plan.form && !formReviewLoaded) {
					const review = readFormReview(state, id, digest);
					retained = review ? null : readRetainedForm(state, id, digest);
					history = review?.history ?? [];
					build = review && {
						sha: review.sha,
						base: review.base,
						suiteHash: review.suiteHash,
						tests: review.tests,
						passed: review.passed,
						digest: review.digest,
						patch: review.patch,
					};
					formReviewLoaded = true;
				} else if (!body.plan.form) build ??= reviewedBuild(root);
			}
			return {
				id,
				name: basename(body.repo),
				brief: body.idea,
				revision: body.revision ?? 1,
				digest,
				contract: null,
				mode: "LOCAL_QWEN",
				archive: false,
				approved: decision === "approved",
				actions: decision === "pending" ? ["approve", "reject-plan"] : [],
				busy: pending ? activity : "",
				error: buildError,
				sha: build?.sha ?? null,
				tasks,
				idea: {
					plan: body.plan,
					build,
					buildError,
					retained: decision === "approved" ? retained : null,
					history,
					previewUrl: preview.url,
					testProfile,
					decision,
					baseline: baselineView(db, id, digest),
				},
				events: [
					{
						key: id + ".1",
						kind: "PLAN_PROPOSED",
						role: "captain",
						utc: created,
						task: "",
					},
					...(body.editedUtc
						? [
								{
									key: id + ".v" + body.revision,
									kind: "PLAN_EDITED_BY_OPERATOR",
									role: "captain" as const,
									utc: body.editedUtc,
									task: "",
								},
							]
						: []),
					...(decided
						? [
								{
									key: id + ".2",
									kind:
										decision === "approved" ? "PLAN_APPROVED" : "PLAN_REJECTED",
									role: "captain" as const,
									utc: decided,
									task: "",
								},
							]
						: []),
				],
			};
		}
		return {
			snapshot,
			inspect(key) {
				return tasks.find((t) => t.id === key) ?? null;
			},
			proof() {
				return null;
			},
			command(action, expected, contract) {
				if (
					contract !== null ||
					expected !== digest ||
					!(action === "approve" || action === "reject-plan")
				)
					throw Error("Only a decision on the current idea plan is available");
				if (
					db.prepare("SELECT digest FROM idea_plan WHERE id=?").get(id)
						?.digest !== expected
				)
					throw Error("Plan has been revised. Reload the current proposal.");
				const next = action === "approve" ? "approved" : "rejected";
				const previous = read().decision;
				if (previous === next) return;
				if (previous !== "pending")
					throw Error("This idea plan already has a final decision");
				if (
					next === "approved" &&
					currentStamp(body.repo, state) !== body.stamp
				)
					throw Error("Repository changed. Request a new plan.");
				const change = db
					.prepare(
						"UPDATE idea_plan SET decision=?,decided=? WHERE id=? AND digest=? AND decision='pending'",
					)
					.run(next, new Date().toISOString(), id, digest);
				if (!change.changes && read().decision !== next)
					throw Error("Another reviewer decided this plan");
			},
			async control(op, request) {
				if (
					!(
						body.plan.form
							? ["build", "form-preview", "form-export"]
							: ["baseline", "journal-preview"]
					).includes(op) ||
					Object.keys(request).sort().join() !==
						(op === "form-export" ? "digest,epoch,sha" : "digest,epoch") ||
					request.digest !== digest ||
					pending
				)
					throw Error("Invalid or busy project request");
				try {
					activity =
						op === "journal-preview"
							? "Starting tested preview"
							: "Generating and running acceptance tests";
					if (op === "build") {
						if (read().decision !== "approved")
							throw Error("Approve this exact plan before Build");
						buildError = "";
						pending = buildForm(state, id, digest, controller.signal, (s) => {
							activity = s;
						})
							.then(() => {
								formReviewLoaded = false;
								return { finished: true };
							})
							.catch((e) => {
								formReviewLoaded = false;
								buildError = e instanceof Error ? e.message : "Build failed";
								throw e;
							});
					} else if (op === "form-export") {
						const review = readFormReview(state, id, digest);
						if (!review || request.sha !== review.sha)
							throw Error("Download requires the current passing build");
						const licenses = git(
							review.repo,
							"ls-tree",
							"--name-only",
							review.sha,
						)
							.trimEnd()
							.split("\n")
							.filter((name) => /^LICEN[CS]E(?:\.md|\.txt)?$/i.test(name));
						const manifest = {
							schema: 1,
							title: body.plan.title,
							sha: review.sha,
							base: review.base,
							planDigest: digest,
							suiteHash: review.suiteHash,
							patchSha256: sha256(review.patch),
							passed: review.passed,
							required: review.tests,
						};
						return deliveryZip(
							review.repo,
							review.sha,
							manifest,
							"Extract all files into a new folder. From that folder, run node server.mjs with Node.js 26.13.1.\n" +
								"Open http://127.0.0.1:3000 in your browser. Press Ctrl+C in the terminal to stop.\n" +
								"PORT selects a different local port. Apps with saved records write form.sqlite in this folder unless STUDIO_DATA names another existing directory.\n" +
								"AGENTVERSE-DELIVERY.json identifies the tested commit and acceptance checks.\n",
							[...formProfile.files, ...licenses],
						);
					} else if (op === "form-preview") {
						const r = readFormReview(state, id, digest);
						if (!r) throw Error("Preview requires a tested build");
						if (preview.url) return { url: preview.url };
						activity = "Starting tested preview";
						pending = preview
							.start(
								r.repo,
								r.sha,
								formProfile,
								() => !controller.signal.aborted,
								controller.signal,
							)
							.then((url) => ({ url }));
					} else if (op === "journal-preview") {
						const c = journalCandidate(state, id, digest);
						const verified = reviewedBuild(root);
						const current = verifyScope(c);
						if (
							!verified ||
							verified.digest !== digest ||
							verified.suiteHash !== c.suite.suiteHash ||
							current.sha !== verified.sha ||
							current.patch !== verified.patch
						)
							throw Error(
								"Preview requires the tested commit and intact evidence",
							);
						if (preview.url) return { url: preview.url };
						pending = preview
							.start(
								c.candidate,
								verified.sha,
								profile,
								() => !controller.signal.aborted,
								controller.signal,
							)
							.then((url) => ({ url }));
					} else pending = ideaBaseline(state, id, digest, controller.signal);
					return await pending;
				} finally {
					pending = null;
				}
			},
			async close() {
				controller.abort();
				await pending?.catch(() => {});
				await preview.stop();
				db.close();
			},
		};
	} catch (e) {
		db.close();
		throw e;
	}
}
