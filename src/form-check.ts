import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { sha256 } from "./fixture.ts";
import type { FormPlan } from "./form-plan.ts";
import { AppPreview, HttpApp, type AppProfile } from "./http-app.ts";

export type Observation = { step: number; passed: boolean; detail: string };
export function formSuiteHash(form: FormPlan) {
	return sha256(
		JSON.stringify([sha256(readFileSync(new URL(import.meta.url))), form]),
	);
}
export async function browserChecks(
	url: string,
	form: FormPlan,
	signal: AbortSignal,
) {
	const browser = await chromium.launch({
		channel: process.platform === "win32" ? "msedge" : "chrome",
		timeout: 15000,
	});
	const stop = () => {
		void browser.close().catch(() => {});
	};
	signal.addEventListener("abort", stop, { once: true });
	try {
		signal.throwIfAborted();
		const context = await browser.newContext({
			serviceWorkers: "block",
			acceptDownloads: false,
		});
		await context.route("**/*", (route) =>
			new URL(route.request().url()).origin === new URL(url).origin
				? route.continue()
				: route.abort(),
		);
		await context.routeWebSocket("**/*", (socket) => socket.close());
		const page = await context.newPage();
		page.setDefaultTimeout(4500);
		const status = (await page.goto(url))?.status();
		if (status !== 200) return { status, cases: [] as Observation[] };
		const cases: Observation[] = [];
		for (const [i, step] of form.steps.entries()) {
			signal.throwIfAborted();
			try {
				for (const [j, label] of form.fields.entries())
					await page
						.getByRole("textbox", { name: label, exact: true })
						.fill(step.values[j] ?? "");
				const button = page.getByRole("button", {
					name: step.action,
					exact: true,
				});
				const [response] = await Promise.all([
					page.waitForResponse(
						(r) =>
							r.url() === new URL("/api/run", url).href &&
							r.request().method() === "POST",
					),
					button.click(),
				]);
				if (response.status() !== 200)
					throw Error("Action returned HTTP " + response.status());
				await page.waitForFunction(
					(expected) =>
						document.getElementById("result")?.textContent === expected,
					step.expected,
					{ timeout: 3000 },
				);
				if (!(await page.locator("#result").isVisible()))
					throw Error("Result is hidden");
				cases.push({ step: i + 1, passed: true, detail: step.expected });
			} catch (e) {
				signal.throwIfAborted();
				cases.push({
					step: i + 1,
					passed: false,
					detail: String(e).slice(0, 600),
				});
				break;
			}
		}
		return { status, cases };
	} finally {
		signal.removeEventListener("abort", stop);
		await browser.close();
	}
}
export async function checkCandidate(
	repo: string,
	sha: string,
	profile: AppProfile,
	form: FormPlan,
	signal: AbortSignal,
) {
	const backend: Observation[] = [];
	let app: HttpApp;
	try {
		app = await HttpApp.start(repo, sha, profile, signal);
	} catch (e) {
		if (
			!(e instanceof Error) ||
			e.message !== "App failed its startup health check"
		)
			throw e;
		return {
			backend: [{ step: 0, passed: false, detail: e.message }],
			browser: [],
		};
	}
	try {
		for (const [i, step] of form.steps.entries()) {
			if (form.persistent && i) await app.restart(signal);
			const r = await app.request(
				"POST",
				"/api/run",
				JSON.stringify({ action: step.action, values: step.values }),
				signal,
			);
			const body = Buffer.from(r.body, "base64").toString();
			const passed =
				r.status === 200 && JSON.parse(body).result === step.expected;
			backend.push({
				step: i + 1,
				passed,
				detail: passed
					? step.expected
					: "Expected " +
						JSON.stringify(step.expected) +
						", received HTTP " +
						r.status +
						" " +
						body.slice(0, 200),
			});
		}
	} finally {
		await app.close();
	}
	// A second empty instance exercises the same contract through the rendered form.
	const preview = new AppPreview();
	try {
		const url = await preview.start(
			repo,
			sha,
			profile,
			() => !signal.aborted,
			signal,
		);
		return { backend, browser: (await browserChecks(url, form, signal)).cases };
	} finally {
		await preview.stop();
	}
}
