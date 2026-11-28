import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { assertSeparateRoots, platform } from "./fixture.ts";
import { IntegrationLedger, integrationSchema } from "./integration-ledger.ts";
import {
	type Brief,
	type Draft,
	planDigest,
	validateDraft,
} from "./planner.ts";
import { ProofDesk, proofSchema } from "./proof.ts";
import { review } from "./workbench.ts";
import { directory } from "./workspace.ts";

export type Mode = "MOCK" | "LOCAL_QWEN";
export type Plan = {
	brief: Brief;
	draft: Draft;
	revision: number;
	digest: string;
	mode: Mode;
};
type Slot = {
	task: string;
	status: string;
	lease: string | null;
	pid: number | null;
	run: string | null;
	detail: string | null;
};
export type Claim = { id: string; rev: number; task: string; lease: string };
export class Missions {
	readonly integration: IntegrationLedger;
	readonly proofs: ProofDesk;
	private db: DatabaseSync;
	readonly root: string;
	constructor(root: string) {
		this.root = root;
		const dir = directory(root);
		assertSeparateRoots(platform, dir);
		this.db = new DatabaseSync(join(dir, "missions.sqlite"));
		this.integration = new IntegrationLedger(this.db, this);
		this.proofs = new ProofDesk(this.db, this);
		this.db.exec(
			"PRAGMA busy_timeout=8000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE",
		);
		try {
			const v = this.db.prepare("PRAGMA user_version").get()?.user_version;
			if (v === 0)
				this.db.exec(`
				CREATE TABLE mission(id TEXT PRIMARY KEY, current INTEGER NOT NULL, approved TEXT, budget INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, first_start INTEGER);
				CREATE TABLE revision(id TEXT NOT NULL REFERENCES mission(id),rev INTEGER NOT NULL,body TEXT NOT NULL,receipt TEXT NOT NULL,PRIMARY KEY(id,rev));
				CREATE TABLE slot(id TEXT NOT NULL,rev INTEGER NOT NULL,task TEXT NOT NULL,status TEXT NOT NULL,lease TEXT UNIQUE,pid INTEGER,run TEXT,detail TEXT,PRIMARY KEY(id,rev,task),FOREIGN KEY(id,rev) REFERENCES revision(id,rev));
				CREATE TABLE history(seq INTEGER PRIMARY KEY,id TEXT NOT NULL REFERENCES mission(id),rev INTEGER NOT NULL,task TEXT,kind TEXT NOT NULL,detail TEXT,utc TEXT NOT NULL);
				PRAGMA user_version=1;`);
			else if (v !== 1 && v !== 2 && v !== 3)
				throw new Error("Unsupported mission schema");
			if (v === 0 || v === 1)
				this.db.exec(`${integrationSchema}PRAGMA user_version=2;`);
			if (v !== 3) this.db.exec(`${proofSchema}PRAGMA user_version=3;`);
			this.db.exec(
				"CREATE TABLE IF NOT EXISTS carried(digest TEXT NOT NULL,task TEXT NOT NULL,run TEXT NOT NULL,sha TEXT NOT NULL,origin TEXT NOT NULL,PRIMARY KEY(digest,task))",
			);
			this.db.exec("COMMIT");
		} catch (e) {
			this.db.exec("ROLLBACK");
			this.db.close();
			throw e;
		}
	}
	close() {
		this.db.close();
	}
	private tx<T>(f: () => T): T {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const x = f();
			this.db.exec("COMMIT");
			return x;
		} catch (e) {
			this.db.exec("ROLLBACK");
			throw e;
		}
	}
	private log(
		id: string,
		rev: number,
		kind: string,
		task: string | null = null,
		detail: string | null = null,
	) {
		this.db
			.prepare(
				"INSERT INTO history(id,rev,task,kind,detail,utc) VALUES(?,?,?,?,?,?)",
			)
			.run(id, rev, task, kind, detail, new Date().toISOString());
	}
	recordProofEvent(
		id: string,
		digest: string,
		kind: "CHECKS_RECORDED" | "GUARDIAN_REVIEWED" | "DELIVERY_CHECKED",
		artifact: string,
	) {
		this.tx(() => {
			const p = this.plan(id);
			if (p.digest !== digest || !/^[a-f0-9]{64}$/.test(artifact))
				throw Error("Stale proof receipt");
			this.log(id, p.revision, kind, null, artifact);
		});
	}
	private mission(id: string) {
		const r = this.db.prepare("SELECT * FROM mission WHERE id=?").get(id);
		if (!r) throw new Error("Unknown mission");
		return {
			current: Number(r.current),
			approved: r.approved,
			budget: Number(r.budget),
			used: Number(r.used),
			firstStart: r.first_start === null ? null : Number(r.first_start),
		};
	}
	plan(id: string, rev = this.mission(id).current): Plan {
		const row = this.db
			.prepare("SELECT body FROM revision WHERE id=? AND rev=?")
			.get(id, rev);
		if (!row) throw new Error("Unknown revision");
		const p = JSON.parse(String(row.body)) as Plan;
		if (p.digest !== planDigest(p.brief, p.draft, rev))
			throw new Error("Plan integrity mismatch");
		return p;
	}
	save(
		brief: Brief,
		draft: Draft,
		mode: Mode,
		receipt: string,
		budget = 8,
		prior?: { id: string; digest: string },
	) {
		validateDraft(JSON.stringify(draft), brief);
		if (!Number.isInteger(budget) || budget < 1 || budget > 20)
			throw new Error("Invalid run budget");
		return this.tx(() => {
			const id = prior?.id ?? randomUUID();
			let rev = 1;
			if (prior) {
				const old = this.plan(id);
				if (old.digest !== prior.digest || old.mode !== mode)
					throw new Error("Stale plan revision");
				rev = old.revision + 1;
				for (const slot of this.slots(id, old.revision)) {
					if (slot.status === "RUNNING")
						this.log(id, old.revision, "WORK_FENCED", slot.task, slot.run);
				}
				this.db
					.prepare("UPDATE mission SET current=?,approved=NULL WHERE id=?")
					.run(rev, id);
				this.db
					.prepare(
						"UPDATE slot SET status=CASE WHEN status='RUNNING' THEN 'CANCELLING' ELSE 'STALE' END WHERE id=? AND rev=? AND status IN ('PENDING','RUNNING','REVIEW','INTEGRATING','INTEGRATED')",
					)
					.run(id, old.revision);
			} else
				this.db
					.prepare("INSERT INTO mission(id,current,budget) VALUES(?,?,?)")
					.run(id, rev, budget);
			const plan: Plan = {
				brief,
				draft,
				revision: rev,
				digest: planDigest(brief, draft, rev),
				mode,
			};
			this.db
				.prepare("INSERT INTO revision VALUES(?,?,?,?)")
				.run(id, rev, JSON.stringify(plan), receipt);
			for (const t of draft.tasks)
				this.db
					.prepare(
						"INSERT INTO slot(id,rev,task,status) VALUES(?,?,?,'PENDING')",
					)
					.run(id, rev, t.check);
			this.log(id, rev, "PLAN_PROPOSED");
			return { id, revision: rev, digest: plan.digest };
		});
	}
	approve(id: string, digest: string, actor: "local-owner" | "gate-operator") {
		return this.tx(() => {
			const p = this.plan(id);
			validateDraft(JSON.stringify(p.draft), p.brief);
			if (p.digest !== digest) throw new Error("Stale approval");
			if (
				this.db
					.prepare(
						"SELECT 1 FROM history WHERE id=? AND rev=? AND kind='PLAN_REJECTED'",
					)
					.get(id, p.revision)
			)
				throw Error("Owner rejected this plan");
			if (this.mission(id).approved === digest) return;
			this.db
				.prepare("UPDATE mission SET approved=? WHERE id=?")
				.run(digest, id);
			this.log(id, p.revision, "APPROVED", null, actor);
		});
	}
	private slots(id: string, rev: number) {
		return this.db
			.prepare(
				"SELECT task,status,lease,pid,run,detail FROM slot WHERE id=? AND rev=? ORDER BY rowid",
			)
			.all(id, rev) as unknown as Slot[];
	}
	view(id: string, revision = this.mission(id).current) {
		const m = this.mission(id),
			p = this.plan(id, revision),
			slots = this.slots(id, revision);
		const active = Number(
			this.db
				.prepare(
					"SELECT count(*) AS n FROM slot WHERE status IN ('RUNNING','CANCELLING','NEEDS_ATTENTION')",
				)
				.get()?.n,
		);
		const contract = this.integration.current(id, revision);
		const handoffs = contract ? this.integration.handoffs(contract.digest) : [];
		const tasks = p.draft.tasks.map((t) => {
			const slot = slots.find((s) => s.task === t.check);
			if (!slot) throw new Error("Missing task state");
			const waiting = t.needs.filter(
				(n) =>
					!(t.role === "connector" && handoffs.some((h) => h.task === n)) &&
					!slots.some(
						(s) =>
							s.task === n &&
							["MOCK_INTEGRATED", "INTEGRATED"].includes(s.status),
					),
			);
			let reason = "";
			if (slot.status === "PENDING") {
				if (m.current !== revision || m.approved !== p.digest)
					reason = "Awaiting current plan approval";
				else if (
					t.role === "integration" &&
					contract?.approved &&
					t.needs.every((n) =>
						handoffs.some((h) => h.task === n && h.receiver === t.check),
					)
				)
					reason = "All scoped candidates are ready for the integrate command";
				else if (waiting.length)
					reason = `Waiting for integration of ${waiting.join(", ")}`;
				else if (t.role === "integration" && p.mode !== "MOCK")
					reason = "Use the integration command with an approved contract";
				else if (m.used >= m.budget) reason = "Attempt budget exhausted";
				else if (m.firstStart !== null && Date.now() - m.firstStart >= 3600000)
					reason = "Mission time budget exhausted";
				else if (active >= 2) reason = "Two worker slots reserved";
			}
			const registry = p.brief.checks.find((c) => c.id === t.check);
			const failedDependency = slots.find(
				(s) =>
					t.needs.includes(s.task) &&
					["FAILED", "CANCELLED", "STALE", "NEEDS_ATTENTION"].includes(
						s.status,
					),
			);
			if (slot.status === "PENDING" && failedDependency)
				reason = `Prerequisite ${failedDependency.task} is ${failedDependency.status}`;
			return {
				...t,
				source: registry?.kind === "code" ? registry.scope.file : null,
				checkFiles:
					registry?.kind === "code"
						? [registry.scope.test, registry.scope.cases]
						: [],
				candidate: ["REVIEW", "INTEGRATED"].includes(slot.status)
					? slot.detail
					: null,
				...slot,
				ready: slot.status === "PENDING" && !reason,
				reason: reason || (slot.status === "REVIEW" ? null : slot.detail),
			};
		});
		const history = this.db
			.prepare(
				"SELECT seq,rev,task,kind,detail,utc FROM history WHERE id=? AND rev=? ORDER BY seq",
			)
			.all(id, revision);
		const receipt = String(
			this.db
				.prepare("SELECT receipt FROM revision WHERE id=? AND rev=?")
				.get(id, revision)?.receipt,
		);
		const integration = contract ? this.integration.job(contract.digest) : null;
		return {
			id,
			contract,
			handoffs,
			integration: integration
				? {
						status: integration.status,
						tip: integration.tip,
						reason: integration.reason,
						workspace: integration.token,
					}
				: null,
			current: m.current,
			revision,
			digest: p.digest,
			brief: p.brief.brief,
			mode: p.mode,
			approved: m.current === revision && m.approved === p.digest,
			used: m.used,
			budget: m.budget,
			active,
			receipt,
			tasks,
			history,
		};
	}
	claim(
		id: string,
		digest: string,
		task: string,
		interfaceDigest?: string,
	): Claim | null {
		return this.tx(() => {
			const p = this.plan(id);
			if (p.digest !== digest || this.mission(id).approved !== digest)
				throw new Error("Current approval required");
			const row = this.view(id).tasks.find((t) => t.check === task);
			if (!row) throw new Error("Unknown task");
			if (!row.ready) return null;
			const lease = randomUUID();
			this.db
				.prepare(
					"UPDATE slot SET status='RUNNING',lease=?,pid=? WHERE id=? AND rev=? AND task=?",
				)
				.run(lease, process.pid, id, p.revision, task);
			this.db
				.prepare(
					"UPDATE mission SET used=used+1,first_start=coalesce(first_start,?) WHERE id=?",
				)
				.run(Date.now(), id);
			this.log(id, p.revision, "LEASE_RESERVED", task, lease);
			this.integration.bind(id, p.revision, lease, interfaceDigest);
			return { id, rev: p.revision, task, lease };
		});
	}
	status(c: Claim) {
		const row = this.db
			.prepare(
				"SELECT status FROM slot WHERE id=? AND rev=? AND task=? AND lease=?",
			)
			.get(c.id, c.rev, c.task, c.lease);
		if (!row) throw new Error("Invalid lease");
		return String(row.status);
	}
	attach(c: Claim, run: string) {
		this.tx(() => {
			if (this.status(c) !== "RUNNING") throw new Error("Fenced claim");
			const change = this.db
				.prepare("UPDATE slot SET run=? WHERE lease=? AND run IS NULL")
				.run(run, c.lease);
			if (!change.changes) throw new Error("Run already attached");
			this.log(c.id, c.rev, "RUN_ATTACHED", c.task, run);
		});
	}
	settle(
		c: Claim,
		outcome: "REVIEW" | "FAILED" | "CANCELLED" | "MOCK_INTEGRATED",
		detail: string,
	) {
		this.tx(() => {
			const s = this.status(c);
			if (s !== "RUNNING" && s !== "CANCELLING")
				throw new Error("Stale completion");
			const current = this.mission(c.id).current === c.rev;
			const result = !current
				? "STALE"
				: s === "CANCELLING"
					? "CANCELLED"
					: outcome;
			if (
				result === "MOCK_INTEGRATED" &&
				this.plan(c.id, c.rev).mode !== "MOCK"
			)
				throw new Error("Mock integration disabled for local inference");
			if (result === "REVIEW") {
				const slot = this.slots(c.id, c.rev).find(
					(row) => row.lease === c.lease,
				);
				const plan = this.plan(c.id, c.rev);
				const registered = plan.brief.checks.find((k) => k.id === c.task);
				if (!slot?.run || registered?.kind !== "code")
					throw new Error("Missing independent run evidence");
				const proof = review(this.root, slot.run);
				if (
					proof.record.state !== "REVIEW" ||
					proof.record.mode !== plan.mode ||
					!proof.verified?.passed ||
					proof.verified.revision !== detail ||
					proof.baseline?.revision !== registered.scope.base ||
					proof.verified.testSha256 !== registered.scope.testHash ||
					proof.verified.casesSha256 !== registered.scope.suiteHash ||
					proof.record.events[0]?.data.file !== registered.scope.file ||
					proof.record.events[0]?.data.repo !== registered.scope.repo
				)
					throw new Error("Independent run evidence mismatch");
				this.integration.deliver(
					c.id,
					c.rev,
					c.lease,
					c.task,
					slot.run,
					detail,
					registered.scope.file,
					proof.record.events[0]?.data.contract,
				);
			}
			this.db
				.prepare("UPDATE slot SET status=?,detail=? WHERE lease=?")
				.run(result, detail, c.lease);
			this.log(c.id, c.rev, result, c.task, detail);
		});
	}
	rejectPlan(id: string, digest: string) {
		this.tx(() => {
			const v = this.view(id);
			if (v.approved || v.digest !== digest)
				throw Error("Only a current unapproved plan can be rejected");
			this.log(id, v.revision, "PLAN_REJECTED");
		});
	}
	releaseEvent(
		id: string,
		digest: string,
		kind: "RELEASE_APPROVED" | "RELEASE_REJECTED" | "RESTORE_CHECKED",
		detail: string,
	) {
		this.tx(() => {
			const p = this.plan(id);
			if (p.digest !== digest || this.mission(id).approved !== digest)
				throw Error("Stale release decision");
			this.log(id, p.revision, kind, null, detail);
		});
	}
	retry(id: string, digest: string, task: string) {
		this.tx(() => {
			const v = this.view(id);
			if (
				!v.approved ||
				v.digest !== digest ||
				!v.contract?.approved ||
				v.used >= v.budget ||
				v.history.filter((e) => e.kind === "LEASE_RESERVED" && e.task === task)
					.length >= 3
			)
				throw Error("Cannot retry this revision");
			this.db
				.prepare(
					"DELETE FROM binding WHERE lease IN (SELECT lease FROM slot WHERE id=? AND rev=? AND task=? AND status IN ('CANCELLED','FAILED'))",
				)
				.run(id, v.revision, task);
			const r = this.db
				.prepare(
					"UPDATE slot SET status='PENDING',lease=NULL,pid=NULL,run=NULL,detail=NULL WHERE id=? AND rev=? AND task=? AND status IN ('CANCELLED','FAILED')",
				)
				.run(id, v.revision, task);
			if (!r.changes) throw Error("Only failed or cancelled workers may retry");
			this.log(id, v.revision, "RETRY_REQUESTED", task);
		});
	}
	cancel(id: string, rev: number, task: string) {
		this.tx(() => {
			const change = this.db
				.prepare(
					"UPDATE slot SET status=CASE status WHEN 'RUNNING' THEN 'CANCELLING' ELSE 'CANCELLED' END WHERE id=? AND rev=? AND task=? AND status IN ('RUNNING','PENDING','INTEGRATING')",
				)
				.run(id, rev, task);
			if (change.changes) this.log(id, rev, "CANCEL_REQUESTED", task);
		});
	}
	recover(id: string) {
		this.tx(() => {
			for (const s of this.db
				.prepare(
					"SELECT rev,task,pid,lease FROM slot WHERE id=? AND status IN ('RUNNING','CANCELLING')",
				)
				.all(id)) {
				try {
					process.kill(Number(s.pid), 0);
				} catch (e) {
					if ((e as NodeJS.ErrnoException).code !== "ESRCH") throw e;
					this.db
						.prepare(
							"UPDATE slot SET status='NEEDS_ATTENTION',detail='Supervisor exited; inspect private run before reuse' WHERE lease=?",
						)
						.run(String(s.lease));
					this.log(id, Number(s.rev), "NEEDS_ATTENTION", String(s.task));
				}
			}
		});
	}
}
