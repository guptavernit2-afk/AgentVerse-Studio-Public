// Exercise the documented Windows first run with the audited, bundled example.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const archive = fileURLToPath(
	new URL("../../../../examples/shelf-finder.zip", import.meta.url),
);
const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
assert.equal(
	digest,
	"375bd58a364f3ee81fb1a4325c5abc0ad259518bb14886846ac85c3fe6f7726b",
);
const temp = mkdtempDisposableSync(join(tmpdir(), "studio-shelf-first-run-"));
try {
	const cwd = join(temp.path, "shelf-finder");
	mkdirSync(cwd);
	execFileSync("tar.exe", ["-xf", archive, "-C", cwd], { windowsHide: true });
	const socket = createServer();
	await new Promise((resolve, reject) =>
		socket.once("error", reject).listen(0, "127.0.0.1", resolve),
	);
	const port = socket.address().port;
	await new Promise((resolve, reject) =>
		socket.close((err) => (err ? reject(err) : resolve())),
	);
	const origin = "http://127.0.0.1:" + port;
	async function withApp(check) {
		const child = spawn(process.execPath, ["server.mjs"], {
			cwd,
			windowsHide: true,
			stdio: "ignore",
			env: { SystemRoot: process.env.SystemRoot, PORT: String(port) },
		});
		const exited = once(child, "exit");
		try {
			let ready = false;
			for (let tries = 0; tries < 40 && child.exitCode === null; tries++) {
				const r = await fetch(origin, {
					signal: AbortSignal.timeout(1000),
				}).catch(() => null);
				if (r?.ok && (await r.text()).includes("Shelf Finder")) {
					ready = true;
					break;
				}
				await setTimeout(100);
			}
			assert.ok(ready, "Extracted Shelf Finder must serve its page");
			await check();
		} finally {
			if (child.exitCode === null && child.signalCode === null) child.kill();
			await exited;
		}
	}
	let actions = 0;
	async function run(action, values, expected) {
		const response = await fetch(origin + "/api/run", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ action, values }),
			signal: AbortSignal.timeout(2000),
		});
		assert.equal(response.status, 200);
		assert.equal((await response.json()).result, expected);
		actions++;
	}
	await withApp(async () => {
		await run("Save", ["Atlas", "B2"], "Saved");
		await run("Find", ["atlas", ""], "B2");
		await run("Save", ["Atlas", "C4"], "Saved");
	});
	assert.ok(existsSync(join(cwd, "form.sqlite")));
	await withApp(async () => {
		await run("Find", ["ATLAS", ""], "C4");
		await run("Find", ["Unknown", ""], "Not found");
	});
	console.log(
		JSON.stringify({
			title: "Shelf Finder",
			archiveSha256: digest,
			node: process.version,
			os: process.platform,
			pageLoads: 2,
			actionsPassed: actions,
			sqliteRestart: "PASS",
		}),
	);
} finally {
	temp.remove();
}
