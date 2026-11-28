import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Contract } from "../src/contracts.ts";
import { git } from "../src/fixture.ts";
import { Missions } from "../src/missions.ts";
import { type Draft, loadBrief } from "../src/planner.ts";
import { run } from "../src/workbench.ts";
import { mock } from "./phase1-fixture.ts";
export function gateFixture(
	criterion = "Given a reading of 2, expect a processed value of 5.",
	approved = true,
	mode: "MOCK" | "LOCAL_QWEN" = "MOCK",
) {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-chain-"));
	const repo = join(temp.path, "metrics"),
		state = join(temp.path, "private");
	mkdirSync(repo);
	mkdirSync(state);
	const methods = ["twice", "next"],
		raw = [];
	for (const [i, method] of methods.entries()) {
		const file = `${method}.mjs`,
			test = `${method}.test.mjs`,
			cases = `${method}.cases.json`;
		writeFileSync(join(repo, file), `export const ${method} = n => n;\n`);
		writeFileSync(
			join(repo, cases),
			JSON.stringify({
				export: method,
				cases: [
					{
						name: "registered input",
						args: [i === 0 ? 2 : 4],
						expected: i === 0 ? 4 : 5,
					},
				],
			}),
		);
		writeFileSync(
			join(repo, test),
			`import test from 'node:test';import assert from 'node:assert/strict';import {${method}} from './${file}';test('registered input',()=>assert.equal(${method}(${i === 0 ? 2 : 4}),${i === 0 ? 4 : 5}));\n`,
		);
		raw.push({ id: method, file, test, cases });
	}
	git(repo, "init", "-q", "-b", "main");
	git(repo, "add", ".");
	git(repo, "commit", "-qm", "Freeze composition controls");
	const manifest = join(temp.path, "brief.json");
	writeFileSync(
		manifest,
		JSON.stringify({
			repo,
			brief: "Double a reading and increment the resulting value.",
			checks: [...raw, { kind: "integration", id: "combine", criterion }],
		}),
	);
	const brief = loadBrief(manifest, state),
		draft: Draft = {
			tasks: brief.checks.map((c) => ({
				check: c.id,
				role:
					c.id === "twice"
						? "backend"
						: c.id === "next"
							? "frontend"
							: "integration",
				goal:
					c.id === "twice"
						? "Return double the input reading for every number."
						: c.id === "next"
							? "Return one more than the input reading for every number."
							: "Check the complete two-stage reading pipeline.",
				criterion: c.criteria[0] ?? "",
				needs: c.kind === "integration" ? methods : [],
			})),
		};
	const store = new Missions(state),
		plan = store.save(brief, draft, mode, "owner-authored metrics fixture");
	if (approved) store.approve(plan.id, plan.digest, "gate-operator");
	const spec: Contract = {
		integration: "combine",
		stages: methods.map((task) => ({
			task,
			method: task,
			input: "number",
			output:
				task === "twice"
					? "Twice the input reading"
					: "The input reading incremented by one",
		})),
		cases: [
			{ name: "first input", args: [2], expected: [4, 5] },
			{ name: "second input", args: [3], expected: [6, 7] },
		],
	};
	return {
		temp,
		state,
		repo,
		store,
		plan,
		spec,
		brief,
		base: git(repo, "rev-parse", "HEAD").trim(),
		close() {
			store.close();
			temp.remove();
		},
	};
}
export async function workers(
	f: ReturnType<typeof gateFixture>,
	bad: boolean | "uncovered" = false,
) {
	const { plan, store, spec } = f,
		c =
			store.integration.current(plan.id, plan.revision) ??
			store.integration.register(
				plan.id,
				plan.digest,
				JSON.stringify(spec),
				null,
			);
	store.integration.approve(plan.id, plan.digest, c.digest);
	for (const k of f.brief.checks)
		if (k.kind === "code") {
			const lease = store.claim(plan.id, plan.digest, k.id, c.digest);
			if (!lease) throw Error("Expected fixture claim");
			const body =
				k.id === "twice"
					? "n * 2"
					: bad === "uncovered"
						? "n === 12 ? 0 : n + 1"
						: bad
							? "n === 4 ? 5 : 0"
							: "n + 1";
			const r = await run(
				f.state,
				k.scope,
				mock(`export const ${k.id} = n => ${body};\n`),
				{
					expectedScope: k.scope,
					contract: { digest: c.digest, note: "Controlled MOCK interface" },
					started: (id) => store.attach(lease, id),
				},
			);
			store.settle(lease, "REVIEW", r.head);
		}
	return c;
}
