import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { git, sha256 } from "../src/fixture.ts";
import { localCompletion } from "../src/local-process.ts";
import { check } from "../src/check.ts";
import { enroll } from "../src/workspace.ts";
import { appChecks } from "../src/http-app.ts";
import { subtitleOracle } from "../tests/phase7-oracles.mjs";
const root = process.argv[2],
	frozen = JSON.parse(readFileSync(join(root, "frozen.json")));
for (const key of ["subtitle", "lending"]) {
	const output = resolve(".phase-output", "phase7-single-" + key);
	mkdirSync(output, { recursive: true });
	const report = {
		project: key,
		mode: "LOCAL_QWEN",
		method: "One coding agent, all functions in one prompt per turn",
		budget: 2,
		attempts: [],
		result: "FAIL",
		started: new Date().toISOString(),
	};
	try {
		const base = frozen.repos[key].base,
			source = join(root, key),
			dir = mkdtempSync(join(root, "single-" + key + "-")),
			repo = join(dir, "repo"),
			state = join(dir, "state");
		mkdirSync(state);
		git(dir, "clone", "--quiet", "--no-local", source, repo);
		assert.equal(git(repo, "rev-parse", "HEAD").trim(), base);
		const files = frozen.repos[key].files
			.map((x) => x.file)
			.filter((f) => f.endsWith(".cases.json"))
			.map((f) => f.replace(".cases.json", ""));
		const brief =
			frozen.brief[key] +
			(key === "lending" ? "\n" + frozen.change.instruction : "");
		const scopes = files.map((f) =>
			enroll(
				{
					repo,
					file: f + ".mjs",
					test: f + ".test.mjs",
					cases: f + ".cases.json",
					bug: brief,
				},
				state,
			),
		);
		const specs = scopes.map((e) => {
			const bytes = readFileSync(join(repo, e.file), "utf8"),
				s = JSON.parse(readFileSync(join(repo, e.cases)));
			return {
				signature: bytes.match(/export function \w+\([^)]*\)/)[0],
				comments: bytes.split("export function")[0],
				method: s.export,
				examples: s.cases.map((c) => [c.args, c.expected]),
			};
		});
		const schema = JSON.stringify({
			type: "object",
			properties: Object.fromEntries(
				specs.map((s) => [s.method, { type: "string" }]),
			),
			required: specs.map((s) => s.method),
			additionalProperties: false,
		});
		report.base = base;
		const signal = AbortSignal.timeout(480000);
		report.baseline = [];
		for (const scope of scopes) {
			const c = await check(repo, base, scope, signal);
			assert.equal(c.passed, false);
			report.baseline.push(c.native.counts);
		}
		let feedback = "";
		for (let turn = 1; turn <= 2; turn++) {
			const instruction =
				brief +
				"\n" +
				JSON.stringify(specs) +
				"\nReturn only function bodies keyed by function name. Each value is JavaScript, including return statements. Keep the declared arguments." +
				feedback;
			const response = await localCompletion(
				"You are a JavaScript programmer. Write the bodies of the specified functions. Implement the input to output mappings exactly.",
				instruction,
				dir,
				signal,
				schema,
			);
			writeFileSync(join(dir, "raw-" + turn + ".json"), response.raw);
			const data = JSON.parse(response.raw);
			for (const [i, s] of specs.entries()) {
				assert.equal(typeof data[s.method], "string");
				writeFileSync(
					join(repo, scopes[i].file),
					s.signature + " {\n" + data[s.method] + "\n}\n",
				);
			}
			git(repo, "add", "--", ...scopes.map((s) => s.file));
			git(
				repo,
				"commit",
				"--allow-empty",
				"-qm",
				"Local single-agent turn " + turn,
			);
			const sha = git(repo, "rev-parse", "HEAD").trim();
			const attempt = {
				turn,
				sha,
				rawHash: sha256(response.raw),
				runtime: response.runtime,
				durationMs: response.durationMs,
				checks: [],
			};
			report.attempts.push(attempt);
			for (const s of scopes) {
				try {
					const c = await check(repo, sha, s, signal);
					attempt.checks.push({
						file: s.file,
						passed: c.passed,
						counts: c.native.counts,
						assertions: c.oracle.assertions,
					});
				} catch {
					attempt.checks.push({
						file: s.file,
						passed: false,
						error: "Module failed protected execution",
					});
				}
			}
			if (attempt.checks.every((c) => c.passed)) {
				report.sha = sha;
				writeFileSync(
					join(output, "tested.patch"),
					git(repo, "diff", base, sha),
				);
				report.independent =
					key === "subtitle"
						? await subtitleOracle(repo, sha)
						: await appChecks(
								repo,
								sha,
								JSON.parse(readFileSync(join(repo, "studio-app.json"))),
								signal,
							);
				assert.ok(
					Array.isArray(report.independent)
						? report.independent.every((c) => c.passed)
						: report.independent.passed,
				);
				report.result = "PASS";
				break;
			}
			feedback =
				"\nPrevious answer: " +
				response.raw +
				"\nObserved protected test failures: " +
				JSON.stringify(attempt.checks.filter((c) => !c.passed)).slice(0, 1400);
		}
	} catch (e) {
		report.error = e.message;
	} finally {
		report.finished = new Date().toISOString();
		writeFileSync(
			join(output, "comparison.json"),
			JSON.stringify(report, null, 2) + "\n",
		);
		console.log(key, report.result);
	}
}
