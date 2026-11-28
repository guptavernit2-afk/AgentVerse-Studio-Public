import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
	appendFileSync,
	existsSync,
	mkdtempDisposableSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import type { check } from "../src/check.ts";
import { git, platform, sha256 } from "../src/fixture.ts";
import { Journal } from "../src/journal.ts";
import { bounded } from "../src/local-process.ts";
import { review, run } from "../src/workbench.ts";
import {
	candidate,
	checkout,
	enroll,
	safePath,
	snapshot,
} from "../src/workspace.ts";
import { example, fix, mock } from "./phase1-fixture.ts";

// Deterministic state-machine double. Independent executable checks also run in the Docker lane.
const mockVerifier: typeof check = async (worker, revision, e) => {
	const source = snapshot(worker, revision, e.file),
		pass = source === fix;
	return {
		revision,
		sourceSha256: sha256(source),
		testSha256: e.testHash,
		casesSha256: e.suiteHash,
		image: "MOCK verifier",
		native: {
			argv: ["MOCK"],
			exit: pass ? 0 : 1,
			counts: { tests: 1 },
			stdout: "",
			stderr: "",
			durationMs: 0,
		},
		oracle: {
			verifier: "MOCK known fixture bytes",
			durationMs: 0,
			processExit: 0,
			assertions: [{ name: "duration", pass }],
		},
		passed: pass,
	};
};
test("enrollment refuses dirty trees, unsafe paths, protected test files and overlapping roots", () => {
	const r = example();
	try {
		for (const file of [
			"../escape",
			"a/b;echo",
			"C:/x.mjs",
			"x\\y",
			"NUL.mjs",
			".git/config",
		])
			assert.throws(() => safePath(file));
		assert.throws(
			() => enroll({ ...r.request, file: r.request.test }, r.state),
			/protected/,
		);
		assert.throws(() => enroll(r.request, r.request.repo), /Overlapping/);
		writeFileSync(join(r.request.repo, "untracked"), "changed");
		assert.throws(() => enroll(r.request, r.state), /Dirty/);
	} finally {
		r.temp.remove();
	}
});
test("junction or symlink to the original cannot enroll or escape into a worker", () => {
	const r = example();
	try {
		const alias = join(r.temp.path, "alias");
		symlinkSync(
			r.request.repo,
			alias,
			process.platform === "win32" ? "junction" : "dir",
		);
		assert.throws(
			() => enroll({ ...r.request, repo: alias }, r.state),
			/Linked/,
		);
		const e = enroll(r.request, r.state),
			worker = checkout(r.state, e);
		symlinkSync(
			r.request.repo,
			join(worker, "link"),
			process.platform === "win32" ? "junction" : "dir",
		);
		assert.throws(() => candidate(worker, e, "link/seconds.mjs", fix), /scope/);
		assert.equal(git(r.request.repo, "status", "--porcelain"), "");
	} finally {
		r.temp.remove();
	}
});
test("out-of-scope proposals and a worker with modified checks cannot produce a commit", () => {
	const r = example();
	try {
		const e = enroll(r.request, r.state),
			worker = checkout(r.state, e);
		assert.throws(() => candidate(worker, e, e.test, fix), /scope/);
		appendFileSync(join(worker, e.test), "// altered");
		assert.throws(() => candidate(worker, e, e.file, fix), /worker changes/);
		assert.equal(git(worker, "rev-parse", "HEAD").trim(), e.base);
	} finally {
		r.temp.remove();
	}
});
test("SQLite rejects duplicate dispatch, forged transitions, invalid JSON and sequence gaps", () => {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-journal-"));
	try {
		const j = new Journal(temp.path);
		try {
			j.create("one", "MOCK", {});
			assert.throws(() => j.create("one", "MOCK", {}));
			assert.throws(() => j.move("one", "ENROLLED", "REVIEW"));
			j.move("one", "ENROLLED", "BASELINE");
			assert.throws(() => j.move("one", "ENROLLED", "BASELINE"));
			const db = new DatabaseSync(join(temp.path, "studio.sqlite"));
			try {
				db.exec("UPDATE events SET seq=3 WHERE seq=2");
				assert.throws(() => j.read("one"), /Corrupt/);
				db.exec("UPDATE events SET seq=2,data='{' WHERE seq=3");
				assert.throws(() => j.read("one"), SyntaxError);
			} finally {
				db.close();
			}
		} finally {
			j.close();
		}
	} finally {
		temp.remove();
	}
});
test("reopening a crashed supervisor records uncertainty once and never redispatches", () => {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-recover-"));
	try {
		const id = randomUUID();
		execFileSync(
			process.execPath,
			[
				"--input-type=module",
				"-e",
				'import {Journal} from "./src/journal.ts";const j=new Journal(process.argv[1]);j.create(process.argv[2],"MOCK",{});j.move(process.argv[2],"ENROLLED","BASELINE");',
				temp.path,
				id,
			],
			{ cwd: platform },
		);
		const j = new Journal(temp.path);
		try {
			assert.equal(j.recover(id), "NEEDS_ATTENTION");
			assert.equal(j.recover(id), "NEEDS_ATTENTION");
			assert.equal(j.read(id).events.length, 3);
		} finally {
			j.close();
		}
	} finally {
		temp.remove();
	}
});
test("process timeout kills and reaps the actual child", async () => {
	const t = mkdtempDisposableSync(join(tmpdir(), "studio-timeout-"));
	try {
		await assert.rejects(
			bounded(
				process.execPath,
				[
					"-e",
					'require("node:fs").writeFileSync("pid",String(process.pid));setInterval(()=>{},1000)',
				],
				{ cwd: t.path, signal: new AbortController().signal, timeout: 1000 },
			),
			/timeout/,
		);
		assert.throws(
			() => process.kill(Number(readFileSync(join(t.path, "pid"))), 0),
			{ code: "ESRCH" },
		);
	} finally {
		t.remove();
	}
});
test("another CLI process cancels an active child; late completion cannot create a candidate", async () => {
	const r = example();
	try {
		let id = "";
		const promise = run(
			r.state,
			r.request,
			{
				mode: "MOCK",
				async propose(file, _prompt, dir, signal) {
					await bounded(
						process.execPath,
						[
							"-e",
							'require("node:fs").writeFileSync("pid",String(process.pid));setInterval(()=>{},1000)',
						],
						{ cwd: dir, signal, timeout: 18000 },
					);
					return {
						file,
						source: fix,
						raw: fix,
						runtime: "MOCK",
						durationMs: 0,
					};
				},
			},
			{
				verify: mockVerifier,
				started: (value) => {
					id = value;
				},
			},
		);
		const rejected = assert.rejects(promise, /CANCELLED/);
		const pid = join(r.state, id, "pid");
		for (let i = 0; i < 150 && !existsSync(pid); i++) await pause(50);
		assert.ok(existsSync(pid));
		execFileSync(
			process.execPath,
			["scripts/studio.ts", "cancel", "--state", r.state, "--id", id],
			{ cwd: platform },
		);
		await rejected;
		assert.throws(() => process.kill(Number(readFileSync(pid)), 0), {
			code: "ESRCH",
		});
		const record = review(r.state, id).record;
		assert.equal(record.state, "CANCELLED");
		assert.ok(!record.events.some((e) => e.state === "CHECKING"));
		assert.equal(
			git(join(r.state, id, "candidate"), "rev-parse", "HEAD"),
			git(r.request.repo, "rev-parse", "HEAD"),
		);
	} finally {
		r.temp.remove();
	}
});
test("one bounded repair, durable diff review, unchanged original, artifact tamper detection", async () => {
	const r = example();
	try {
		let turns = 0;
		const result = await run(
			r.state,
			r.request,
			{
				mode: "MOCK",
				propose(file, prompt, dir, signal) {
					return mock(
						++turns === 1 ? "export const seconds = () => 0;\n" : fix,
					).propose(file, prompt, dir, signal);
				},
			},
			{ verify: mockVerifier },
		);
		const view = review(r.state, result.id);
		assert.equal(turns, 2);
		assert.equal(view.record.mode, "MOCK");
		assert.equal(view.record.state, "REVIEW");
		assert.match(view.diff ?? "", /ms \/ 1000/);
		assert.equal(git(r.request.repo, "status", "--porcelain"), "");
		assert.equal(git(r.request.repo, "rev-parse", "HEAD").trim(), result.base);
		appendFileSync(join(result.dir, "candidate.patch"), "tamper");
		assert.throws(() => review(r.state, result.id), /integrity/);
	} finally {
		r.temp.remove();
	}
});
test("a green baseline and exhausted attempt budget both stop the run", async () => {
	const r = example();
	try {
		let id = "",
			calls = 0;
		const start = (value: string) => {
			id = value;
		};
		const worker = {
			mode: "MOCK" as const,
			propose(file: string, prompt: string, dir: string, signal: AbortSignal) {
				return mock(`export const seconds = () => ${++calls};\n`).propose(
					file,
					prompt,
					dir,
					signal,
				);
			},
		};
		await assert.rejects(
			run(r.state, r.request, worker, {
				started: start,
				verify: async (...args) => {
					const p = await mockVerifier(...args);
					p.native.exit = 0;
					return p;
				},
			}),
			/not reproduced/,
		);
		assert.equal(calls, 0);
		assert.equal(review(r.state, id).record.state, "FAILED");
		await assert.rejects(
			run(r.state, r.request, worker, { started: start, verify: mockVerifier }),
			/budget exhausted/,
		);
		assert.equal(calls, 2);
		assert.equal(review(r.state, id).record.state, "FAILED");
	} finally {
		r.temp.remove();
	}
});
