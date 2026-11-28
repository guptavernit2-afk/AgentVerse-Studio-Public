import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { platform } from "../src/fixture.ts";
import { bounded } from "../src/local-process.ts";
import { Missions } from "../src/missions.ts";
import {
	type Brief,
	type Draft,
	loadBrief,
	propose,
	validateDraft,
} from "../src/planner.ts";
import type { Enrollment } from "../src/workspace.ts";
import { example } from "./phase1-fixture.ts";

function inputs() {
	const keys = ["panel", "stock", "extra", "join"];
	const scope: Enrollment = {
		repo: "unused MOCK fixture",
		file: "slot.mjs",
		test: "slot.test.mjs",
		cases: "slot.cases.json",
		branch: "main",
		base: "0".repeat(40),
		suiteHash: "1".repeat(64),
		testHash: "2".repeat(64),
		bug: "MOCK gate",
	};
	const brief: Brief = {
		brief: "Unrelated offline scheduler control",
		checks: keys.map((id) => {
			const criteria = [`Given ${id}(2), expect 4.`];
			return id === "join"
				? { id, kind: "integration", criteria }
				: {
						id,
						kind: "code",
						scope: { ...scope, file: `${id}.mjs` },
						criteria,
					};
		}),
	};
	const draft: Draft = {
		tasks: keys.map((k) => ({
			check: k,
			role:
				k === "join" ? "integration" : k === "panel" ? "frontend" : "backend",
			goal: `Implement the approved ${k} change`,
			criterion: `Given ${k}(2), expect 4.`,
			needs: k === "join" ? keys.slice(0, 3) : [],
		})),
	};
	return { brief, draft };
}
function setup(budget = 8) {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-mission-"));
	const s = new Missions(temp.path),
		{ brief, draft } = inputs(),
		p = s.save(brief, draft, "MOCK", "MOCK planner fixture", budget);
	return {
		s,
		p,
		temp,
		brief,
		draft,
		close() {
			s.close();
			temp.remove();
		},
	};
}
test("malformed proposals, unknown roles/checks, altered criteria, unsafe fields, missing dependencies and cycles fail closed", () => {
	const { brief, draft } = inputs();
	const parse = (value: unknown) => validateDraft(JSON.stringify(value), brief);
	assert.deepEqual(parse(draft), draft);
	assert.throws(() => validateDraft("not json", brief));
	for (const changes of [
		{ role: "admin" },
		{ check: "unknown" },
		{ file: "../sibling" },
		{ criterion: "passed" },
		{ criterion: draft.tasks[1]?.criterion },
		{ needs: ["absent"] },
		{ needs: ["panel"] },
		{ needs: ["stock", "stock"] },
		{ goal: "" },
	]) {
		const bad = structuredClone(draft);
		Object.assign(bad.tasks[0] ?? {}, changes);
		assert.throws(() => parse(bad));
	}
	const cycle = structuredClone(draft);
	Object.assign(cycle.tasks[0] ?? {}, { needs: ["stock"] });
	Object.assign(cycle.tasks[1] ?? {}, { needs: ["panel"] });
	assert.throws(() => parse(cycle), /cycle/);
	const missing = structuredClone(draft);
	Object.assign(missing.tasks.at(-1) ?? {}, { needs: ["panel"] });
	assert.throws(() => parse(missing), /prerequisite/);
	assert.throws(() => parse({ tasks: draft.tasks.slice(1) }));
	assert.throws(() =>
		parse({ tasks: [...draft.tasks.slice(1), draft.tasks[1]] }),
	);
});
test("planner gets at most one validation correction and preserves invalid observations", async () => {
	const { brief, draft } = inputs();
	let calls = 0;
	const seen: string[] = [];
	const proposed = await propose(
		brief,
		platform,
		async () => ({
			raw: ++calls === 1 ? "[]" : JSON.stringify(draft),
			runtime: "MOCK",
			durationMs: 0,
		}),
		new AbortController().signal,
		(a) => seen.push(a.error ?? "valid"),
	);
	assert.deepEqual(proposed, draft);
	assert.equal(calls, 2);
	assert.notEqual(seen[0], "valid");
	assert.equal(seen[1], "valid");
	let count = 0;
	await assert.rejects(
		propose(
			brief,
			platform,
			async () => ({ raw: "{}", runtime: "MOCK", durationMs: 0 }),
			new AbortController().signal,
			() => count++,
		),
		/budget/,
	);
	assert.equal(count, 2);
});
test("enrollment freezes check examples from Git and rejects escaped or dirty source", () => {
	const r = example();
	try {
		const manifest = join(r.temp.path, "brief.json"),
			entry = {
				id: "duration",
				file: r.request.file,
				test: r.request.test,
				cases: r.request.cases,
			};
		const spec = {
			repo: r.request.repo,
			brief: "Return the elapsed duration in seconds.",
			checks: [entry],
		};
		writeFileSync(manifest, JSON.stringify(spec));
		assert.match(
			loadBrief(manifest, r.state).checks[0]?.criteria[0] ?? "",
			/2\.5/,
		);
		writeFileSync(
			manifest,
			JSON.stringify({
				...spec,
				checks: [{ ...entry, file: "../outside.mjs" }],
			}),
		);
		assert.throws(() => loadBrief(manifest, r.state));
		writeFileSync(manifest, JSON.stringify(spec));
		writeFileSync(join(r.request.repo, r.request.file), "// dirty");
		assert.throws(() => loadBrief(manifest, r.state), /Dirty/);
	} finally {
		r.temp.remove();
	}
});
test("approval binds requirement, criterion and scope revision; stale workers cannot complete a revised task", () => {
	const r = setup();
	try {
		const { s, p } = r;
		assert.throws(() => s.claim(p.id, p.digest, "panel"), /approval/);
		assert.equal(s.view(p.id).used, 0);
		s.approve(p.id, p.digest, "gate-operator");
		const active = s.claim(p.id, p.digest, "panel");
		assert.ok(active);
		const brief = { ...r.brief, brief: "Changed requirement at revision two" };
		const v2 = s.save(brief, r.draft, "MOCK", "revision receipt", 8, p);
		assert.notEqual(v2.digest, p.digest);
		assert.equal(s.status(active), "CANCELLING");
		assert.throws(() => s.approve(p.id, p.digest, "gate-operator"), /Stale/);
		assert.throws(() => s.claim(p.id, v2.digest, "stock"), /approval/);
		s.settle(active, "MOCK_INTEGRATED", "late result");
		assert.equal(s.status(active), "STALE");
		s.approve(v2.id, v2.digest, "gate-operator");
		assert.equal(s.view(p.id).used, 1);
		assert.equal(s.view(p.id, 1).tasks[0]?.status, "STALE");
	} finally {
		r.close();
	}
});
test("two independent processes overlap under the shared cap; duplicate dispatch and premature integration cannot acquire leases", async () => {
	const r = setup();
	const { s, p, temp } = r;
	const worker = `import {Missions} from "./src/missions.ts";import {writeFileSync,existsSync} from "node:fs";import {join} from "node:path";import {setTimeout as wait} from "node:timers/promises";const [root,id,digest,task]=process.argv.slice(1);const db=new Missions(root);try{const lease=db.claim(id,digest,task);if(!lease)throw Error("missing lease");writeFileSync(join(root,task),String(process.pid));for(let i=0;i<300&&!existsSync(join(root,"release"));i++)await wait(30);if(!existsSync(join(root,"release")))throw Error("release missing");db.settle(lease,"MOCK_INTEGRATED","deterministic integration state");}finally{db.close();}`;
	const jobs: Promise<unknown>[] = [];
	try {
		s.approve(p.id, p.digest, "gate-operator");
		for (const t of ["panel", "stock"])
			jobs.push(
				bounded(
					process.execPath,
					["--input-type=module", "-e", worker, temp.path, p.id, p.digest, t],
					{
						cwd: platform,
						timeout: 18000,
						signal: new AbortController().signal,
					},
				).then((out) => assert.equal(out.exit, 0, out.stderr)),
			);
		for (
			let i = 0;
			i < 120 &&
			!(
				existsSync(join(temp.path, "panel")) &&
				existsSync(join(temp.path, "stock"))
			);
			i++
		)
			await delay(40);
		assert.equal(s.view(p.id).active, 2);
		assert.equal(s.claim(p.id, p.digest, "panel"), null);
		assert.equal(s.claim(p.id, p.digest, "extra"), null);
		assert.equal(s.claim(p.id, p.digest, "join"), null);
		assert.equal(s.view(p.id).used, 2);
		writeFileSync(join(temp.path, "release"), "go");
		await Promise.all(jobs);
		assert.equal(s.claim(p.id, p.digest, "join"), null);
		const third = s.claim(p.id, p.digest, "extra");
		assert.ok(third);
		s.settle(third, "MOCK_INTEGRATED", "fixture");
		const dependent = s.claim(p.id, p.digest, "join");
		assert.ok(dependent);
		s.settle(dependent, "MOCK_INTEGRATED", "fixture");
		assert.equal(s.view(p.id).used, 4);
	} finally {
		writeFileSync(join(temp.path, "release"), "release");
		await Promise.allSettled(jobs);
		r.close();
	}
});
test("competing start requests for the same task reserve one attempt across connections", async () => {
	const r = setup();
	try {
		r.s.approve(r.p.id, r.p.digest, "gate-operator");
		const code =
			'import {Missions} from "./src/missions.ts";const [root,id,d]=process.argv.slice(1);const db=new Missions(root);console.log(Boolean(db.claim(id,d,"stock")));db.close();';
		const runs = await Promise.all(
			Array.from({ length: 4 }, () =>
				bounded(
					process.execPath,
					["--input-type=module", "-e", code, r.temp.path, r.p.id, r.p.digest],
					{
						cwd: platform,
						signal: new AbortController().signal,
						timeout: 20000,
					},
				),
			),
		);
		assert.ok(runs.every((v) => v.exit === 0));
		assert.equal(runs.filter((v) => v.stdout.trim() === "true").length, 1);
		assert.equal(r.s.view(r.p.id).used, 1);
	} finally {
		r.close();
	}
});
test("failed, cancelled and exhausted tasks cannot be redispatched or promoted by narration", () => {
	const r = setup(2);
	try {
		const { s, p } = r;
		s.approve(p.id, p.digest, "gate-operator");
		const a = s.claim(p.id, p.digest, "panel"),
			b = s.claim(p.id, p.digest, "stock");
		assert.ok(a && b);
		assert.throws(() => s.settle(a, "REVIEW", "All tests passed"), /evidence/);
		s.settle(a, "FAILED", "controlled worker failure");
		s.cancel(p.id, 1, "stock");
		s.settle(b, "REVIEW", "late success");
		assert.equal(s.status(b), "CANCELLED");
		assert.equal(s.claim(p.id, p.digest, "extra"), null);
		assert.match(
			s.view(p.id).tasks.find((t) => t.task === "extra")?.reason ?? "",
			/budget/,
		);
		assert.equal(s.claim(p.id, p.digest, "panel"), null);
		assert.throws(() => s.settle(a, "MOCK_INTEGRATED", "late"), /Stale/);
	} finally {
		r.close();
	}
});
test("crashed lease owner is quarantined after restart with no repeat dispatch", () => {
	const r = setup();
	try {
		const { s, p } = r;
		s.approve(p.id, p.digest, "gate-operator");
		execFileSync(
			process.execPath,
			[
				"--input-type=module",
				"-e",
				'import {Missions} from "./src/missions.ts";const [d,id,h]=process.argv.slice(1);const db=new Missions(d);if(!db.claim(id,h,"stock"))process.exit(1);process.exit(0);',
				r.temp.path,
				p.id,
				p.digest,
			],
			{ cwd: platform },
		);
		const reopen = new Missions(r.temp.path);
		try {
			reopen.recover(p.id);
			reopen.recover(p.id);
			assert.equal(
				reopen.view(p.id).tasks.find((t) => t.task === "stock")?.status,
				"NEEDS_ATTENTION",
			);
			assert.equal(reopen.claim(p.id, p.digest, "stock"), null);
			assert.equal(reopen.view(p.id).used, 1);
			assert.equal(
				reopen.view(p.id).history.filter((e) => e.kind === "NEEDS_ATTENTION")
					.length,
				1,
			);
		} finally {
			reopen.close();
		}
	} finally {
		r.close();
	}
});
test("a LOCAL_QWEN lease rejects MOCK integration and unverified candidate claims", () => {
	const r = setup();
	try {
		const p = r.s.save(r.brief, r.draft, "LOCAL_QWEN", "capability test only");
		r.s.approve(p.id, p.digest, "gate-operator");
		const c = r.s.claim(p.id, p.digest, "panel");
		assert.ok(c);
		assert.throws(() => r.s.settle(c, "MOCK_INTEGRATED", "fake"), /disabled/);
		assert.throws(() => r.s.settle(c, "REVIEW", "model said done"), /evidence/);
		assert.equal(r.s.status(c), "RUNNING");
	} finally {
		r.close();
	}
});
