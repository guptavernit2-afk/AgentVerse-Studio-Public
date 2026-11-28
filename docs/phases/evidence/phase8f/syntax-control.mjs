import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempDisposableSync,
	readdirSync,
	readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { git, sha256 } from "../../../../src/fixture.ts";
import {
	freshStamp,
	inspectProjectRepository,
} from "../../../../src/workspace.ts";

test("MOCK invalid worker repair is rejected by Node before functional checks", async (t) => {
	const local = "../../../../src/local-process.ts";
	const oracle = "../../../../src/form-check.ts";
	const commands = [];
	let weakerRetry = false;
	const functionBody = JSON.stringify({ lines: ["return values[0];"] });
	const invalid = JSON.stringify({
		Uppercase: {
			fields: { Input: "raw" },
			invalid: "Empty",
			operation: "compute",
			key: "Input",
			value: "Input",
			message: "Empty",
			expression: "a +",
		},
	});
	t.mock.module(local, {
		exports: {
			...(await import(local)),
			localCompletion: async (system) => {
				let raw = weakerRetry
					? JSON.stringify({ lines: ['return "wrong";'] })
					: functionBody;
				if (system.startsWith("Review this failed"))
					raw = "Preserve the working example.";
				if (system.startsWith("Repair each button")) raw = invalid;
				if (system.includes("frontend engineer")) raw = "<main>MOCK</main>";
				return { raw, runtime: "MOCK", durationMs: 0 };
			},
		},
	});
	t.mock.module(oracle, {
		exports: {
			...(await import(oracle)),
			browserChecks: async (url) => ({
				status: (await fetch(url)).status,
				cases: [],
			}),
			checkCandidate: async (_repo, sha) => {
				commands.push(sha);
				const cases = [
					{
						step: 1,
						passed: !weakerRetry,
						detail: weakerRetry ? "Expected A, got wrong" : "A",
					},
					{
						step: 2,
						passed: false,
						detail: weakerRetry ? "Expected B, got wrong" : "Expected B, got b",
					},
				];
				return { backend: cases, browser: cases };
			},
		},
	});
	const { buildForm, readFormReview, readRetainedForm } = await import(
		"../../../../src/form-build.ts"
	);
	const tmp = mkdtempDisposableSync(join(tmpdir(), "retention-control-"));
	try {
		const state = join(tmp.path, "state"),
			repo = join(tmp.path, "original"),
			id = "mock";
		mkdirSync(repo);
		mkdirSync(state);
		git(repo, "init", "-qb", "main");
		git(repo, "commit", "--allow-empty", "-qm", "Empty target");
		const form = {
			title: "MOCK",
			fields: ["Input"],
			actions: ["Uppercase"],
			persistent: false,
			storage: "None",
			steps: [
				["A", "A"],
				["b", "B"],
			].map(([value, expected]) => ({
				action: "Uppercase",
				values: [value],
				expected,
			})),
		};
		const body = JSON.stringify({
			repo,
			stamp: freshStamp(inspectProjectRepository(repo, state)),
			idea: "Uppercase",
			plan: { form },
		});
		const digest = sha256(body),
			db = new DatabaseSync(join(state, "ideas.sqlite"));
		try {
			db.exec(
				"CREATE TABLE idea_plan(id TEXT PRIMARY KEY,digest TEXT,body TEXT,decision TEXT)",
			);
			db.prepare("INSERT INTO idea_plan VALUES(?,?,?,'approved')").run(
				id,
				digest,
				body,
			);
		} finally {
			db.close();
		}
		await assert.rejects(
			buildForm(state, id, digest, AbortSignal.timeout(120000), () => {}),
			/failed verification after 3 attempts/,
		);
		const parent = join(state, "form-" + digest);
		const run = join(
			parent,
			readdirSync(parent).find((name) => name.startsWith("run-")),
		);
		const record = (name) =>
			JSON.parse(readFileSync(join(run, name + ".json"), "utf8"));
		const first = record("selection-1"),
			second = record("selection-2"),
			third = record("selection-3");
		assert.match(
			record("checks-2").checks.backend[0].detail,
			/^Syntax check failed:.*[\s\S]*SyntaxError/,
		);
		assert.deepEqual(record("checks-2").checks.browser, []);
		assert.equal(second.promoted, false);
		assert.equal(third.parentSha, first.sha);
		assert.deepEqual(commands, [first.sha, third.sha]);
		assert.ok(!commands.includes(second.sha));
		assert.equal(readRetainedForm(state, id, digest).sha, first.sha);
		assert.equal(readFormReview(state, id, digest), null);
		const retained = readRetainedForm(state, id, digest);
		weakerRetry = true;
		await assert.rejects(
			buildForm(state, id, digest, AbortSignal.timeout(120000), () => {}),
			new RegExp("Kept tested candidate " + first.sha),
		);
		assert.equal(
			readdirSync(parent).filter((name) => name.startsWith("run-")).length,
			2,
		);
		assert.deepEqual(readRetainedForm(state, id, digest), retained);
	} finally {
		tmp.remove();
	}
});
