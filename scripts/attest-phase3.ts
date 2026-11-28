import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	checkPipeline,
	codeScopes,
	mergedChecks,
	parseContract,
} from "../src/contracts.ts";
import { git, sha256 } from "../src/fixture.ts";
import { extractModule } from "../src/local-module.ts";
import { checkOriginal, verifyHistory, verifyTree } from "../src/merge-git.ts";
import { Missions } from "../src/missions.ts";
import { review } from "../src/workbench.ts";
import { runDirectory, snapshot } from "../src/workspace.ts";

type Input = { state: string; id: string; plan: string; contract: string };
async function replay(input: Input, adopted: boolean) {
	const s = new Missions(input.state);
	try {
		const p = s.plan(input.id),
			c = s.integration.checkedContract(input.id, input.plan, input.contract),
			v = s.view(input.id);
		assert.equal(p.mode, "LOCAL_QWEN");
		assert.equal(c.adopted, adopted);
		assert.deepEqual(
			parseContract(readFileSync("checks/parcel-interface.json", "utf8"), p),
			c.spec,
		);
		const job = s.integration.job(c.digest);
		assert.ok(job?.tip && job.proof?.passed);
		assert.equal(job.status, "REVIEW");
		assert.equal(job.members.length, 2);
		const work = join(runDirectory(s.root, job.token), "workspace");
		assert.equal(
			git(work, "symbolic-ref", "--short", "HEAD").trim(),
			"studio-integration",
		);
		assert.equal(git(work, "rev-parse", "HEAD").trim(), job.tip);
		assert.equal(git(work, "status", "--porcelain"), "");
		assert.ok(v.tasks.every((t) => t.status === "INTEGRATED"));
		assert.equal(v.history.filter((e) => e.kind === "INTEGRATED").length, 1);
		verifyTree(work, job.base, job.tip, job.members);
		const scopes = codeScopes(p),
			members = [];
		for (const m of job.members) {
			const worker = join(runDirectory(s.root, m.run), "candidate"),
				r = review(s.root, m.run);
			assert.equal(r.record.mode, "LOCAL_QWEN");
			assert.equal(r.verified?.revision, m.sha);
			assert.ok(r.verified?.passed);
			checkOriginal(m.scope, s.root);
			verifyHistory(worker, job.base, m.sha, m.file);
			const turn = Number(
				r.record.events.findLast((e) => e.state === "REVIEW")?.data.turn,
			);
			const raw = readFileSync(
				join(s.root, m.run, `response-${turn}.txt`),
				"utf8",
			);
			assert.equal(extractModule(raw), snapshot(work, m.sha, m.file));
			const sourceContract = r.record.events[0]?.data.contract;
			const branch = git(worker, "rev-parse", "--abbrev-ref", "HEAD").trim();
			if (!adopted) {
				assert.equal(sourceContract, c.digest);
				assert.match(branch, /^studio-attempt-/);
				const stage = c.spec.stages.find((st) => st.task === m.task);
				assert.ok(stage);
				const prompt = readFileSync(
					join(s.root, m.run, "prompt-1.txt"),
					"utf8",
				);
				assert.ok(
					prompt.includes(stage.input) && prompt.includes(stage.output),
				);
			}
			assert.ok(
				v.handoffs.some(
					(h) =>
						h.task === m.task &&
						h.receiver === c.spec.integration &&
						h.sha === m.sha &&
						h.run === m.run,
				),
			);
			members.push({
				task: m.task,
				file: m.file,
				sha: m.sha,
				run: m.run,
				branch,
				workerContract: sourceContract ?? null,
				modelTurns: turn,
				responseSha256: sha256(raw),
			});
		}
		const signal = AbortSignal.timeout(150000);
		const before = await checkPipeline(work, job.base, c.spec, scopes, signal);
		assert.equal(before.passed, false);
		const after = await mergedChecks(work, job.tip, c, p, signal);
		assert.equal(after.passed, true);
		const diff = git(
			work,
			"diff",
			"--no-ext-diff",
			"--no-textconv",
			"--full-index",
			job.base,
			job.tip,
			"--",
		);
		const intervals = v.history
			.filter((e) => e.kind === "LEASE_RESERVED" || e.kind === "REVIEW")
			.map((e) => ({ kind: String(e.kind), task: e.task, utc: e.utc }));
		if (!adopted) {
			let n = 0,
				peak = 0;
			for (const e of intervals) {
				n += e.kind === "LEASE_RESERVED" ? 1 : -1;
				peak = Math.max(peak, n);
			}
			assert.equal(peak, 2);
			assert.equal(n, 0);
		}
		return {
			id: input.id,
			mode: p.mode,
			plan: p.digest,
			contract: c.digest,
			adopted,
			base: job.base,
			sha: job.tip,
			originalClean: true,
			originalBranch: job.members[0]?.scope.branch,
			members,
			workerEvents: intervals,
			handoffs: v.handoffs,
			before,
			after,
			diff,
			diffSha256: sha256(diff),
		};
	} finally {
		s.close();
	}
}
const root = process.argv[2];
if (!root) throw Error("Supply the private Phase 3 gate directory");
const inputs = JSON.parse(
	readFileSync(join(root, "gate-input.json"), "utf8"),
) as { prior: Input; live: Input };
const prior = await replay(inputs.prior, true),
	live = await replay(inputs.live, false);
assert.equal(prior.base, live.base);
assert.notEqual(prior.id, live.id);
const recovery = JSON.parse(readFileSync(join(root, "recovery.json"), "utf8"));
assert.equal(recovery.exit, 86);
assert.equal(recovery.before, "PROMOTING");
assert.equal(recovery.after, "REVIEW");
assert.equal(recovery.observedGitHead, live.sha);
assert.equal(recovery.repeatedHead, live.sha);
assert.equal(recovery.integrationEvents, 1);
assert.ok(recovery.branchReflogUnchanged);
console.log(JSON.stringify({ result: "PASS", prior, live, recovery }, null, 2));
