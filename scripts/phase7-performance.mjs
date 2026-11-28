import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { archive } from "../src/town-source.ts";
import { serveTown } from "../src/town-server.ts";
const town = structuredClone(archive().snapshot());
town.archive = false;
town.mode = "MOCK";
town.name = "Performance fixture";
town.tasks = Array.from({ length: 20 }, (_, i) => ({
	...town.tasks[i % town.tasks.length],
	id: "load-" + i,
}));
town.events = Array.from({ length: 1000 }, (_, i) => ({
	...town.events[i % town.events.length],
	key: "load-" + i,
	task: town.tasks[i % 20].id,
}));
const server = await serveTown(
	{
		snapshot: () => town,
		inspect: (id) => town.tasks.find((t) => t.id === id),
		proof: () => null,
		command() {},
		async close() {},
	},
	0,
);
const report = {
	mode: "MOCK load fixture",
	tasks: 20,
	events: 1000,
	result: "FAIL",
};
let browser;
try {
	browser = await chromium.launch({ channel: "msedge" });
	const page = await browser.newPage();
	let disconnect;
	await page.routeWebSocket("**/events", (s) => {
		const peer = s.connectToServer();
		disconnect = () => s.close({ code: 1012 });
		peer.onMessage((v) => s.send(v));
	});
	await page.goto(server.origin);
	await page
		.getByRole("button", { name: "Mission control", exact: true })
		.click();
	const queries = await page.evaluate(async () => {
		const ms = [];
		for (let i = 0; i < 50; i++) {
			const start = performance.now();
			const r = await fetch("/api/task/load-" + (i % 20));
			if (!r.ok) throw Error("Query failed");
			await r.json();
			ms.push(performance.now() - start);
		}
		return ms;
	});
	const p95 = (arr) =>
		arr.toSorted((a, b) => a - b)[Math.ceil(arr.length * 0.95) - 1];
	const latencies = [];
	for (let i = 0; i < 20; i++) {
		const start = performance.now();
		town.brief = "Load sample " + i;
		town.events.shift();
		town.events.push({
			...town.events.at(-1),
			key: "sample-" + i,
			utc: new Date().toISOString(),
		});
		await page.waitForFunction(
			(value) =>
				Array.from(document.querySelectorAll("p")).some(
					(e) => e.textContent === value,
				),
			town.brief,
			{ polling: "raf", timeout: 4000 },
		);
		latencies.push(performance.now() - start);
	}
	const start = performance.now();
	disconnect();
	town.brief = "Reconnected load fixture";
	await page
		.getByText(town.brief, { exact: true })
		.first()
		.waitFor({ state: "attached", timeout: 7000 });
	report.reconnectMs = Math.round(performance.now() - start);
	await page.keyboard.press("Escape");
	report.animationFramesPerSecond = await page.evaluate(
		() =>
			new Promise((ok) => {
				let first,
					frames = 0;
				function frame(t) {
					if (!first) first = t;
					frames++;
					if (t - first >= 2000)
						ok(Math.round((1000 * (frames - 1)) / (t - first)));
					else requestAnimationFrame(frame);
				}
				requestAnimationFrame(frame);
			}),
	);
	report.queryP95Ms = p95(queries);
	report.eventToDomP95Ms = Math.round(p95(latencies));
	report.querySamples = queries.length;
	report.eventSamples = latencies.length;
	assert.ok(
		report.queryP95Ms <= 300 &&
			report.eventToDomP95Ms <= 500 &&
			report.reconnectMs < 5000 &&
			report.animationFramesPerSecond >= 30,
		JSON.stringify(report),
	);
	report.result = "PASS";
} finally {
	await browser?.close();
	await server.close();
	writeFileSync(
		".phase-output/phase7-performance.json",
		JSON.stringify(report, null, 2) + "\n",
	);
	console.log(JSON.stringify(report));
}
