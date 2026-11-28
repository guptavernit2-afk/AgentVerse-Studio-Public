import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { git, platform } from "../src/fixture.ts";
import { integrate, reconcile } from "../src/integration.ts";
import { gateFixture, workers } from "./phase3-fixture.ts";

test("green component suites cannot promote a failing merged feature check", async () => {
	const f = gateFixture();
	try {
		const c = await workers(f, true),
			args = [f.store, f.plan.id, f.plan.digest, c.digest] as const;
		await assert.rejects(
			integrate(...args, new AbortController().signal),
			/Merged checks failed/,
		);
		const j = f.store.integration.job(c.digest);
		assert.ok(j?.proof);
		assert.equal(j.status, "QUARANTINED");
		assert.ok(j.proof.components.every((v) => v.proof.passed));
		assert.equal(j.proof.pipeline.cases.filter((x) => !x.passed).length, 1);
		const work = join(f.state, j.token, "workspace");
		assert.equal(git(work, "rev-parse", "studio-integration").trim(), f.base);
		assert.equal(git(f.repo, "rev-parse", "HEAD").trim(), f.base);
		await assert.rejects(
			integrate(...args, new AbortController().signal),
			/QUARANTINED/,
		);
		assert.equal(
			f.store.view(f.plan.id).tasks.find((t) => t.role === "integration")
				?.status,
			"BLOCKED",
		);
	} finally {
		f.close();
	}
});
test("process death after Git publication and before SQLite commit reconciles exactly once", async () => {
	const f = gateFixture();
	try {
		const c = await workers(f),
			args = [f.store, f.plan.id, f.plan.digest, c.digest] as const;
		const child =
			'import {Missions} from "./src/missions.ts";import {integrate} from "./src/integration.ts";const [state,id,plan,contract]=process.argv.slice(1);const s=new Missions(state);await integrate(s,id,plan,contract,new AbortController().signal,()=>process.exit(86));';
		const result = spawnSync(
			process.execPath,
			[
				"--input-type=module",
				"-e",
				child,
				f.state,
				f.plan.id,
				f.plan.digest,
				c.digest,
			],
			{ cwd: platform, encoding: "utf8", windowsHide: true, timeout: 120000 },
		);
		assert.equal(result.status, 86, result.stderr);
		const j = f.store.integration.job(c.digest);
		assert.equal(j?.status, "PROMOTING");
		assert.ok(j?.tip);
		const work = join(f.state, j.token, "workspace");
		assert.equal(git(work, "rev-parse", "HEAD").trim(), j.tip);
		const refs = git(
			work,
			"reflog",
			"show",
			"--format=%H",
			"studio-integration",
		);
		assert.equal(reconcile(...args)?.status, "REVIEW");
		assert.equal(reconcile(...args)?.tip, j.tip);
		assert.equal(
			(await integrate(...args, new AbortController().signal))?.tip,
			j.tip,
		);
		assert.equal(
			git(work, "reflog", "show", "--format=%H", "studio-integration"),
			refs,
		);
		assert.equal(
			f.store.view(f.plan.id).history.filter((e) => e.kind === "INTEGRATED")
				.length,
			1,
		);
		assert.equal(git(f.repo, "status", "--porcelain"), "");
	} finally {
		f.close();
	}
});
