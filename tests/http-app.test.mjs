import assert from "node:assert/strict";
import test from "node:test";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { endpoint } from "../src/check.ts";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../src/fixture.ts";
import { AppPreview, appChecks, parseApp } from "../src/http-app.ts";
test("Practice memo app persists SQLite state across server restart and closes its isolated preview", async () => {
	const tmp = mkdtempDisposableSync(join(tmpdir(), "studio-memo-"));
	const server = `import http from 'node:http';import{DatabaseSync}from'node:sqlite';const db=new DatabaseSync('/data/memo.db');db.exec('CREATE TABLE IF NOT EXISTS memo(text)');http.createServer((q,s)=>{if(q.method==='POST')db.prepare('INSERT INTO memo VALUES(?)').run('memo');s.setHeader('content-type','application/json');s.end(JSON.stringify(db.prepare('SELECT count(*) n FROM memo').get().n));}).listen(3000,'127.0.0.1');`;
	const p = parseApp(
		JSON.stringify({
			profile: "node-http-sqlite-v1",
			files: ["server.mjs"],
			connector: "server.mjs",
			checks: [
				{
					name: "write",
					method: "POST",
					path: "/",
					body: {},
					status: 200,
					json: 1,
				},
				{
					name: "reload",
					restart: true,
					method: "GET",
					path: "/",
					status: 200,
					json: 1,
				},
			],
		}),
		["server.mjs"],
	);
	const preview = new AppPreview(),
		signal = AbortSignal.timeout(90000);
	try {
		writeFileSync(join(tmp.path, "server.mjs"), server);
		git(tmp.path, "init", "-q", "-b", "main");
		git(tmp.path, "add", ".");
		git(tmp.path, "commit", "-qm", "Practice SQLite memo");
		const sha = git(tmp.path, "rev-parse", "HEAD").trim();
		const evidence = await appChecks(tmp.path, sha, p, signal);
		assert.ok(evidence.passed);
		assert.equal(evidence.sha, sha);
		const childProgram = `import {HttpApp} from "./src/http-app.ts";const app=await HttpApp.start(process.argv[1],process.argv[2],JSON.parse(process.argv[3]),AbortSignal.timeout(60000));console.log(app.name);setInterval(()=>{},60000);`;
		const owner = spawn(
			process.execPath,
			[
				"--input-type=module",
				"-e",
				childProgram,
				tmp.path,
				sha,
				JSON.stringify(p),
			],
			{ windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
		);
		let owned;
		try {
			owned = await Promise.race([
				once(owner.stdout, "data").then(([d]) => d.toString().trim()),
				once(owner, "exit").then(() => {
					throw Error("Practice child failed startup");
				}),
			]);
			assert.match(owned, /^studio-app-[a-f0-9-]{36}$/);
			const docker = (...a) =>
				execFileSync("docker", ["--host", endpoint, ...a], {
					encoding: "utf8",
					windowsHide: true,
				});
			const [d] = JSON.parse(docker("inspect", owned));
			assert.equal(d.HostConfig.NetworkMode, "none");
			assert.equal(d.HostConfig.ReadonlyRootfs, true);
			assert.equal(d.Config.User, "node");
			assert.equal(d.HostConfig.PidsLimit, 32);
			assert.equal(d.HostConfig.Memory, 268435456);
			assert.ok(d.HostConfig.CapDrop.includes("ALL"));
			assert.ok(
				d.Mounts.every(
					(x) =>
						(x.Destination === "/app" && !x.RW) ||
						(x.Destination === "/data" && x.Type === "tmpfs"),
				),
			);
			assert.deepEqual(Object.keys(d.NetworkSettings.Ports ?? {}), []);
			owner.kill("SIGKILL");
			let remains = true;
			for (let i = 0; i < 30 && remains; i++) {
				await new Promise((ok) => setTimeout(ok, 250));
				remains = !!docker(
					"ps",
					"-aq",
					"--filter",
					"name=^/" + owned + "$",
				).trim();
			}
			assert.equal(
				remains,
				false,
				"Container outlived the killed preview host",
			);
		} finally {
			owner.kill();
			if (owned && /^studio-app-[a-f0-9-]{36}$/.test(owned)) {
				try {
					execFileSync("docker", ["--host", endpoint, "rm", "-f", owned], {
						stdio: "ignore",
						windowsHide: true,
					});
				} catch {}
			}
		}
		let current = true;
		const url = await preview.start(tmp.path, sha, p, () => current, signal);
		assert.equal(await (await fetch(url)).json(), 0);
		assert.equal(
			(
				await fetch(url, {
					method: "POST",
					headers: {
						Origin: "http://127.0.0.1",
						"content-type": "application/json",
					},
					body: "{}",
				})
			).status,
			403,
		);
		current = false;
		assert.equal((await fetch(url)).status, 403);
		await preview.stop();
		await assert.rejects(fetch(url));
		console.log(
			"Verified SQLite write, restart, isolated origin, stale denial and stop",
			sha,
		);
	} finally {
		await preview.stop();
		tmp.remove();
	}
});
