import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { assertSeparateRoots, platform } from "../src/fixture.ts";
import { Journal } from "../src/journal.ts";
import { qwen } from "../src/local-process.ts";
import { review, run } from "../src/workbench.ts";
import { directory } from "../src/workspace.ts";

const [command, ...args] = process.argv.slice(2);
const { values } = parseArgs({
	args,
	options: {
		state: { type: "string" },
		repo: { type: "string" },
		file: { type: "string" },
		test: { type: "string" },
		cases: { type: "string" },
		"additional-cases": { type: "string" },
		bug: { type: "string" },
		id: { type: "string" },
		out: { type: "string" },
	},
});
function required(key: keyof typeof values) {
	const value = values[key];
	if (!value) throw new Error(`Missing --${key}`);
	return value;
}
try {
	const state = directory(resolve(required("state")));
	assertSeparateRoots(state, platform);
	if (command !== "run" && !existsSync(join(state, "studio.sqlite")))
		throw new Error("No workbench journal in this directory");
	if (command === "run") {
		const ctrl = new AbortController();
		process.once("SIGINT", () => ctrl.abort());
		process.once("SIGTERM", () => ctrl.abort());
		const extra = values["additional-cases"];
		if (extra && (!lstatSync(extra).isFile() || lstatSync(extra).size > 16384))
			throw new Error("Expected a bounded local supplemental suite");
		const result = await run(
			state,
			{
				repo: required("repo"),
				file: required("file"),
				test: required("test"),
				cases: required("cases"),
				...(extra ? { additionalCases: readFileSync(extra, "utf8") } : {}),
				bug: required("bug"),
			},
			qwen,
			{ signal: ctrl.signal, started: (id) => console.error(`Run ${id}`) },
		);
		console.log(JSON.stringify(result, null, 2));
	} else if (command === "review" || command === "export") {
		const view = review(state, required("id"));
		if (command === "review") console.log(JSON.stringify(view, null, 2));
		else {
			if (view.record.state !== "REVIEW" || !view.diff)
				throw new Error("No reviewable diff");
			writeFileSync(resolve(required("out")), view.diff, { flag: "wx" });
		}
	} else if (
		command === "cancel" ||
		command === "recover" ||
		command === "reject"
	) {
		const id = required("id"),
			journal = new Journal(state);
		try {
			if (command === "cancel") journal.cancel(id);
			else if (command === "reject") journal.move(id, "REVIEW", "REJECTED");
			else journal.recover(id);
			console.log(JSON.stringify({ id, state: journal.read(id).state }));
		} finally {
			journal.close();
		}
	} else throw new Error("Use run, review, export, reject, cancel or recover");
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
