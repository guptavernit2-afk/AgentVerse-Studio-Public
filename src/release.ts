import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { deliveryZip } from "./delivery-zip.ts";
import { join } from "node:path";
import { codeScopes, mergedChecks, runPipeline } from "./contracts.ts";
import { git, sha256 } from "./fixture.ts";
import type { Missions } from "./missions.ts";
import { AppPreview } from "./http-app.ts";
import { Preview } from "./preview.ts";
import { runDirectory } from "./workspace.ts";
type View = ReturnType<Missions["view"]>;
export function releaseState(v: View) {
	const checked = v.history.findLastIndex(
		(h) => h.kind === "CHECKS_RECORDED" || h.kind === "GUARDIAN_REVIEWED",
	);
	const tail = v.history.slice(checked + 1),
		final = tail.findLast((h) => h.kind === "DELIVERY_CHECKED")?.detail;
	const decision = tail.findLast(
		(h) =>
			h.detail === final &&
			(h.kind === "RELEASE_APPROVED" || h.kind === "RELEASE_REJECTED"),
	)?.kind;
	const restore = tail.findLast(
		(h) =>
			h.kind === "RESTORE_CHECKED" &&
			JSON.parse(String(h.detail)).artifact === final,
	);
	return {
		artifact: typeof final === "string" ? final : null,
		decision:
			decision === "RELEASE_APPROVED"
				? "approved"
				: decision === "RELEASE_REJECTED"
					? "rejected"
					: "pending",
		restored: restore ? JSON.parse(String(restore.detail)) : null,
	};
}
export class Delivery {
	private readonly pipelinePreview = new Preview();
	private readonly httpPreview = new AppPreview();
	get preview() {
		return {
			url: this.httpPreview.url ?? this.pipelinePreview.url,
			stop: async () => {
				await Promise.all([
					this.pipelinePreview.stop(),
					this.httpPreview.stop(),
				]);
			},
		};
	}
	private store: Missions;
	private id: string;
	constructor(store: Missions, id: string) {
		this.store = store;
		this.id = id;
	}
	async perform(
		op: string,
		digest: string,
		sha: string,
		artifact: string,
		signal: AbortSignal,
	) {
		const store = this.store,
			id = this.id;
		const current = () => {
			const v = store.view(id),
				state = releaseState(v);
			if (
				!v.approved ||
				v.digest !== digest ||
				!v.contract?.approved ||
				!v.integration?.tip ||
				v.integration.tip !== sha ||
				!artifact ||
				state.artifact !== artifact
			)
				throw Error("Current final check and exact candidate required");
			return {
				v,
				state,
				contract: v.contract,
				workspace: v.integration.workspace,
			};
		};
		const { contract, workspace, state } = current(),
			ref = { id, plan: digest, contract: contract.digest, sha },
			plan = store.plan(id);
		const { report, evidence } = store.proofs.finalReceipt(ref, artifact),
			work = join(runDirectory(store.root, workspace), "workspace"),
			scopes = codeScopes(plan);
		if (op === "accept" || op === "reject") {
			store.releaseEvent(
				id,
				digest,
				op === "accept" ? "RELEASE_APPROVED" : "RELEASE_REJECTED",
				artifact,
			);
			if (op === "reject") await this.preview.stop();
			return { decision: op };
		}
		if (state.decision === "rejected")
			throw Error("Owner rejected this delivery");
		if (op === "preview") {
			const initial = contract.spec.cases[0];
			if (!initial) throw Error("No preview example");
			const valid = () => {
				try {
					return (
						current().state.decision !== "rejected" &&
						!!store.proofs.finalReceipt(ref, artifact)
					);
				} catch {
					return false;
				}
			};
			if (plan.brief.app)
				return {
					url: await this.httpPreview.start(
						work,
						sha,
						plan.brief.app,
						() => {
							try {
								return current().state.decision !== "rejected";
							} catch {
								return false;
							}
						},
						signal,
					),
				};
			const url = await this.pipelinePreview.start(
				sha,
				initial.args,
				async (args, s) => {
					const result = await runPipeline(
						work,
						sha,
						contract.spec,
						scopes,
						AbortSignal.any([signal, s]),
						[args],
					);
					return result.traces[0] ?? [];
				},
				valid,
			);
			return { url };
		}
		if (state.decision !== "approved")
			throw Error("Approve this delivery before exporting or restoring");
		if (op === "export") {
			const files = git(work, "ls-tree", "-rlz", sha)
				.split("\0")
				.filter(Boolean);
			let total = 0;
			for (const file of files) {
				const [meta, path] = file.split("\t");
				if (
					!meta ||
					!path ||
					/^AGENTVERSE-(DELIVERY\.json|README\.txt)$/i.test(path)
				)
					throw Error("Reserved export name");
				total += Number(meta.trim().split(/\s+/).at(-1));
			}
			if (!Number.isSafeInteger(total) || total > 32 * 1024 * 1024)
				throw Error("Export exceeds 32 MiB");
			const manifest = {
				schema: 1,
				revision: plan.revision,
				sha,
				base: report.base,
				requirements: plan.draft.tasks,
				...(plan.brief.app ? { application: plan.brief.app } : {}),
				contract: contract.spec,
				ownerApproval: artifact,
				report,
				finalVerification: evidence,
			};
			return deliveryZip(
				work,
				sha,
				manifest,
				(plan.brief.app
					? "Start the app with Node 26.13.1: node server.mjs (PORT and STUDIO_DATA select the listener and storage).\n"
					: "") +
					"AgentVerse Studio local delivery\nCandidate " +
					sha +
					"\nRun with Node.js using node --test followed by the registered test files:\n" +
					scopes.map((s) => s.scope.test).join("\n") +
					"\nThe JSON report contains the pipeline, protected examples and independent verifier results. Source license files are included as tracked; no additional license is granted. Coverage applies to registered behavior.\n",
			);
		}
		if (op !== "restore") throw Error("Unknown delivery action");
		const token = randomUUID(),
			dir = runDirectory(store.root, token, true),
			clone = join(dir, "candidate");
		git(
			dir,
			"clone",
			"--quiet",
			"--local",
			"--no-hardlinks",
			"--no-checkout",
			"--",
			work,
			clone,
		);
		git(clone, "remote", "remove", "origin");
		git(clone, "switch", "-c", "studio-restored", sha);
		git(
			clone,
			"commit",
			"--allow-empty",
			"-qm",
			"Restore verified checkpoint " + token,
		);
		const restored = git(clone, "rev-parse", "HEAD").trim();
		if (
			restored === sha ||
			git(clone, "rev-parse", restored + "^{tree}") !==
				git(work, "rev-parse", sha + "^{tree}")
		)
			throw Error("Restored candidate differs from checkpoint");
		const spec = structuredClone(contract.spec);
		const exact = evidence.proof.pipeline.cases.at(-1);
		if (exact && !spec.cases.some((c) => c.name === exact.name))
			spec.cases.push({
				name: exact.name,
				args: exact.args,
				expected: exact.expected,
			});
		const checks = await mergedChecks(
			clone,
			restored,
			{ ...contract, spec },
			plan,
			signal,
		);
		if (!checks.passed || current().state.decision !== "approved")
			throw Error("Restored candidate failed re-verification or lost approval");
		store.proofs.finalReceipt(ref, artifact);
		writeFileSync(join(dir, "restore.json"), JSON.stringify(checks));
		const result = {
			artifact,
			from: sha,
			sha: restored,
			workspace: token,
			tests: checks.components.map((c) => ({
				task: c.task,
				counts: c.proof.native.counts,
			})),
			pipeline: checks.pipeline.cases.length,
			receipt: sha256(JSON.stringify(checks)),
		};
		store.releaseEvent(id, digest, "RESTORE_CHECKED", JSON.stringify(result));
		return result;
	}
}
