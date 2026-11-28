import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { platform, sha256 } from "../src/fixture.ts";
import { Missions } from "../src/missions.ts";
import { validateDraft } from "../src/planner.ts";
import { review } from "../src/workbench.ts";

function verifyMission(state: string, id: string, live: boolean) {
	const db = new Missions(state);
	try {
		const plan = db.plan(id),
			view = db.view(id);
		assert.equal(plan.mode, "LOCAL_QWEN");
		const receipt = JSON.parse(view.receipt);
		assert.ok(receipt.attempts.length >= 1 && receipt.attempts.length <= 2);
		let modelPlan: ReturnType<typeof validateDraft> | undefined;
		for (const [i, a] of receipt.attempts.entries()) {
			const entry = JSON.parse(
				readFileSync(join(receipt.dir, `attempt-${i + 1}.json`), "utf8"),
			);
			assert.equal(sha256(entry.raw), a.rawSha256);
			assert.equal(sha256(entry.instruction), a.promptSha256);
			assert.match(entry.runtime, /12811.*00d5c142c/);
			if (i === receipt.attempts.length - 1) {
				assert.equal(a.error, null);
				modelPlan = validateDraft(entry.raw, plan.brief);
			}
		}
		assert.deepEqual(modelPlan, plan.draft);
		const front = view.tasks.find((t) => t.role === "frontend"),
			back = view.tasks.find((t) => t.role === "backend"),
			integration = view.tasks.find((t) => t.role === "integration");
		assert.ok(front && back && integration);
		assert.equal(front.needs.length, 0);
		assert.equal(back.needs.length, 0);
		assert.ok(
			integration.needs.includes(front.task) &&
				integration.needs.includes(back.task),
		);
		assert.equal(integration.run, null);
		assert.equal(integration.status, "PENDING");
		const workers = [];
		if (live) {
			assert.equal(view.approved, true);
			assert.equal(view.used, 2);
			assert.equal(view.active, 0);
			const approvals = view.history.filter((e) => e.kind === "APPROVED");
			assert.equal(approvals.length, 1);
			const claims = view.history.filter((e) => e.kind === "LEASE_RESERVED");
			assert.equal(claims.length, 2);
			assert.ok(claims.every((e) => Number(e.seq) > Number(approvals[0]?.seq)));
			let active = 0,
				peak = 0;
			for (const e of view.history) {
				if (e.kind === "LEASE_RESERVED") active++;
				if (e.kind === "REVIEW") active--;
				peak = Math.max(peak, active);
				assert.ok(active >= 0 && active <= 2);
			}
			assert.equal(peak, 2);
			assert.equal(active, 0);
			assert.match(integration.reason ?? "", /Waiting for integration/);
			for (const t of [front, back]) {
				assert.equal(t.status, "REVIEW");
				assert.ok(t.run);
				const r = review(state, t.run);
				assert.ok(r.diff);
				const check = plan.brief.checks.find((c) => c.id === t.task);
				assert.ok(check?.kind === "code");
				const replay = JSON.parse(
					execFileSync(
						process.execPath,
						["scripts/attest-phase1.ts", state, t.run],
						{
							cwd: platform,
							encoding: "utf8",
							timeout: 90000,
							windowsHide: true,
						},
					),
				);
				assert.equal(replay.result, "PASS");
				assert.equal(replay.candidate, t.detail);
				assert.equal(replay.base, check.scope.base);
				assert.equal(replay.source, check.scope.file);
				assert.equal(replay.before.testSha256, check.scope.testHash);
				assert.equal(replay.after.casesSha256, check.scope.suiteHash);
				workers.push({ task: t.task, diff: r.diff, replay });
			}
		} else {
			assert.equal(view.approved, false);
			assert.equal(view.used, 0);
			assert.deepEqual(
				view.history.map((e) => e.kind),
				["PLAN_PROPOSED"],
			);
			assert.ok(view.tasks.every((t) => !t.run && !t.ready));
		}
		return {
			id,
			revision: plan.revision,
			digest: plan.digest,
			mode: plan.mode,
			brief: plan.brief.brief,
			approved: view.approved,
			reservations: view.used,
			plan: modelPlan,
			plannerAttempts: receipt.attempts,
			history: view.history,
			workers,
		};
	} finally {
		db.close();
	}
}
const [state, id, heldState, heldId] = process.argv.slice(2);
if (!state || !id || !heldState || !heldId)
	throw new Error(
		"Require an exercised mission and a separate unapproved planner fixture",
	);
assert.notEqual(id, heldId);
const live = verifyMission(state, id, true),
	unapproved = verifyMission(heldState, heldId, false);
assert.notEqual(live.brief, unapproved.brief);
console.log(JSON.stringify({ result: "PASS", live, unapproved }, null, 2));
