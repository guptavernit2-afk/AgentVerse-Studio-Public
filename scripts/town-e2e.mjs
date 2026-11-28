import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
const mode = process.argv[2];
if (!["mock", "live"].includes(mode)) throw Error("Choose mock or live");
const out = ".phase-output";
mkdirSync(out, { recursive: true });
const server = spawn(
	process.execPath,
	[
		"scripts/town.ts",
		mode === "mock" ? "--demo" : "--local-fixture",
		"--port",
		"0",
	],
	{ windowsHide: true, stdio: ["ignore", "pipe", "pipe", "ipc"] },
);
let stderr = "";
server.stderr.on("data", (d) => {
	stderr += d;
});
const closed = once(server, "exit");
let browser;
try {
	const origin = await Promise.race([
		once(server.stdout, "data").then(([d]) => d.toString().trim()),
		closed.then(() => {
			throw Error(stderr || "Server exited");
		}),
	]);
	browser = await chromium.launch(
		process.env.STUDIO_BROWSER_BIN
			? { executablePath: process.env.STUDIO_BROWSER_BIN }
			: { channel: process.platform === "win32" ? "msedge" : "chrome" },
	);
	const p = await browser.newPage({
			viewport: { width: 1440, height: 1000 },
			reducedMotion: "reduce",
		}),
		errors = [],
		frames = [],
		observed = new Set();
	p.on("pageerror", (e) => errors.push(e.message));
	let disconnect, inject;
	await p.routeWebSocket("**/events", (ws) => {
		const target = ws.connectToServer();
		inject = (frame) => ws.send(JSON.stringify(frame));
		disconnect = () => ws.close({ code: 1012, reason: "Reconnect control" });
		target.onMessage((raw) => {
			const f = JSON.parse(raw.toString());
			frames.push(f);
			for (const t of f.town.tasks) observed.add(t.status);
			ws.send(raw);
		});
	});
	await p.goto(origin);
	p.setDefaultTimeout(30000);
	const button = (n) => p.getByRole("button", { name: n, exact: true }),
		dialog = p.getByRole("dialog");
	async function wait(fn) {
		for (let n = 0; n < 1800; n++) {
			if (fn()) return;
			const err = frames.at(-1)?.town.error;
			if (err) throw Error(err);
			await new Promise((ok) => setTimeout(ok, 150));
		}
		throw Error("Timed out waiting for mission transition");
	}
	await button("Mission control").waitFor();
	await p.keyboard.press("Tab");
	assert.ok(await p.evaluate(() => document.activeElement !== document.body));
	await button("Preferences").click();
	await button("Reduced motion Change").click();
	await button("Pause observation").click();
	await p.keyboard.press("Escape");
	await p.getByText("Observation paused", { exact: true }).waitFor();
	await button("Preferences").click();
	await button("Resume observation").click();
	await p.keyboard.press("Escape");
	await button("Mission control").click();
	await button("Approve plan").click();
	await button("Prepare interface").click();
	await button("Approve interface").click();
	assert.equal(await p.locator(".art canvas").getAttribute("data-walking"), "");
	await button("Dispatch workers").click();
	await p.waitForFunction(
		() => !!document.querySelector(".art canvas")?.getAttribute("data-walking"),
	);
	await p.keyboard.press("Escape");
	await wait(() => observed.has("CHECKING") || observed.has("BASELINE"));
	await p.screenshot({ path: join(out, "town-" + mode + ".png") });
	await wait(() => frames.at(-1)?.town.actions.includes("integrate"));
	await button("Mission control").click();
	await button("Integrate candidates").click();
	await button("Run proof checks").waitFor();
	await button("Run proof checks").click();
	await wait(
		() =>
			frames.some((f) => f.town.busy === "verify") && !frames.at(-1)?.town.busy,
	);
	await p.keyboard.press("Escape");
	const map = p.locator(".art canvas"),
		bounds = await map.boundingBox();
	assert.ok(bounds);
	await map.click({
		position: { x: (bounds.width * 126) / 480, y: (bounds.height * 92) / 255 },
	});
	await dialog.getByText("Pixel", { exact: true }).waitFor();
	await dialog.locator("pre.diff").waitFor();
	const diff = await dialog.locator("pre.diff").innerText();
	assert.match(diff, /diff --git/);
	await p.keyboard.press("Escape");
	await button("Evidence").click();
	await dialog.getByText("3 / 3 criteria covered").waitFor();
	await p.keyboard.press("Escape");
	if (mode === "live") {
		await button("Mission control").click();
		await button("Request Guardian review").click();
		await wait(() =>
			frames.at(-1)?.town.events.some((e) => e.kind === "GUARDIAN_REVIEWED"),
		);
		await button("Check delivery").click();
		await wait(() =>
			frames.at(-1)?.town.events.some((e) => e.kind === "DELIVERY_CHECKED"),
		);
		await p.keyboard.press("Escape");
	}
	const final = frames.at(-1).town,
		events = final.events.map((e) => e.key);
	const latest = frames.at(-1);
	const old = frames[0];
	inject({ ...old, cursor: latest.cursor - 1 });
	inject({ ...old, cursor: latest.cursor });
	await p.waitForTimeout(120);
	assert.equal(
		await p.locator(".mission .textbutton").innerText(),
		final.sha.slice(0, 8),
	);
	const count = frames.length;
	disconnect();
	await p
		.getByText("Disconnected", { exact: true })
		.first()
		.waitFor({ timeout: 2500 });
	await wait(() => frames.length > count);
	assert.deepEqual(
		frames.at(-1).town.events.map((e) => e.key),
		events,
	);
	await p.reload();
	await button("Mission control").waitFor();
	assert.equal(frames.at(-1).town.sha, final.sha);
	await p.setViewportSize({ width: 390, height: 844 });
	assert.ok(
		await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
	);
	await button("Missions").click();
	await dialog.getByText("Mission board", { exact: true }).waitFor();
	assert.deepEqual(errors, []);
	assert.ok(final.sha && observed.has("CHECKING"));
	assert.ok(final.tasks.every((t) => t.status === "INTEGRATED"));
	const record = {
		result: "PASS",
		mode: final.mode,
		browser: browser.version(),
		sha: final.sha,
		criteria: 3,
		deliveryChecked: final.events.some((e) => e.kind === "DELIVERY_CHECKED"),
		walkingObserved: true,
		disconnectedObserved: true,
		staleAndDuplicateIgnored: true,
		observed: [...observed],
		events: events.length,
		workers: final.tasks.map((t) => ({ role: t.role, run: t.run, sha: t.sha })),
		diff,
		controls: [
			"Stage and approve plan and interface in browser",
			"Dispatch, integrate and verify",
			"Inspect tested Git diff and exact proof",
			"Pause, keyboard, reduced motion, mobile layout",
			"Reconnect and refresh preserve authoritative state",
		],
		pageErrors: errors,
	};
	writeFileSync(
		join(out, "town-" + mode + ".json"),
		JSON.stringify(record, null, 2) + "\n",
	);
	console.log(
		JSON.stringify({ result: "PASS", mode: final.mode, sha: final.sha }),
	);
} finally {
	await browser?.close();
	if (server.connected) server.send("close");
	await closed;
}
