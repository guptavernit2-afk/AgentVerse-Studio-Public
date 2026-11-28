import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../src/fixture.ts";
import type { Provider } from "../src/local-process.ts";

export const fix = "export const seconds = (ms) => ms / 1000;\n";
export function mock(source = fix): Provider {
	return {
		mode: "MOCK",
		async propose(file) {
			return {
				file,
				source,
				raw: source,
				runtime: "MOCK fixed response",
				durationMs: 0,
			};
		},
	};
}
export function example() {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-repo-test-"));
	const repo = join(temp.path, "metrics"),
		state = join(temp.path, "state");
	mkdirSync(repo);
	mkdirSync(state);
	const request = {
		repo,
		file: "seconds.mjs",
		test: "seconds.test.mjs",
		cases: "seconds.cases.json",
		bug: "Convert milliseconds to seconds",
	};
	writeFileSync(
		join(repo, request.file),
		"export const seconds = (ms) => ms;\n",
	);
	writeFileSync(
		join(repo, request.test),
		'import {test} from "node:test"; import assert from "node:assert/strict"; import {seconds} from "./seconds.mjs"; test("duration",()=>assert.equal(seconds(2500),2.5));\n',
	);
	writeFileSync(
		join(repo, request.cases),
		JSON.stringify({
			export: "seconds",
			cases: [{ name: "duration", args: [2500], expected: 2.5 }],
		}),
	);
	git(repo, "init", "-q", "-b", "main");
	git(repo, "add", ".");
	git(repo, "commit", "-qm", "Milliseconds regression");
	return { request, state, temp };
}
