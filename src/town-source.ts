import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { Delivery, releaseState } from "./release.ts";
import { changePlan, revisionInfo } from "./steering.ts";
import { Journal } from "./journal.ts";
import type { Missions } from "./missions.ts";
import { integrate } from "./integration.ts";
import { dispatch } from "./mission-runner.ts";
import { review } from "./workbench.ts";
import { git, platform } from "./fixture.ts";
import { runDirectory } from "./workspace.ts";
import type { Town, Action, TownEvent } from "./town-types.ts";
type Binding = {
	store: Missions;
	id: string;
	setup?: () => void;
	startMock?: () => Promise<void>;
	rule?: string;
};
export interface Source {
	snapshot(): Town;
	inspect(id: string): unknown;
	proof(): unknown;
	command(a: Action, digest: string, contract: string | null): void;
	control?(op: string, body: Record<string, unknown>): Promise<unknown>;
	close(): Promise<void>;
}
export function connectedMission(b: Binding): Source {
	const { store, id } = b;
	let busy = "",
		error = "",
		pending: Promise<void> | null = null;
	const ctrl = new AbortController();
	const delivery = new Delivery(store, id);
	function snapshot(): Town {
		const v = store.view(id),
			p = store.plan(id),
			events: TownEvent[] = v.history.map((h) => ({
				key: "m" + h.seq,
				kind: String(h.kind),
				role:
					p.draft.tasks.find((t) => t.check === h.task)?.role ??
					([
						"CHECKS_RECORDED",
						"GUARDIAN_REVIEWED",
						"DELIVERY_CHECKED",
					].includes(String(h.kind))
						? "guardian"
						: "captain"),
				utc: String(h.utc),
				task: String(h.task ?? ""),
			}));
		const tasks = v.tasks.map((t) => {
			let status = t.status;
			if (t.run && existsSync(join(store.root, "studio.sqlite"))) {
				const j = new Journal(store.root);
				try {
					const rec = j.read(t.run);
					if (status === "RUNNING") {
						try {
							process.kill(Number(t.pid), 0);
							status = rec.state;
						} catch {
							status = "NEEDS_ATTENTION";
						}
					}
					for (const e of rec.events)
						events.push({
							key: t.run + "." + e.seq,
							kind: e.state,
							role: t.role === "connector" ? "integration" : t.role,
							utc: e.utc,
							task: t.check,
						});
				} finally {
					j.close();
				}
			}
			const registered = p.brief.checks.find((c) => c.id === t.check);
			return {
				...(registered?.kind === "code" ? { file: registered.scope.file } : {}),
				id: t.check,
				role: t.role,
				goal: t.goal,
				criterion: t.criterion,
				status,
				reason: t.reason ?? "",
				needs: t.needs,
				sha: t.candidate,
				run: t.run,
			};
		});
		const actions: Action[] = [];
		if (!busy) {
			if (!v.approved) {
				if (!v.history.some((h) => h.kind === "PLAN_REJECTED"))
					actions.push("approve");
			} else if (!v.contract?.approved) {
				if (v.contract || b.setup || revisionInfo(v.receipt))
					actions.push("contract");
			} else if (
				tasks.some((t) => t.role !== "integration" && t.status === "PENDING") &&
				(v.mode === "LOCAL_QWEN" || b.startMock)
			)
				actions.push("start");
			else if (
				!v.integration &&
				v.handoffs.length ===
					tasks.filter((t) => t.role !== "integration").length
			)
				actions.push("integrate");
			else if (v.integration?.status === "REVIEW")
				actions.push("verify", "guardian", "delivery");
		}
		const change = revisionInfo(v.receipt);
		const code = p.brief.checks.find((c) => c.kind === "code");
		return {
			id,
			release: { ...releaseState(v), preview: delivery.preview.url },
			change: change
				? {
						from: change.from,
						task: change.task,
						instruction: change.instruction,
						impact: change.impact,
						previousTasks: store.view(id, change.from).tasks.map((t) => ({
							id: t.check,
							status: t.status,
							run: t.run,
						})),
					}
				: null,
			name: code?.kind === "code" ? basename(code.scope.repo) : "Mission",
			brief: v.brief,
			revision: v.revision,
			digest: v.digest,
			approved: v.approved,
			contract: v.contract?.digest ?? null,
			interface: v.contract?.spec ?? null,
			mode: v.mode,
			archive: false,
			actions,
			busy,
			error,
			tasks,
			events: events
				.sort(
					(a, b) => a.utc.localeCompare(b.utc) || a.key.localeCompare(b.key),
				)
				.slice(-1000),
			sha: v.integration?.tip ?? null,
		};
	}
	function ref() {
		const v = store.view(id);
		if (!v.integration?.tip || !v.contract)
			throw Error("Awaiting integrated candidate");
		return {
			id,
			plan: v.digest,
			contract: v.contract.digest,
			sha: v.integration.tip,
		};
	}
	return {
		snapshot,
		proof: () => store.proofs.report(ref()),
		inspect(key) {
			const t = store.view(id).tasks.find((t) => t.check === key);
			if (!t) throw Error("Unknown task");
			if (t.role === "integration") {
				const r = ref(),
					job = store.integration.job(r.contract);
				if (!job) throw Error("Missing integration");
				return {
					sha: r.sha,
					diff: git(
						join(runDirectory(store.root, job.token), "workspace"),
						"diff",
						job.base,
						r.sha,
						"--",
					),
					tests: job.proof?.pipeline.cases,
				};
			}
			if (!t.run || !t.candidate) return { sha: null, diff: "", tests: [] };
			const p = review(store.root, t.run);
			return {
				sha: p.verified?.revision,
				diff: p.diff,
				tests: {
					before: p.baseline?.oracle.assertions,
					after: p.verified?.oracle.assertions,
				},
			};
		},
		command(action, digest, contract) {
			const v = snapshot();
			if (
				busy ||
				v.digest !== digest ||
				v.contract !== contract ||
				!v.actions.includes(action)
			)
				throw Error("Action unavailable for this revision");
			error = "";
			busy = action;
			async function perform() {
				if (action === "approve") store.approve(id, digest, "local-owner");
				else if (action === "contract") {
					const info = revisionInfo(store.view(id).receipt);
					if (!v.contract && info)
						store.integration.register(
							id,
							digest,
							JSON.stringify(info.spec),
							null,
						);
					else if (!v.contract) b.setup?.();
					else store.integration.approve(id, digest, v.contract);
				} else if (action === "start") {
					if (v.mode === "MOCK") await b.startMock?.();
					else await dispatch(store, id, digest, ctrl.signal);
				} else if (action === "integrate") {
					if (!contract) throw Error("Missing contract");
					await integrate(store, id, digest, contract, ctrl.signal);
				} else {
					const r = ref();
					if (action === "verify") {
						const info = revisionInfo(store.view(id).receipt);
						const rule = info ? JSON.stringify(info.rule) : b.rule;
						if (rule) store.proofs.register(r, rule);
						const result = await store.proofs.verify(r, ctrl.signal);
						store.recordProofEvent(
							id,
							digest,
							"CHECKS_RECORDED",
							String(result.artifact),
						);
					} else if (action === "guardian") {
						const result = await store.proofs.review(r, ctrl.signal);
						store.recordProofEvent(
							id,
							digest,
							"GUARDIAN_REVIEWED",
							String(result.artifact),
						);
					} else {
						const result = await store.proofs.delivery(r, ctrl.signal);
						store.recordProofEvent(
							id,
							digest,
							"DELIVERY_CHECKED",
							result.finalCheck.artifact,
						);
					}
				}
			}
			pending = perform()
				.catch((e) => {
					if (store.plan(id).digest === digest)
						error = String(e.message).slice(0, 300);
				})
				.finally(() => {
					busy = "";
					pending = null;
				});
		},
		async control(op, body) {
			const v = store.view(id);
			if (
				body.digest !== v.digest ||
				body.contract !== (v.contract?.digest ?? null) ||
				body.sha !== (v.integration?.tip ?? null) ||
				body.artifact !== releaseState(v).artifact
			)
				throw Error("Stale mission action");
			if (op === "stop-preview") {
				await delivery.preview.stop();
				return { stopped: true };
			}
			if (op === "impact" || op === "revise") {
				if (busy && !["start", "start-one"].includes(busy))
					throw Error("Wait for the current operation");
				const { plan, change, signature } = changePlan(
					store,
					id,
					v.digest,
					body.change,
				);
				if (op === "impact")
					return {
						signature,
						...change.impact,
						prior: v.revision,
						next: v.revision + 1,
					};
				if (signature !== body.signature)
					throw Error("Review the current impact before proposing a revision");
				const next = store.save(
					plan.brief,
					plan.draft,
					plan.mode,
					JSON.stringify(change),
					8,
					{ id, digest: v.digest },
				);
				error = "";
				await delivery.preview.stop();
				return next;
			}
			if (op === "cancel") {
				const task = v.tasks.find(
					(t) => t.check === body.task && t.role !== "integration",
				);
				if (!task || !["PENDING", "RUNNING"].includes(task.status))
					throw Error("Task is not cancellable");
				store.cancel(id, v.revision, task.check);
				return { requested: true };
			}
			if (busy) throw Error("Another operation is running");
			if (op === "reject-plan") {
				store.rejectPlan(id, v.digest);
				return { rejected: true };
			}
			if (op === "retry") {
				store.retry(id, v.digest, String(body.task));
				error = "";
				return { ready: true };
			}
			if (op === "start-one") {
				const task = v.tasks.find(
					(t) => t.check === body.task && t.role !== "integration",
				);
				if (!task?.ready || v.mode !== "LOCAL_QWEN" || !v.contract?.approved)
					throw Error("Approved eligible coding task required");
				busy = op;
				error = "";
				pending = dispatch(store, id, v.digest, ctrl.signal, task.check)
					.then(() => {})
					.catch((e) => {
						if (store.plan(id).digest === v.digest) error = String(e.message);
					})
					.finally(() => {
						busy = "";
						pending = null;
					});
				return { started: true };
			}
			if (
				![
					"preview",
					"accept",
					"reject",
					"restore",
					"export",
					"results",
				].includes(op)
			)
				throw Error("Unknown workbench action");
			if (op === "results") {
				const r = ref();
				return store.proofs.finalReceipt(r, String(body.artifact)).evidence
					.proof;
			}
			busy = op;
			error = "";
			const operation = delivery.perform(
				op,
				v.digest,
				String(body.sha),
				String(body.artifact),
				ctrl.signal,
			);
			pending = operation.then(
				() => {},
				() => {},
			);
			try {
				return await operation;
			} finally {
				busy = "";
				pending = null;
			}
		},
		async close() {
			ctrl.abort();
			await delivery.preview.stop();
			await pending;
			store.close();
		},
	};
}
export function archive(): Source {
	const read = (path: string) =>
		JSON.parse(
			readFileSync(join(platform, "docs/phases/evidence", path), "utf8"),
		);
	const run = read("phase3/local-replay.json").live,
		report = read("phase4/parcel-proof.json").reviewed;
	if (run.sha !== report.sha || run.id !== report.mission)
		throw Error("Recorded mission mismatch");
	const tasks: Town["tasks"] = report.criteria.map(
		(c: (typeof report.criteria)[number]) => ({
			id: c.id,
			role: c.role,
			goal: c.requirement,
			criterion: c.criterion,
			status: "INTEGRATED",
			reason: "",
			needs:
				c.role === "integration"
					? run.members.map((m: { task: string }) => m.task)
					: [],
			sha: c.workerCommit ?? c.commit,
			run: c.workerRun,
		}),
	);
	const town: Town = {
		id: run.id,
		name: "Parcel desk",
		brief: read("phase2/local-replay.json").live.brief,
		revision: report.revision,
		digest: report.plan,
		contract: report.contract,
		mode: "LOCAL_QWEN",
		archive: true,
		approved: true,
		actions: [],
		busy: "",
		error: "",
		sha: run.sha,
		tasks,
		events: run.workerEvents.map(
			(e: { task: string; utc: string; kind: string }, i: number) => ({
				...e,
				key: "r" + i,
				role: tasks.find((t) => t.id === e.task)?.role ?? "integration",
			}),
		),
	};
	return {
		snapshot: () => town,
		proof: () => report,
		inspect(id) {
			const task = tasks.find((t) => t.id === id);
			if (!task) throw Error("Unknown task");
			const file = run.members.find(
				(m: { task: string }) => m.task === id,
			)?.file;
			return {
				sha: task.sha,
				diff: !file
					? run.diff
					: run.diff
							.split(/(?=^diff --git )/m)
							.find((s: string) => s.startsWith("diff --git a/" + file + " ")),
				tests: report.criteria.find((c: { id: string }) => c.id === id)?.check,
			};
		},
		command() {
			throw Error("Recorded mission is read-only");
		},
		async close() {},
	};
}
