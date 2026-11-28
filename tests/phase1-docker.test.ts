import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { check, endpoint } from "../src/check.ts";
import { git, sha256 } from "../src/fixture.ts";
import { review, run } from "../src/workbench.ts";
import { enroll } from "../src/workspace.ts";
import { example, mock } from "./phase1-fixture.ts";

test("MOCK patch passes the repository test and an independent Docker invocation at the exact SHA", async () => {
	const r = example();
	try {
		const result = await run(r.state, r.request, mock());
		const view = review(r.state, result.id);
		assert.equal(view.record.mode, "MOCK");
		assert.equal(view.baseline?.native.exit, 1);
		assert.equal(view.verified?.native.exit, 0);
		assert.equal(view.verified?.revision, result.head);
		assert.ok(view.verified?.oracle.assertions.every((c) => c.pass));
		assert.equal(git(r.request.repo, "rev-parse", "HEAD").trim(), result.base);
		assert.equal(git(r.request.repo, "status", "--porcelain"), "");
	} finally {
		r.temp.remove();
	}
});
test("an active native test has the isolation profile; cancellation removes its container", async () => {
	const r = example();
	const docker = (...args: string[]) =>
		execFileSync("docker", ["--host", endpoint, ...args], {
			encoding: "utf8",
			windowsHide: true,
			timeout: 5000,
		}).trim();
	try {
		writeFileSync(
			join(r.request.repo, r.request.test),
			'import test from "node:test"; import {setTimeout} from "node:timers/promises"; test("slow",()=>setTimeout(10000));\n',
		);
		git(
			r.request.repo,
			"commit",
			"-qam",
			"Exercise a cancellable trusted test",
		);
		const e = enroll(r.request, r.state),
			ctrl = new AbortController();
		const pending = check(e.repo, e.base, e, ctrl.signal);
		const fail = assert.rejects(pending, /Cancelled/);
		const filter = `label=studio.workspace=${sha256(e.repo)}`;
		let id = "";
		try {
			for (let n = 0; n < 60 && !id; n++) {
				await delay(80);
				id = docker("ps", "-q", "--filter", filter);
			}
			assert.ok(id);
			const [details] = JSON.parse(docker("inspect", id));
			assert.equal(details.HostConfig.NetworkMode, "none");
			assert.equal(details.HostConfig.ReadonlyRootfs, true);
			assert.equal(details.Config.User, "node");
			assert.deepEqual(details.HostConfig.CapDrop, ["ALL"]);
			assert.ok(details.HostConfig.SecurityOpt.includes("no-new-privileges"));
			assert.ok(
				details.Mounts.every((m: { Type: string }) => m.Type === "tmpfs"),
			);
			assert.equal(details.HostConfig.Privileged, false);
		} finally {
			ctrl.abort();
			await fail;
		}
		assert.equal(docker("ps", "-aq", "--filter", filter), "");
	} finally {
		r.temp.remove();
	}
});
