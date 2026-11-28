import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "./fixture.ts";
import { suite } from "./check.ts";
import { snapshot } from "./workspace.ts";
import { contractCoder, qwen } from "./local-process.ts";
import { type Claim, Missions } from "./missions.ts";
import {
	type Brief,
	localPlanner,
	type Observation,
	propose,
} from "./planner.ts";
import { run } from "./workbench.ts";
export async function prepare(
	state: string,
	brief: Brief,
	budget: number,
	prior?: { id: string; digest: string },
	signal?: AbortSignal,
) {
	const store = new Missions(state);
	try {
		const dir = join(state, `planning-${randomUUID()}`);
		mkdirSync(dir, { mode: 0o700 });
		const observations: (Observation & {
			instruction: string;
			error?: string;
		})[] = [];
		const draft = await propose(
			brief,
			dir,
			localPlanner,
			signal
				? AbortSignal.any([signal, AbortSignal.timeout(375000)])
				: AbortSignal.timeout(375000),
			(entry) => {
				observations.push(entry);
				writeFileSync(
					join(dir, `attempt-${observations.length}.json`),
					JSON.stringify(entry),
					{ flag: "wx", mode: 0o600 },
				);
			},
		);
		const receipt = JSON.stringify({
			dir,
			attempts: observations.map((o) => ({
				runtime: o.runtime,
				rawSha256: sha256(o.raw),
				promptSha256: sha256(o.instruction),
				ms: o.durationMs,
				error: o.error ?? null,
			})),
		});
		return store.save(brief, draft, "LOCAL_QWEN", receipt, budget, prior);
	} finally {
		store.close();
	}
}
async function execute(store: Missions, c: Claim, signal: AbortSignal) {
	const p = store.plan(c.id, c.rev),
		task = p.draft.tasks.find((t) => t.check === c.task),
		registered = p.brief.checks.find((k) => k.id === c.task);
	if (
		!task ||
		!registered ||
		registered.kind !== "code" ||
		p.mode !== "LOCAL_QWEN"
	)
		throw new Error("Invalid coding dispatch");
	const ctrl = new AbortController();
	const timer = setInterval(() => {
		try {
			if (store.status(c) !== "RUNNING") ctrl.abort();
		} catch {
			ctrl.abort();
		}
	}, 100);
	const combined = AbortSignal.any([ctrl.signal, signal]);
	try {
		const contract = store.integration.current(c.id, c.rev);
		const stage = contract?.spec.stages.find((s) => s.task === c.task);
		const receipt = store.view(c.id).receipt;
		const repair = receipt.startsWith('{"proofRepair":')
			? JSON.parse(receipt)
			: null;
		const examples = p.brief.app
			? [
					...suite(
						snapshot(
							registered.scope.repo,
							registered.scope.base,
							registered.scope.cases,
						),
					).cases,
					...(registered.scope.additionalCases
						? suite(registered.scope.additionalCases).cases
						: []),
				].slice(0, 6)
			: [];
		const bug = [
			stage
				? `Implement only the assigned export ${stage.method}. Its arguments already contain the output of any previous stage.`
				: p.brief.brief,
			...(task.role === "connector"
				? [
						"You are the Connector. Wire the approved frontend and backend contracts. Verified handoffs: " +
							store
								.view(c.id)
								.handoffs.map((h) => String(h.task) + " " + String(h.sha))
								.join(", "),
					]
				: []),

			task.goal,
			task.criterion,
			...examples.map(
				(c) =>
					stage?.method +
					"(" +
					c.args.map((x) => JSON.stringify(x)).join(", ") +
					") must return exactly " +
					JSON.stringify(c.expected),
			),
			...(repair
				? [
						`Previous candidate ${repair.from} failed review. Repair these behaviors: ${repair.failed.join(" ")} ${repair.finding ?? ""}`,
					]
				: []),
		]
			.join("\n")
			.slice(0, 1200);
		const result = await run(store.root, { ...registered.scope, bug }, qwen, {
			expectedScope: registered.scope,
			...(p.brief.app
				? {
						contractRetry: {
							provider: contractCoder,
							fromStart: store
								.view(c.id)
								.history.some((e) => e.task === c.task && e.kind === "FAILED"),
						},
					}
				: {}),
			...(contract && stage
				? {
						contract: {
							digest: contract.digest,
							note: `Approved interface v${contract.version}: export ${stage.method}. Input: ${stage.input}. Output: ${stage.output}. Only your registered source is writable.`,
						},
					}
				: {}),
			signal: combined,
			started: (id) => store.attach(c, id),
		});
		store.settle(c, "REVIEW", result.head);
	} catch (e) {
		store.settle(
			c,
			combined.aborted ? "CANCELLED" : "FAILED",
			e instanceof Error ? e.message.slice(0, 1500) : String(e),
		);
		throw e;
	} finally {
		clearInterval(timer);
	}
}
export async function dispatch(
	store: Missions,
	id: string,
	digest: string,
	signal: AbortSignal,
	only?: string,
) {
	if (store.plan(id).mode !== "LOCAL_QWEN")
		throw new Error("Live dispatcher requires a local model plan");
	if (!store.view(id).approved || store.plan(id).digest !== digest)
		throw new Error("Current approval required");
	const tasks = store.view(id).tasks;
	const plan = store.plan(id);
	const contract = store.integration.current(id, plan.revision);
	if (tasks.some((t) => t.role === "integration") && !contract?.approved)
		throw new Error("Approve the shared interface contract before dispatch");
	if (only && !tasks.some((t) => t.check === only))
		throw new Error("Unknown task");
	async function next() {
		for (const t of tasks) {
			signal.throwIfAborted();
			if ((only && only !== t.check) || (!only && t.role === "connector"))
				continue;
			const claim = store.claim(id, digest, t.check, contract?.digest);
			if (claim) await execute(store, claim, signal);
		}
	}
	const jobs = await Promise.allSettled([next(), next()]);
	for (const result of jobs)
		if (result.status === "rejected") throw result.reason;
	if (!only) {
		const connector = tasks.find((t) => t.role === "connector");
		if (connector) {
			const c = store.claim(id, digest, connector.check, contract?.digest);
			if (c) await execute(store, c, signal);
		}
	}
	return store.view(id);
}
