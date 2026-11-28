import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { git, sha256 } from "../src/fixture.ts";
import { openIdea } from "../src/idea-store.ts";
import { parseForm } from "../src/form-plan.ts";
import { exampleConstraints } from "../src/form-constraints.ts";
import { compareFormChecks } from "../src/form-retention.ts";
import {
	addInputValidation,
	repairSchema,
	validationRepairAction,
} from "../src/form-repair.ts";
import { freshStamp, inspectProjectRepository } from "../src/workspace.ts";
const form = {
	title: "Reverser",
	fields: ["Input"],
	actions: ["Reverse"],
	persistent: false,
	storage: "No saved records",
	steps: [
		{ action: "Reverse", values: ["abc"], expected: "cba" },
		{ action: "Reverse", values: ["xyz"], expected: "zyx" },
	],
};
test("MOCK an invalid-input repair preserves the retained calculation and other buttons", () => {
	const steps = [
		["5", "15"],
		["3", "9"],
		["2.5", "Invalid"],
		["0", "Invalid"],
	].map(([input, expected]) => ({
		action: "Triple",
		values: [input],
		expected,
	}));
	const plan = {
		...form,
		actions: ["Triple", "Reverse"],
		steps: [...steps, ...form.steps],
	};
	const checks = plan.steps.map((step, i) => ({
		step: i + 1,
		passed: i !== 2,
		detail: step.expected,
	}));
	assert.equal(validationRepairAction(plan, checks), "Triple");
	assert.equal(validationRepairAction(plan, checks.slice(1)), undefined);
	assert.equal(
		validationRepairAction(
			plan,
			checks.map((c) => ({ ...c, passed: c.passed && c.step !== 1 })),
		),
		undefined,
	);
	assert.equal(
		validationRepairAction(
			plan,
			checks.map((c) => ({ ...c, passed: c.passed && c.step !== 5 })),
		),
		undefined,
	);
	assert.equal(
		validationRepairAction({ ...plan, persistent: true }, checks),
		undefined,
	);
	const schema = JSON.parse(repairSchema(plan, "Triple"));
	assert.deepEqual(schema.required, ["fields", "invalid"]);
	const head = "export function operate(action, values, store) {";
	const body =
		'\n  if (action === "Triple") return String(3 * parseInt(values[0], 10));\n  return values[0].split("").reverse().join("");\n}\n';
	const raw = JSON.stringify({
		fields: { Input: "positive whole number" },
		invalid: "Invalid",
	});
	const src = addInputValidation(plan, "Triple", raw, head + body);
	assert.ok(src.startsWith(head + '\n  if (action === "Triple") {'));
	assert.match(src, /!Number\.isSafeInteger\(a\)/);
	assert.ok(src.endsWith(body));
	assert.throws(() =>
		addInputValidation(plan, "Triple", raw, "invalid module"),
	);
});
test("MOCK repairs retain the passing cases in each lane and reject ties, lost cases and failed startup", () => {
	const obs = (steps) =>
		steps.map((step) => ({ step, passed: true, detail: "ok" }));
	const check = (api, ui) => ({ backend: obs(api), browser: obs(ui) });
	const kept = check([1, 3], [1]);
	assert.equal(compareFormChecks(kept, check([1, 3], [1, 2])).improved, true);
	assert.equal(compareFormChecks(kept, kept).improved, false);
	const swapped = compareFormChecks(kept, check([1, 2, 4], [1, 2]));
	assert.equal(swapped.improved, false);
	assert.deepEqual(swapped.lost, ["backend step 3"]);
	assert.equal(compareFormChecks(kept, check([1, 2, 3], [])).improved, false);
	const bad = (detail) => ({
		backend: [{ step: 0, passed: false, detail }],
		browser: [],
	});
	const dead = bad("App failed its startup health check"),
		invalid = bad("Syntax check failed: invalid JS");
	assert.equal(compareFormChecks(kept, invalid).improved, false);
	assert.equal(compareFormChecks(dead, invalid).improved, false);
	assert.equal(compareFormChecks(invalid, dead).improved, true);
	const running = {
		backend: [{ step: 1, passed: false, detail: "wrong" }],
		browser: [],
	};
	assert.equal(compareFormChecks(dead, running).improved, true);
	assert.equal(compareFormChecks(running, dead).improved, false);
});
test("MOCK repair constraints distinguish validation and saved values from arithmetic", () => {
	const valid = {
		...form,
		steps: [
			{ action: "Reverse", values: ["5"], expected: "10" },
			{ action: "Reverse", values: ["1"], expected: "2" },
			{ action: "Reverse", values: ["1.5"], expected: "Whole numbers only" },
		],
	};
	assert.equal(
		exampleConstraints(valid).get("Reverse").fields.Input,
		"positive whole number",
	);
	assert.equal(exampleConstraints(form).size, 0);
	const catalog = {
		...form,
		persistent: true,
		fields: ["Code", "Name"],
		actions: ["Tag", "Identify"],
		steps: [
			{ action: "Tag", values: ["ZX", "Blue"], expected: "Updated" },
			{ action: "Identify", values: ["zx", ""], expected: "Blue" },
			{ action: "Identify", values: ["other", ""], expected: "Unknown" },
		],
	};
	const contract = exampleConstraints(catalog);
	assert.equal(contract.get("Identify").operation, "read key/value");
	assert.deepEqual(contract.get("Tag").fields, {
		Code: "required lowercase key",
		Name: "required text",
	});
	assert.equal(contract.get("Identify").invalid, "Unknown");
});
test("MOCK form contract rejects unnamed actions and malformed check vectors", () => {
	assert.deepEqual(parseForm(JSON.stringify(form)), form);
	for (const changes of [
		{ actions: ["Reverse", "Save"] },
		{ actions: ["Reverse", "reverse"] },
		{ fields: ["Input", "Extra"] },
		{ steps: [form.steps[0], form.steps[0]] },
		{
			steps: [
				...form.steps,
				{ action: "Erase", values: ["abc"], expected: "ok" },
			],
		},
	])
		assert.throws(() => parseForm(JSON.stringify({ ...form, ...changes })));
});
test("MOCK Build and preview require an intact, approved current revision and independently tested artifact", async () => {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-form-guard-"));
	try {
		const repo = join(temp.path, "original"),
			state = join(temp.path, "state"),
			id = "fixture";
		mkdirSync(repo);
		mkdirSync(state);
		git(repo, "init", "-qb", "main");
		git(repo, "commit", "--allow-empty", "-qm", "Baseline");
		const body = JSON.stringify({
			id,
			repo,
			stamp: freshStamp(inspectProjectRepository(repo, state)),
			idea: "Reverse the text",
			plan: {
				title: form.title,
				form,
				screens: [],
				tasks: [],
				data: [],
				examples: [],
			},
			attempts: [],
		});
		const digest = sha256(body),
			db = new DatabaseSync(join(state, "ideas.sqlite"));
		db.exec(
			"CREATE TABLE idea_plan(id TEXT PRIMARY KEY,digest TEXT,body TEXT,created TEXT,decision TEXT,decided TEXT)",
		);
		db.prepare("INSERT INTO idea_plan VALUES(?,?,?,?,'pending',NULL)").run(
			id,
			digest,
			body,
			new Date().toISOString(),
		);
		const source = openIdea(state, id),
			ref = { epoch: "test", digest };
		try {
			await assert.rejects(
				source.control("build", ref),
				/Approve this exact plan/,
			);
			await assert.rejects(
				source.control("form-preview", ref),
				/Approve this exact plan/,
			);
			source.command("approve", digest, null);
			await assert.rejects(
				source.control("build", { ...ref, digest: "0".repeat(64) }),
				/Invalid/,
			);
			await assert.rejects(source.control("form-preview", ref), /tested build/);
			await assert.rejects(source.control("form-export", ref), /Invalid/);
			await assert.rejects(
				source.control("form-export", { ...ref, sha: "1".repeat(40) }),
				/current passing build/,
			);
			assert.equal(source.snapshot().idea.build, null);
			writeFileSync(join(repo, "changed.txt"), "new content");
			await assert.rejects(source.control("build", ref), /Dirty original/);
			assert.equal(existsSync(join(state, "form-" + digest)), false);
			db.prepare("UPDATE idea_plan SET decision='rejected' WHERE id=?").run(id);
			await assert.rejects(
				source.control("build", ref),
				/Approve this exact plan/,
			);
		} finally {
			await source.close();
			db.close();
		}
	} finally {
		temp.remove();
	}
});
