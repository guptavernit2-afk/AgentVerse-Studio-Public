import test from "node:test";
import assert from "node:assert/strict";
import {
	mkdtempDisposableSync,
	mkdirSync,
	writeFileSync,
	existsSync,
	readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ideaBaseline } from "../src/idea-baseline.ts";
import { DatabaseSync } from "node:sqlite";
import { git, sha256 } from "../src/fixture.ts";
import { freshStamp, openIdea, reviseIdea } from "../src/idea-store.ts";
import { ideaRules, parseIdeaPlan } from "../src/idea-plan.ts";
import { Projects, projectInputs } from "../src/projects.ts";
import {
	inspectProjectRepository,
	inspectRepository,
} from "../src/workspace.ts";

test("An unborn project and a committed empty tree enter planning without creating a commit or index", async () => {
	const tmp = mkdtempDisposableSync(join(tmpdir(), "studio-idea-"));
	try {
		const repo = join(tmp.path, "empty"),
			state = join(tmp.path, "state");
		mkdirSync(repo);
		git(repo, "init", "-qb", "main");
		const projects = new Projects(state),
			found = projects.inspect(repo);
		assert.equal(found.kind, "idea");
		assert.equal(found.base, null);
		assert.deepEqual(found.modules, []);
		assert.equal(existsSync(join(repo, ".git/index")), false);
		assert.throws(() => inspectRepository(repo, state), /committed baseline/);
		assert.throws(
			() =>
				projectInputs(state, {
					repo,
					base: null,
					files: [],
					task: "test an idea",
				}),
			/idea planner/,
		);
		git(repo, "commit", "--allow-empty", "-qm", "Initial checkpoint");
		const committed = projects.inspect(repo);
		assert.notEqual(committed.stamp, found.stamp);
		assert.equal(committed.base, git(repo, "rev-parse", "HEAD").trim());
		await assert.rejects(
			projects.idea(
				{ repo, stamp: found.stamp, task: "Build an idea" },
				new AbortController().signal,
			),
			/changed/,
		);
		assert.deepEqual(readdirSync(state), []);
	} finally {
		tmp.remove();
	}
});
test("Fresh intake refuses dirty or ignored local content and leaves nested state paths uncreated", () => {
	const tmp = mkdtempDisposableSync(join(tmpdir(), "studio-idea-"));
	try {
		const repo = join(tmp.path, "repo");
		mkdirSync(repo);
		git(repo, "init", "-qb", "main");
		const nested = join(repo, "private");
		assert.throws(() => new Projects(nested).inspect(repo), /outside/);
		assert.equal(existsSync(nested), false);
		const p = new Projects(join(tmp.path, "state"));
		writeFileSync(join(repo, "draft.txt"), "notes");
		assert.throws(() => p.inspect(repo), /Dirty/);
		writeFileSync(join(repo, ".gitignore"), "draft.txt\n");
		git(repo, "add", ".gitignore");
		git(repo, "commit", "-qm", "Initial ignore");
		assert.throws(() => p.inspect(repo), /other working files/);
	} finally {
		tmp.remove();
	}
});
test("Proposed scope rejects unsafe paths, colliding files, fabricated evidence and invalid dependencies", () => {
	const plan = {
		title: "Example",
		screens: ["Entry form"],
		data: ["Items"],
		examples: [
			{ when: "Add an item", expect: "Item appears" },
			{ when: "Enter a blank item", expect: "Show an error" },
		],
		tasks: [
			{ role: "backend", file: "items.mjs", goal: "Store items", after: [] },
			{
				role: "frontend",
				file: "items.html",
				goal: "Show the form",
				after: [1],
			},
		],
	};
	const parse = (p) => parseIdeaPlan(JSON.stringify(p));
	assert.deepEqual(parse(plan), plan);
	const rules = ideaRules("Save entries. Show their count.");
	const keyed = {
		...plan,
		examples: {
			R1: { when: "An entry is saved", expect: "Display the entry" },
			R2: { when: "An entry is saved", expect: "Increment the count" },
		},
	};
	const parsed = parseIdeaPlan(JSON.stringify(keyed), rules);
	assert.deepEqual(
		parsed.examples.map((e) => e.rule),
		rules,
	);
	assert.throws(() =>
		parseIdeaPlan(
			JSON.stringify({ ...keyed, examples: { R1: keyed.examples.R1 } }),
			rules,
		),
	);
	assert.throws(() =>
		parseIdeaPlan(
			JSON.stringify({
				...keyed,
				examples: { R1: keyed.examples.R1, R2: keyed.examples.R1 },
			}),
			rules,
		),
	);
	for (const file of [
		"../entry.mjs",
		".git/hook.mjs",
		"tests/entry.mjs",
		"items.mjs",
		"config.exe",
		"entry.test.js",
	]) {
		const p = structuredClone(plan);
		p.tasks[1].file = file;
		assert.throws(() => parse(p));
	}
	for (const after of [[2], [0], [3], [1, 1]]) {
		const p = structuredClone(plan);
		p.tasks[1].after = after;
		assert.throws(() => parse(p));
	}
	assert.throws(() => parse({ ...plan, passed: true }));
	assert.throws(() => parse({ ...plan, examples: [] }));
});
test("Editing a pending plan archives its exact bytes and fences stale review decisions", async () => {
	const tmp = mkdtempDisposableSync(join(tmpdir(), "studio-plan-edit-"));
	try {
		const repo = join(tmp.path, "empty"),
			state = join(tmp.path, "state");
		mkdirSync(repo);
		mkdirSync(state);
		git(repo, "init", "-qb", "main");
		const id = "3895ef62-f362-4cf6-b418-eaabe3eb2ad8";
		const stamp = freshStamp(inspectProjectRepository(repo, state));
		const original = JSON.stringify({
			id,
			repo,
			stamp,
			idea: "Keep a list of books",
			attempts: [],
			plan: {
				title: "Library",
				screens: ["Catalogue"],
				data: ["Sample (title)"],
				examples: [],
				tasks: [
					{
						role: "frontend",
						file: "client/catalogue.html",
						goal: "List available books and",
						after: [],
					},
				],
			},
		});
		const digest = sha256(original),
			file = "client/catalogue.html";
		const db = new DatabaseSync(join(state, "ideas.sqlite"));
		try {
			db.exec(
				"CREATE TABLE idea_plan(id TEXT PRIMARY KEY,digest TEXT,body TEXT,created TEXT,decision TEXT,decided TEXT)",
			);
			db.prepare("INSERT INTO idea_plan VALUES(?,?,?,?,'pending',NULL)").run(
				id,
				digest,
				original,
				new Date().toISOString(),
			);
			const stale = openIdea(state, id);
			try {
				const revise = (data, target, goal) =>
					reviseIdea(state, id, digest, data, target, goal);
				assert.throws(
					() => revise(["2024-01-01 (title)"], file, "Show books."),
					/record type/i,
				);
				assert.throws(
					() => revise(["Book (title)"], "server/new.js", "Show books."),
					/existing task/,
				);
				const current = revise(
					["Book (title)"],
					file,
					"List available books and display their titles.",
				);
				assert.notEqual(current, digest);
				assert.equal(
					db
						.prepare("SELECT body FROM idea_revision WHERE digest=?")
						.get(digest).body,
					original,
				);
				assert.throws(() => stale.command("approve", digest, null), /revised/);
				assert.throws(
					() => stale.command("reject-plan", digest, null),
					/revised/,
				);
				assert.throws(
					() => revise(["Book (author)"], file, "Show authors."),
					/current pending/,
				);
				await assert.rejects(
					ideaBaseline(state, id, current, new AbortController().signal),
					/Approve this exact revision/,
				);
				assert.deepEqual(readdirSync(state), ["ideas.sqlite"]);
				const revised = openIdea(state, id);
				try {
					assert.equal(revised.snapshot().revision, 2);
					assert.equal(revised.snapshot().idea.decision, "pending");
					assert.deepEqual(revised.snapshot().idea.plan.data, ["Book (title)"]);
					revised.command("approve", current, null);
					assert.throws(
						() =>
							reviseIdea(
								state,
								id,
								current,
								["Book (author)"],
								file,
								"Show authors.",
							),
						/current pending/,
					);
					assert.equal(revised.snapshot().idea.decision, "approved");
				} finally {
					await revised.close();
				}
				assert.deepEqual(readdirSync(repo), [".git"]);
			} finally {
				await stale.close();
			}
		} finally {
			db.close();
		}
	} finally {
		tmp.remove();
	}
});
