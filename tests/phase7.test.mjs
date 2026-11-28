import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gateFixture } from "./phase3-fixture.ts";
import { copyState } from "../src/backup.ts";
import { parseApp, localPath } from "../src/http-app.ts";
import { Missions } from "../src/missions.ts";
test("Cold backup restores an exact mission and rejects damaged assets and active reservations", async () => {
	const f = gateFixture(),
		backup = join(f.temp.path, "backup"),
		restore = join(f.temp.path, "restored");
	try {
		const sub = join(f.state, "evidence");
		mkdirSync(sub);
		writeFileSync(join(sub, "example.txt"), "protected evidence");
		const summary = await copyState(f.state, backup, false);
		assert.ok(summary.files >= 2);
		await copyState(backup, restore, true);
		const copy = new Missions(restore);
		try {
			assert.equal(copy.plan(f.plan.id).digest, f.plan.digest);
		} finally {
			copy.close();
		}
		assert.equal(
			readFileSync(join(restore, "evidence/example.txt"), "utf8"),
			"protected evidence",
		);
		await assert.rejects(
			copyState(backup, restore, true),
			/new backup or restore/,
		);
		writeFileSync(join(backup, "evidence/example.txt"), "changed");
		await assert.rejects(
			copyState(backup, join(f.temp.path, "corrupt"), true),
			/inventory/,
		);
		assert.equal(existsSync(join(f.temp.path, "corrupt")), false);
		const contract = f.store.integration.register(
			f.plan.id,
			f.plan.digest,
			JSON.stringify(f.spec),
			null,
		);
		f.store.integration.approve(f.plan.id, f.plan.digest, contract.digest);
		assert.ok(
			f.store.claim(f.plan.id, f.plan.digest, "twice", contract.digest),
		);
		await assert.rejects(
			copyState(f.state, join(f.temp.path, "active"), false),
			/active work/,
		);
	} finally {
		f.close();
	}
});
test("HTTP enrollment requires bounded local fixture files and protected request expectations", () => {
	const p = {
		profile: "node-http-sqlite-v1",
		connector: "route.mjs",
		files: ["server.mjs", "route.mjs"],
		checks: [
			{ name: "health", method: "GET", path: "/api/health", status: 200 },
		],
	};
	assert.deepEqual(parseApp(JSON.stringify(p), p.files), p);
	assert.throws(() =>
		parseApp(
			JSON.stringify({ ...p, files: ["server.mjs", "extra.mjs"] }),
			p.files,
		),
	);
	assert.throws(() => parseApp(JSON.stringify({ ...p, checks: [] }), p.files));
	for (const path of [
		"https://example.invalid",
		"//outside",
		"/../other",
		"/bad\r\n",
		"x",
	])
		assert.equal(localPath(path), false);
});
test("Three reservations exhaust the task revision even with remaining mission budget", () => {
	const f = gateFixture();
	try {
		const contract = f.store.integration.register(
			f.plan.id,
			f.plan.digest,
			JSON.stringify(f.spec),
			null,
		);
		f.store.integration.approve(f.plan.id, f.plan.digest, contract.digest);
		for (let i = 0; i < 3; i++) {
			if (i) f.store.retry(f.plan.id, f.plan.digest, "twice");
			const c = f.store.claim(
				f.plan.id,
				f.plan.digest,
				"twice",
				contract.digest,
			);
			assert.ok(c);
			f.store.settle(c, "FAILED", "Controlled failed attempt");
		}
		assert.throws(
			() => f.store.retry(f.plan.id, f.plan.digest, "twice"),
			/Cannot retry/,
		);
	} finally {
		f.close();
	}
});
