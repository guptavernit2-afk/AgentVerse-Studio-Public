import {
	freshStamp,
	openIdea,
	planIdea,
	reviseIdea,
	reviseFormIdea,
} from "./idea-store.ts";
import { parseApp } from "./http-app.ts";
import { randomUUID } from "node:crypto";
import {
	existsSync,
	opendirSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	resolve,
	relative,
	sep,
} from "node:path";
import { isDeepStrictEqual } from "node:util";
import { suite } from "./check.ts";
import { parseContract, type Contract } from "./contracts.ts";
import { prepare } from "./mission-runner.ts";
import { Missions } from "./missions.ts";
import { parseBrief } from "./planner.ts";
import { connectedMission } from "./town-source.ts";
import { directory, inspectProjectRepository, snapshot } from "./workspace.ts";

export const projectState = () =>
	process.env.STUDIO_PROJECT_STATE ??
	join(
		process.env.LOCALAPPDATA ?? join(homedir(), ".local", "share"),
		"AgentVerseStudio",
		"projects",
	);
function localRepo(value: unknown) {
	if (
		typeof value !== "string" ||
		value.length > 512 ||
		/^[\\/]{2}/.test(value) ||
		Array.from(value).some((c) => c.charCodeAt(0) < 32)
	)
		throw Error("Enter a local Git repository folder");
	return value;
}
export function discover(path: unknown, state: string) {
	const inspected = inspectProjectRepository(localRepo(path), state);
	const { repo, branch, base, files } = inspected;
	const stamp = freshStamp(inspected);
	if (stamp)
		return {
			kind: "idea" as const,
			repo,
			name: basename(repo),
			branch,
			base,
			stamp,
			modules: [],
			app: undefined,
		};
	if (!base) throw Error("Fresh repository must have no source files");
	const modules = files
		.filter((f) => f.endsWith(".mjs") && !/\.(test|spec)\.mjs$/.test(f))
		.flatMap((file) => {
			const prefix = file.slice(0, -4),
				test = prefix + ".test.mjs",
				cases = prefix + ".cases.json";
			if (!files.includes(test) || !files.includes(cases)) return [];
			const examples = suite(snapshot(repo, base, cases));
			return [
				{
					file,
					test,
					cases,
					method: examples.export,
					count: examples.cases.length,
				},
			];
		});
	if (!modules.length)
		throw Error(
			"No protected checks found. Commit a module with matching .mjs, .test.mjs and .cases.json file names.",
		);
	const app = files.includes("studio-app.json")
		? parseApp(snapshot(repo, base, "studio-app.json"), files)
		: undefined;
	return {
		kind: "repair" as const,
		repo,
		name: basename(repo),
		branch,
		base,
		modules,
		...(app ? { app } : {}),
	};
}
export function projectInputs(state: string, body: Record<string, unknown>) {
	const found = discover(body.repo, state);
	if (found.kind !== "repair")
		throw Error("Use the idea planner for a fresh repository");
	if (found.base !== body.base)
		throw Error("Repository changed. Inspect its checks again.");
	if (
		!Array.isArray(body.files) ||
		!body.files.length ||
		body.files.length > 7 ||
		new Set(body.files).size !== body.files.length
	)
		throw Error("Select one to seven different modules in execution order.");
	const modules = body.files.map((file: unknown, i: number) => {
		const m = found.modules.find((m) => m.file === file);
		if (!m) throw Error("Unknown protected module");
		const id = m.method
			.replace(/([a-z])([A-Z])/g, "$1-$2")
			.toLowerCase()
			.replace(/[^a-z0-9-]/g, "-")
			.slice(0, 28);
		return {
			...m,
			id: "stage-" + (i + 1) + "-" + id,
			suite: suite(snapshot(found.repo, found.base, m.cases)),
		};
	});
	const cases: Contract["cases"] = [];
	for (const first of modules[0]?.suite.cases ?? []) {
		const expected: unknown[] = [first.expected];
		for (const next of modules.slice(1)) {
			const matches = next.suite.cases.filter((c) =>
				isDeepStrictEqual(c.args, [expected.at(-1)]),
			);
			const match = matches[0];
			if (!match) break;
			if (matches.some((c) => !isDeepStrictEqual(c.expected, match.expected)))
				throw Error("Protected examples disagree about the same input.");
			expected.push(match.expected);
		}
		if (expected.length === modules.length)
			cases.push({
				name: first.name.slice(0, 94) + " #" + (cases.length + 1),
				args: first.args,
				expected,
			});
		if (cases.length === 32) break;
	}
	const sample = cases[0];
	if (!sample)
		throw Error(
			"No protected example connects these modules in this order. Reorder the stages or register a shared example.",
		);

	const criterion =
		"Given pipeline inputs " +
		JSON.stringify(sample.args) +
		", expect the stage outputs " +
		JSON.stringify(sample.expected) +
		".";
	const brief = parseBrief(
		{
			repo: found.repo,
			brief: body.task,
			checks: [
				...modules.map(({ id, file, test, cases }) => ({
					id,
					file,
					test,
					cases,
				})),
				{ id: "handoff", kind: "integration", criterion },
			],
		},
		state,
	);
	if (
		brief.checks.some((c) => c.kind === "code" && c.scope.base !== found.base)
	)
		throw Error("Repository changed during enrollment.");
	const app = found.app;
	if (app) {
		if (
			!modules.some((m) => m.file === app.connector) ||
			modules.some((m) => !app.files.includes(m.file))
		)
			throw Error("Include the registered connector and app modules");
		brief.app = app;
	}
	const spec: Contract = {
		integration: "handoff",
		stages: modules.map((m, i) => ({
			task: m.id,
			method: m.method,
			input: i
				? "Output of " + modules[i - 1]?.method
				: "Arguments from protected examples",
			output: (
				"Examples: " +
				JSON.stringify(
					m.suite.cases.slice(0, 3).map((c) => [c.args, c.expected]),
				)
			).slice(0, 200),
		})),
		cases,
	};
	return {
		brief,
		spec,
		rule: { criterion, args: sample.args, expected: sample.expected },
	};
}
export function folders(value: unknown) {
	const path = localRepo(value === "" ? homedir() : value);
	if (!isAbsolute(path)) throw Error("Enter an absolute local folder path");
	const current = directory(path),
		parent = dirname(current);
	const entries: { name: string; path: string }[] = [];
	const dir = opendirSync(current);
	let more = false;
	try {
		for (let entry = dir.readSync(); entry; entry = dir.readSync()) {
			if (
				!entry.isDirectory() ||
				entry.isSymbolicLink() ||
				entry.name.startsWith(".")
			)
				continue;
			if (entries.length === 150) {
				more = true;
				break;
			}
			entries.push({ name: entry.name, path: join(current, entry.name) });
		}
	} finally {
		dir.closeSync();
	}
	return {
		current,
		parent: parent === current ? null : parent,
		git: existsSync(join(current, ".git")),
		more,
		entries: entries.sort((a, b) => a.name.localeCompare(b.name)),
	};
}
export class Projects {
	readonly state: string;
	constructor(state = projectState()) {
		this.state = state;
	}
	inspect(repo: unknown) {
		this.init(repo);
		return discover(repo, this.state);
	}
	private init(value: unknown) {
		const path = localRepo(value);
		if (!isAbsolute(path)) throw Error("Choose an absolute repository folder");
		const repo = directory(path);
		const delta = relative(repo, resolve(this.state));
		if (
			!delta ||
			(!isAbsolute(delta) && delta !== ".." && !delta.startsWith(".." + sep))
		)
			throw Error("State must be outside the project");
		let parent = resolve(this.state);
		while (!existsSync(parent)) {
			const next = dirname(parent);
			if (next === parent) throw Error("State volume is unavailable");
			parent = next;
		}
		directory(parent);
		mkdirSync(this.state, { recursive: true, mode: 0o700 });
	}
	resume() {
		const file = join(this.state, "current-project");
		return existsSync(file)
			? this.open(readFileSync(file, "utf8").trim())
			: null;
	}
	private open(id: string) {
		if (/^idea:[a-f0-9-]{36}$/.test(id))
			return openIdea(this.state, id.slice(5));
		if (!/^[a-f0-9-]{36}$/.test(id))
			throw Error("Invalid saved mission reference");
		const { spec, rule } = JSON.parse(
			readFileSync(join(this.state, id + ".project.json"), "utf8"),
		);
		const store = new Missions(this.state);
		return connectedMission({
			store,
			id,
			rule: JSON.stringify(rule),
			setup() {
				const p = store.plan(id);
				store.integration.register(id, p.digest, JSON.stringify(spec), null);
			},
		});
	}
	async plan(body: Record<string, unknown>, signal: AbortSignal) {
		this.init(body.repo);
		const { brief, spec, rule } = projectInputs(this.state, body);
		const plan = await prepare(this.state, brief, 8, undefined, signal);
		const store = new Missions(this.state);
		try {
			parseContract(JSON.stringify(spec), store.plan(plan.id));
		} finally {
			store.close();
		}
		const path = join(this.state, plan.id + ".project.json");
		writeFileSync(path, JSON.stringify({ spec, rule }), {
			flag: "wx",
			mode: 0o600,
		});
		return this.select(plan.id);
	}
	async revise(
		id: string,
		digest: string,
		request: Record<string, unknown>,
		signal = AbortSignal.timeout(300000),
	) {
		const current = "idea:" + id;
		if (
			readFileSync(join(this.state, "current-project"), "utf8").trim() !==
			current
		)
			throw Error("Project changed");
		if ("task" in request)
			await reviseFormIdea(this.state, id, digest, request.task, signal);
		else
			reviseIdea(
				this.state,
				id,
				digest,
				request.records,
				request.file,
				request.goal,
			);
		return this.open(current);
	}
	async idea(body: Record<string, unknown>, signal: AbortSignal) {
		this.init(body.repo);
		const id = await planIdea(
			this.state,
			directory(localRepo(body.repo)),
			body.stamp,
			body.task,
			signal,
			body.profile === "form",
		);
		return this.select("idea:" + id);
	}
	private async select(id: string) {
		const next = this.open(id);
		try {
			const temp = join(this.state, "current-" + randomUUID());
			writeFileSync(temp, id, { flag: "wx", mode: 0o600 });
			renameSync(temp, join(this.state, "current-project"));
		} catch (e) {
			await next.close();
			throw e;
		}
		return next;
	}
}
