import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { git } from "../src/fixture.ts";
import {
	checkOriginal,
	mergeMember,
	promote,
	startMerge,
	verifyHistory,
} from "../src/merge-git.ts";
import { gateFixture } from "./phase3-fixture.ts";

function change(dir: string, file: string, body: string) {
	writeFileSync(join(dir, file), body);
	git(dir, "add", "--", file);
	git(dir, "commit", "-qm", "Controlled candidate change");
	return git(dir, "rev-parse", "HEAD").trim();
}
test("two independent candidate commits integrate in a private branch with exact parents and no target changes", () => {
	const f = gateFixture();
	try {
		const workers = ["twice", "next"].map((name, i) => {
			const path = join(f.temp.path, name);
			git(f.temp.path, "clone", "-q", "--no-hardlinks", f.repo, path);
			return {
				path,
				name,
				sha: change(
					path,
					`${name}.mjs`,
					`export const ${name} = n => n + ${i + 1};\n`,
				),
			};
		});
		const work = startMerge(f.state, f.repo, f.base);
		for (const w of workers)
			mergeMember(work, w.path, f.base, w.sha, `${w.name}.mjs`);
		const tip = git(work, "rev-parse", "HEAD").trim();
		assert.equal(git(work, "rev-parse", "studio-integration").trim(), f.base);
		for (const w of workers)
			assert.equal(git(work, "merge-base", tip, w.sha).trim(), w.sha);
		promote(work, f.base, tip);
		promote(work, f.base, tip);
		assert.equal(git(work, "rev-parse", "HEAD").trim(), tip);
		assert.equal(git(f.repo, "rev-parse", "HEAD").trim(), f.base);
		assert.equal(git(f.repo, "status", "--porcelain"), "");
	} finally {
		f.close();
	}
});
test("same-line conflict leaves unmerged index entries and the integration branch at the safe base", () => {
	const f = gateFixture();
	try {
		const work = startMerge(f.state, f.repo, f.base);
		for (const n of [1, 2]) {
			const w = join(f.temp.path, `variant-${n}`);
			git(f.temp.path, "clone", "-q", "--no-hardlinks", f.repo, w);
			const sha = change(
				w,
				"twice.mjs",
				`export const twice = n => n * ${n + 1};\n`,
			);
			if (n === 1) mergeMember(work, w, f.base, sha, "twice.mjs");
			else
				assert.throws(
					() => mergeMember(work, w, f.base, sha, "twice.mjs"),
					/conflict quarantined: twice.mjs/,
				);
		}
		assert.match(git(work, "ls-files", "-u"), /twice.mjs/);
		assert.equal(git(work, "rev-parse", "studio-integration").trim(), f.base);
		assert.equal(git(f.repo, "rev-parse", "HEAD").trim(), f.base);
	} finally {
		f.close();
	}
});
test("protected file edits are rejected even when reverted before the candidate tip", () => {
	const f = gateFixture();
	try {
		const w = join(f.temp.path, "altered");
		git(f.temp.path, "clone", "-q", "--no-hardlinks", f.repo, w);
		change(w, "twice.test.mjs", "// altered check\n");
		git(w, "restore", "--source", f.base, "--", "twice.test.mjs");
		writeFileSync(join(w, "twice.mjs"), "export const twice = n => n*2;\n");
		git(
			w,
			"commit",
			"-qam",
			"Restore protected test alongside a source change",
		);
		const head = git(w, "rev-parse", "HEAD").trim();
		assert.equal(
			git(w, "diff", "--name-only", f.base, head).trim(),
			"twice.mjs",
		);
		assert.throws(
			() => verifyHistory(w, f.base, head, "twice.mjs"),
			/Unauthorized/,
		);
	} finally {
		f.close();
	}
});
test("stale original and unexpected private branch HEAD both fence promotion", () => {
	const f = gateFixture();
	try {
		const k = f.brief.checks.find((c) => c.kind === "code");
		assert.ok(k?.kind === "code");
		const work = startMerge(f.state, f.repo, f.base);
		const stale = change(f.repo, "next.mjs", "export const next = n => n+2;\n");
		assert.throws(() => checkOriginal(k.scope, f.state), /Stale original/);
		const tip = change(work, "twice.mjs", "export const twice = n => n*2;\n");
		git(work, "fetch", "-q", "--no-tags", f.repo, stale);
		git(work, "update-ref", "refs/heads/studio-integration", stale, f.base);
		assert.throws(
			() => promote(work, f.base, tip),
			/Unexpected integration HEAD/,
		);
		assert.equal(git(work, "rev-parse", "studio-integration").trim(), stale);
	} finally {
		f.close();
	}
});
test("contract versions require exact approval; dispatch locks the interface and missing handoffs block merge", () => {
	const f = gateFixture();
	try {
		const { store: s, plan: p } = f,
			l = s.integration;
		const first = l.register(p.id, p.digest, JSON.stringify(f.spec), null);
		assert.throws(() => l.begin(p.id, p.digest, first.digest), /unapproved/);
		const next = structuredClone(f.spec);
		next.cases.push({ name: "zero", args: [0], expected: [0, 1] });
		const second = l.register(
			p.id,
			p.digest,
			JSON.stringify(next),
			first.digest,
		);
		assert.equal(second.version, 2);
		assert.throws(() => l.approve(p.id, p.digest, first.digest), /Stale/);
		l.approve(p.id, p.digest, second.digest);
		assert.throws(
			() => s.claim(p.id, p.digest, "twice", first.digest),
			/Current contract/,
		);
		assert.equal(s.view(p.id).used, 0);
		assert.ok(s.claim(p.id, p.digest, "twice", second.digest));
		assert.throws(
			() => l.register(p.id, p.digest, JSON.stringify(f.spec), second.digest),
			/frozen/,
		);
		assert.throws(() => l.begin(p.id, p.digest, second.digest), /Waiting/);
		assert.equal(l.job(second.digest), null);
	} finally {
		f.close();
	}
});
test("unregistered export, invalid stage count, unauthorized fields and corrupted registry bytes are rejected", () => {
	const f = gateFixture();
	try {
		const l = f.store.integration,
			register = (spec: unknown) =>
				l.register(f.plan.id, f.plan.digest, JSON.stringify(spec), null);
		for (const [field, value] of [
			["method", "other"],
			["task", "missing"],
			["path", "../sibling"],
		]) {
			const spec = structuredClone(f.spec);
			Object.assign(spec.stages[0] ?? {}, { [String(field)]: value });
			assert.throws(() => register(spec));
		}
		assert.throws(() =>
			register({ ...f.spec, stages: f.spec.stages.slice(1) }),
		);
		const c = register(f.spec),
			db = new DatabaseSync(join(f.state, "missions.sqlite"));
		try {
			db.prepare("UPDATE interface_revision SET spec=? WHERE digest=?").run(
				JSON.stringify({ ...f.spec, cases: [] }),
				c.digest,
			);
			assert.throws(
				() => l.approve(f.plan.id, f.plan.digest, c.digest),
				/integrity/,
			);
		} finally {
			db.close();
		}
	} finally {
		f.close();
	}
});
