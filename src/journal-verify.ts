import {
	existsSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
	renameSync,
} from "node:fs";
import { basename, join } from "node:path";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AppPreview, HttpApp } from "./http-app.ts";
import { profile, files, generatedSource } from "./journal-code.ts";
import { verifyScope, type Candidate } from "./journal-candidate.ts";
import { bounded } from "./local-process.ts";
import { platform, sha256 } from "./fixture.ts";
import { snapshot } from "./workspace.ts";

export function sourceReceipts(c: Candidate, sha: string) {
	const turns = readdirSync(c.root)
		.filter((f) => f.startsWith("turn-"))
		.flatMap((dir) => {
			const path = join(c.root, dir);
			if (!existsSync(join(path, "commit.json"))) return [];
			const turn = JSON.parse(readFileSync(join(path, "commit.json"), "utf8"));
			if (
				!files.includes(turn.file) ||
				sha256(
					generatedSource(readFileSync(join(path, "response.txt"), "utf8")),
				) !== turn.sourceHash ||
				sha256(readFileSync(join(path, "prompt.txt"))) !== turn.promptHash ||
				sha256(readFileSync(join(path, "response.txt"))) !==
					turn.responseHash ||
				sha256(snapshot(c.candidate, turn.commit, turn.file)) !==
					turn.sourceHash
			)
				throw Error("Coding receipt changed");
			return [turn];
		});
	for (const file of files) {
		const hash = sha256(snapshot(c.candidate, sha, file));
		if (!turns.some((t) => t.file === file && t.sourceHash === hash))
			throw Error("Missing local coding receipt for " + file);
	}
	return turns;
}
async function persistence(c: Candidate, sha: string, signal: AbortSignal) {
	const app = await HttpApp.start(c.candidate, sha, profile, signal);
	try {
		const post = (date: string, rainfallMm: unknown) =>
			app.request(
				"POST",
				"/api/entries",
				JSON.stringify({ date, rainfallMm }),
				signal,
			);
		for (const [date, value] of [
			["2024-02-30", 2],
			["2024-06-08", -1],
			["2024-06-08", null],
			["2024-06-08", ""],
		] as const) {
			if ((await post(date, value)).status !== 400)
				throw Error(
					"Invalid reading accepted: " + JSON.stringify({ date, value }),
				);
		}
		for (const amount of [0, 1.25, 2.5])
			if ((await post("2024-06-08", amount)).status !== 201)
				throw Error("Valid same-day reading rejected");
		await app.restart(signal);
		const result = await app.request(
			"GET",
			"/api/entries?asOf=2024-06-08",
			undefined,
			signal,
		);
		const data = JSON.parse(Buffer.from(result.body, "base64").toString());
		if (
			result.status !== 200 ||
			data.total !== 3.75 ||
			!Array.isArray(data.entries) ||
			!isDeepStrictEqual(
				data.entries
					.map((e: { rainfallMm: number }) => e.rainfallMm)
					.sort((a: number, b: number) => a - b),
				[0, 1.25, 2.5],
			)
		)
			throw Error("SQLite did not recover the expected readings after restart");
		return { afterRestart: data.total, measurements: 3, invalidRejected: 4 };
	} finally {
		await app.close();
	}
}
export async function verifyJournal(c: Candidate, signal: AbortSignal) {
	const { sha, patch } = verifyScope(c);
	const turns = sourceReceipts(c, sha);
	const dir = mkdtempSync(join(c.root, "verification-")),
		suiteFile = join(dir, "acceptance.test.mjs");
	writeFileSync(suiteFile, c.suite.source, { mode: 0o400, flag: "wx" });
	if (sha256(readFileSync(suiteFile)) !== c.suite.suiteHash)
		throw Error("Frozen suite bytes changed");
	const previews: AppPreview[] = [];
	const urls: Record<string, string> = {};
	const errors: unknown[] = [];
	try {
		for (const test of c.suite.cases) {
			const preview = new AppPreview();
			previews.push(preview);
			const origin = await preview.start(
				c.candidate,
				sha,
				profile,
				() => !signal.aborted,
				signal,
			);
			urls[test.kind] = origin + "/" + c.suite.entry;
		}
		writeFileSync(join(dir, "suite.target.json"), JSON.stringify(urls));
		const run = await bounded(
			process.execPath,
			["--test", "--test-isolation=none", "--test-reporter=tap", suiteFile],
			{ cwd: platform, signal, timeout: 140000, limit: 120000 },
		);
		writeFileSync(join(dir, "browser.tap"), run.stdout);
		writeFileSync(join(dir, "browser.stderr"), run.stderr);
		const counts = Object.fromEntries(
			["tests", "pass", "fail", "skipped", "cancelled", "todo"].map((key) => [
				key,
				Number(
					new RegExp("^# " + key + " (\\d+)\\s*$", "m").exec(run.stdout)?.[1] ??
						NaN,
				),
			]),
		);
		if (
			run.exit !== 0 ||
			counts.tests !== 5 ||
			counts.pass !== 5 ||
			counts.fail !== 0 ||
			counts.skipped !== 0 ||
			counts.cancelled !== 0 ||
			counts.todo !== 0 ||
			!c.suite.cases.every((t) =>
				run.stdout
					.split(/\r?\n/)
					.some(
						(l) => l.startsWith("ok ") && l.endsWith(t.kind + " | " + t.name),
					),
			)
		)
			throw Error("Frozen suite did not pass: " + JSON.stringify(counts));
	} catch (error) {
		errors.push(error);
	} finally {
		const closed = await Promise.allSettled(previews.map((p) => p.stop()));
		rmSync(join(dir, "suite.target.json"), { force: true });
		const failure = closed.find((r) => r.status === "rejected");
		if (failure?.status === "rejected") errors.push(failure.reason);
	}
	if (errors.length) {
		const messages = errors.map((e) =>
			e instanceof Error ? e.message : String(e),
		);
		writeFileSync(
			join(dir, "failure.json"),
			JSON.stringify({ sha, errors: messages }),
		);
		throw Error(messages.join(" / "));
	}
	const probe = await persistence(c, sha, signal);
	if (
		verifyScope(c).sha !== sha ||
		sha256(readFileSync(suiteFile)) !== c.suite.suiteHash
	)
		throw Error("Candidate or suite changed during verification");
	const result = {
		result: "PASS" as const,
		sha,
		base: c.base,
		id: c.id,
		digest: c.digest,
		suiteHash: c.suite.suiteHash,
		patchHash: sha256(patch),
		tests: 5,
		passed: 5,
		skipped: 0,
		failed: 0,
		tapHash: sha256(readFileSync(join(dir, "browser.tap"))),
		probe,
		turns,
		folder: basename(dir),
		finishedUtc: new Date().toISOString(),
	};
	writeFileSync(join(dir, "tested.patch"), patch);
	writeFileSync(join(dir, "receipt.json"), JSON.stringify(result, null, 2));
	const pointer = join(c.root, "verified-" + randomUUID());
	writeFileSync(
		pointer,
		JSON.stringify({
			dir: basename(dir),
			hash: sha256(JSON.stringify(result, null, 2)),
		}),
	);
	renameSync(pointer, join(c.root, "verified.json"));
	return result;
}
export function reviewedBuild(root: string) {
	const pointer = join(root, "verified.json");
	if (!existsSync(pointer)) return null;
	const ref = JSON.parse(readFileSync(pointer, "utf8"));
	if (!/^verification-[a-zA-Z0-9]+$/.test(ref.dir))
		throw Error("Invalid verification reference");
	const dir = join(root, ref.dir),
		bytes = readFileSync(join(dir, "receipt.json"), "utf8");
	if (sha256(bytes) !== ref.hash) throw Error("Damaged build receipt");
	const r = JSON.parse(bytes) as Awaited<ReturnType<typeof verifyJournal>>;
	const patch = readFileSync(join(dir, "tested.patch"), "utf8");
	if (
		r.result !== "PASS" ||
		r.tests !== 5 ||
		r.passed !== 5 ||
		r.failed !== 0 ||
		r.skipped !== 0 ||
		!/^[a-f0-9]{40}$/.test(r.sha) ||
		!/^[a-f0-9]{40}$/.test(r.base) ||
		sha256(patch) !== r.patchHash ||
		sha256(readFileSync(join(dir, "browser.tap"))) !== r.tapHash
	)
		throw Error("Build evidence changed");
	return {
		sha: r.sha,
		base: r.base,
		suiteHash: r.suiteHash,
		tests: r.tests,
		passed: r.passed,
		digest: r.digest,
		patch,
	};
}
