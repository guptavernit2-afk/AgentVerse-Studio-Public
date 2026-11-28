import { lstatSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { integrate, reconcile, summary } from "../src/integration.ts";
import { dispatch, prepare } from "../src/mission-runner.ts";
import { Missions } from "../src/missions.ts";
import { loadBrief } from "../src/planner.ts";
import { directory } from "../src/workspace.ts";

const [command, ...args] = process.argv.slice(2);
const { values } = parseArgs({
	args,
	options: {
		state: { type: "string" },
		brief: { type: "string" },
		id: { type: "string" },
		digest: { type: "string" },
		task: { type: "string" },
		revision: { type: "string" },
		budget: { type: "string" },
		file: { type: "string" },
		contract: { type: "string" },
		adopt: { type: "boolean" },
		sha: { type: "string" },
		artifact: { type: "string" },
		observation: { type: "string" },
	},
});
function need(key: keyof typeof values) {
	const x = values[key];
	if (typeof x !== "string" || !x) throw new Error(`Missing --${key}`);
	return x;
}
try {
	const state = directory(need("state"));
	if (command === "plan" || command === "revise") {
		const brief = loadBrief(need("brief"), state);
		const result = await prepare(
			state,
			brief,
			Number(values.budget ?? 8),
			command === "revise"
				? { id: need("id"), digest: need("digest") }
				: undefined,
		);
		console.log(JSON.stringify(result, null, 2));
	} else {
		const store = new Missions(state);
		try {
			const id = need("id");
			if (
				[
					"proof-artifact",
					"repair-plan",
					"proof-rule",
					"proof-check",
					"proof-report",
					"guardian",
					"observe",
					"delivery-check",
				].includes(command ?? "")
			) {
				const r = {
						id,
						plan: need("digest"),
						contract: need("contract"),
						sha: command === "proof-rule" ? "" : need("sha"),
					},
					desk = store.proofs,
					signal = AbortSignal.timeout(240000);
				let result: unknown;
				switch (command) {
					case "proof-artifact":
						result = desk.inspect(r, need("artifact"));
						break;
					case "repair-plan":
						result = desk.repairRevision(r);
						break;
					case "proof-rule": {
						const path = need("file"),
							stat = lstatSync(path);
						if (!stat.isFile() || stat.size > 12000)
							throw Error("Invalid rule file");
						desk.register(r, readFileSync(path, "utf8"));
						result = { contract: r.contract, registered: true };
						break;
					}
					case "proof-check":
						result = await desk.verify(r, signal);
						break;
					case "guardian":
						result = await desk.review(r, signal);
						break;
					case "observe":
						desk.observe(r, need("artifact"), need("observation"));
						break;
					case "delivery-check":
						result = await desk.delivery(r, signal);
						break;
				}
				console.log(JSON.stringify(result ?? desk.report(r), null, 2));
			} else if (command === "contract") {
				const file = need("file"),
					stat = lstatSync(file);
				if (!stat.isFile() || stat.size > 16384)
					throw Error("Expected bounded contract file");
				store.integration.register(
					id,
					need("digest"),
					readFileSync(file, "utf8"),
					values.contract ?? null,
					values.adopt === true,
				);
			} else if (command === "approve-contract")
				store.integration.approve(id, need("digest"), need("contract"));
			else if (command === "integrate" || command === "reconcile") {
				const digest = need("digest"),
					contract = need("contract");
				const job =
					command === "integrate"
						? await integrate(
								store,
								id,
								digest,
								contract,
								AbortSignal.timeout(180000),
							)
						: reconcile(store, id, digest, contract);
				console.log(JSON.stringify(summary(job), null, 2));
			} else if (command === "approve")
				store.approve(id, need("digest"), "local-owner");
			else if (command === "start") {
				const controller = new AbortController();
				process.once("SIGINT", () => controller.abort());
				process.once("SIGTERM", () => controller.abort());
				await dispatch(
					store,
					id,
					need("digest"),
					controller.signal,
					values.task,
				);
			} else if (command === "cancel")
				store.cancel(id, Number(need("revision")), need("task"));
			else if (command === "recover") store.recover(id);
			else if (command !== "show")
				throw new Error(
					"Use plan, revise, show, approve, contract, approve-contract, start, cancel, recover, integrate or reconcile",
				);
			if (
				![
					"integrate",
					"reconcile",
					"proof-artifact",
					"repair-plan",
					"proof-rule",
					"proof-check",
					"proof-report",
					"guardian",
					"observe",
					"delivery-check",
				].includes(command ?? "")
			)
				console.log(
					JSON.stringify(
						store.view(
							id,
							values.revision ? Number(values.revision) : undefined,
						),
						null,
						2,
					),
				);
		} finally {
			store.close();
		}
	}
} catch (e) {
	console.error(e instanceof Error ? e.message : String(e));
	process.exitCode = 1;
}
