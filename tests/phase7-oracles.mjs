import assert from "node:assert/strict";
import { container } from "../src/check.ts";
import { snapshot } from "../src/workspace.ts";
export async function subtitleOracle(repo, sha) {
	const source = snapshot(repo, sha, "cue.mjs");
	const rows = [
		{ start: 4, end: 10, text: "second" },
		{ start: 0, end: 7, text: "first" },
		{ start: 10, end: 14, text: "last" },
	];
	const cases = [
		[-1, []],
		[0, ["first"]],
		[4, ["second", "first"]],
		[7, ["second"]],
		[10, ["last"]],
		[14, []],
		[16, []],
	];
	const program =
		"import fs from 'node:fs';const {source,rows,times}=JSON.parse(fs.readFileSync(0,'utf8'));const {activeCues}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));console.log(JSON.stringify(times.map(ms=>activeCues(rows,ms))));";
	const r = await container(
		program,
		{ source, rows, times: cases.map((c) => c[0]) },
		repo,
		AbortSignal.timeout(30000),
		false,
	);
	assert.equal(r.exit, 0);
	const answers = JSON.parse(r.stdout);
	assert.equal(answers.length, cases.length);
	return cases.map(([ms, expected], i) => ({
		ms,
		expected,
		actual: answers[i],
		passed: JSON.stringify(expected) === JSON.stringify(answers[i]),
	}));
}
export async function lendingOracle(page, url) {
	const evidence = [];
	const check = (name, actual, expected) => {
		assert.deepEqual(actual, expected, name);
		evidence.push({ name, passed: true });
	};
	await page.goto(url);
	await page.getByLabel("As of").fill("2026-05-12");
	await page.getByLabel("As of").press("Tab");
	const register = async (tool, borrower, due) => {
		await page.getByLabel("Tool", { exact: true }).fill(tool);
		await page.getByLabel("Borrower").fill(borrower);
		await page.getByLabel("Due date").fill(due);
		const response = page.waitForResponse(
			(r) =>
				r.request().method() === "POST" &&
				new URL(r.url()).pathname === "/api/loans",
		);
		await page.getByRole("button", { name: "Check out", exact: true }).click();
		return (await response).status();
	};
	for (const [tool, borrower, due] of [
		["Driver", "Pia", "2026-05-11"],
		["Saw", "Ali", "2026-05-12"],
		["Plane", "Sam", "2026-05-09"],
	]) {
		check("checkout " + tool, await register(tool, borrower, due), 201);
		await page
			.getByRole("button", { name: "Return " + tool, exact: true })
			.waitFor();
	}
	check(
		"case-insensitive duplicate",
		await register("DRIVER", "Lou", "2026-05-20"),
		409,
	);
	await page.getByRole("button", { name: "Return Plane", exact: true }).click();
	await page.getByText("Tool returned.", { exact: true }).waitFor();
	await page.getByLabel("Overdue only").check();
	await page.waitForFunction(
		() => document.querySelectorAll("#loans li").length === 1,
	);
	check(
		"overdue register excludes returned and due today",
		await page.locator("#loans li strong").allTextContents(),
		["DriverPia · Due 2026-05-11"],
	);
	await page.reload();
	await page.getByLabel("As of").fill("2026-05-12");
	await page.getByLabel("As of").press("Tab");
	await page.getByText("Returned", { exact: true }).waitFor();
	const rows = await page.evaluate(
		async () => await (await fetch("/api/loans?asOf=2026-05-12")).json(),
	);
	check(
		"HTTP schema and persisted states",
		rows.map((r) => [r.id, r.tool, r.status]),
		[
			[1, "Driver", "overdue"],
			[2, "Saw", "open"],
			[3, "Plane", "returned"],
		],
	);
	const invalid = await page.evaluate(
		async () =>
			(
				await fetch("/api/loans", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						tool: "Chisel",
						borrower: "J",
						due: "2026-02-30",
					}),
				})
			).status,
	);
	check("invalid calendar date", invalid, 400);
	await page.setViewportSize({ width: 390, height: 844 });
	check(
		"mobile fits viewport",
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
		true,
	);
	await page.getByLabel("Tool", { exact: true }).focus();
	await page.keyboard.press("Tab");
	check(
		"keyboard reaches borrower",
		await page
			.getByLabel("Borrower")
			.evaluate((e) => e === document.activeElement),
		true,
	);
	await page.setViewportSize({ width: 1360, height: 900 });
	return evidence;
}
