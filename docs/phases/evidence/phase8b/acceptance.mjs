const scenarios = [
  {
    "kind": "open",
    "requirement": "Plan a rain journal.",
    "name": "Empty Journal Test",
    "date": "2023-04-15",
    "values": [],
    "expected": 0
  },
  {
    "kind": "record",
    "requirement": "Record rainfall in millimeters by date and display a seven-day total.",
    "name": "Record 10 mm on January 1st, 2023",
    "date": "2023-01-01",
    "values": [
      10
    ],
    "expected": 10
  },
  {
    "kind": "sum",
    "requirement": "Entries of 3 mm and 7 mm in one week should total 10 mm.",
    "name": "Rain Journal Total Calculation",
    "date": "2023-04-15",
    "values": [
      3,
      7
    ],
    "expected": 10
  },
  {
    "kind": "reject",
    "requirement": "Reject negative measurements.",
    "name": "Record Negative Measurement",
    "date": "2023-04-15",
    "values": [
      -3
    ],
    "expected": 0
  },
  {
    "kind": "window",
    "requirement": "Let users enter a date and rainfall in millimeters, show validation errors, and refresh the entry list and seven-day total for the selected date and six preceding dates.",
    "name": "Test Vector 1",
    "date": "2023-04-15",
    "values": [
      10,
      20,
      3,
      4
    ],
    "expected": 23
  }
];
import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const { chromium } = createRequire(resolve("package.json"))("playwright-core");
const targets = JSON.parse(
	readFileSync(new URL("./suite.target.json", import.meta.url), "utf8"),
);
let browser;
before(async () => {
	browser = await chromium.launch({ channel: "msedge" });
});
after(async () => {
	await browser?.close();
});

function atOffset(date, offset) {
	const day = new Date(date + "T00:00:00Z");
	day.setUTCDate(day.getUTCDate() + offset);
	return day.toISOString().slice(0, 10);
}
for (const scenario of scenarios) {
	test(scenario.kind + " | " + scenario.name, { timeout: 20000 }, async () => {
		const target = new URL(targets[scenario.kind]);
		assert.equal(target.protocol, "http:");
		assert.match(target.hostname, /^127\./);
		const context = await browser.newContext({
			serviceWorkers: "block",
			acceptDownloads: false,
		});
		try {
			await context.route("**/*", (route) =>
				new URL(route.request().url()).origin === target.origin
					? route.continue()
					: route.abort(),
			);
			await context.routeWebSocket("**/*", (ws) => ws.close());
			const page = await context.newPage();
			page.setDefaultTimeout(2000);
			const response = await page.goto(target.href, { timeout: 5000 });
			assert.equal(
				response?.status(),
				200,
				"GET " + target.pathname + " returned HTTP " + response?.status(),
			);
			const ui = (key) => page.getByTestId(key);
			if (scenario.kind === "open") {
				for (const key of ["date", "measurement", "record", "entries", "total"])
					assert.equal(await ui(key).isVisible(), true, "Missing " + key);
				return;
			}
			const offsets =
				scenario.kind === "window"
					? [-7, -6, 0, 1]
					: scenario.kind === "sum"
						? [-1, 0]
						: [0];
			for (const [i, value] of scenario.values.entries()) {
				const date = atOffset(scenario.date, offsets[i]);
				await ui("date").fill(date);
				await ui("measurement").fill(String(value));
				const beforeCount = await ui("entries").getByTestId("entry").count();
				await ui("record").click();
				if (scenario.kind === "reject") {
					await ui("error").waitFor({ state: "visible" });
					assert.match(
						await ui("error").innerText(),
						/negative|non.?negative|at least (?:zero|0)|(?:zero|0) or (?:more|greater)/i,
					);
					assert.equal(
						await ui("entries").getByTestId("entry").count(),
						beforeCount,
					);
				} else {
					const rows = ui("entries")
						.getByTestId("entry")
						.filter({ hasText: date });
					await rows.first().waitFor({ state: "visible" });
					assert.ok(
						await rows
							.getByTestId("amount")
							.allTextContents()
							.then((amounts) =>
								amounts.some(
									(text) =>
										Number(text.trim().replace(/\s*mm$/i, "")) === value,
								),
							),
						"Saved amount differs",
					);
				}
			}
			await ui("as-of").fill(scenario.date);
			await ui("as-of").press("Tab");
			await page.waitForFunction(
				(expected) => {
					const text = document
						.querySelector('[data-testid="total"]')
						?.textContent?.trim();
					return (
						text &&
						/^-?\d+(?:\.\d+)?(?:\s*mm)?$/i.test(text) &&
						Number(text.replace(/\s*mm$/i, "")) === expected
					);
				},
				scenario.expected,
				{ timeout: 2000 },
			);
		} finally {
			await context.close();
		}
	});
}
