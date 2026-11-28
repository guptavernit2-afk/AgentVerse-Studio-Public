import { isDeepStrictEqual } from "node:util";
import { revisionInfo } from "./steering.ts";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
	codeScopes,
	type MergedProof,
	parseContract,
	type Registered,
} from "./contracts.ts";
import { sha256 } from "./fixture.ts";
import type { Member } from "./merge-git.ts";
import type { Missions } from "./missions.ts";
import { review } from "./workbench.ts";

export const integrationSchema = `
 CREATE TABLE interface_revision(id TEXT NOT NULL,rev INTEGER NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL UNIQUE,spec TEXT NOT NULL,approved INTEGER NOT NULL,adopted INTEGER NOT NULL,PRIMARY KEY(id,rev,version),FOREIGN KEY(id,rev) REFERENCES revision(id,rev));
 CREATE TABLE binding(lease TEXT PRIMARY KEY REFERENCES slot(lease),digest TEXT NOT NULL REFERENCES interface_revision(digest));
 CREATE TABLE handoff(digest TEXT NOT NULL REFERENCES interface_revision(digest),task TEXT NOT NULL,receiver TEXT NOT NULL,run TEXT NOT NULL,sha TEXT NOT NULL,path TEXT NOT NULL,PRIMARY KEY(digest,task));
 CREATE TABLE integration_job(token TEXT PRIMARY KEY,digest TEXT NOT NULL UNIQUE REFERENCES interface_revision(digest),status TEXT NOT NULL,owner INTEGER NOT NULL,base TEXT NOT NULL,members TEXT NOT NULL,tip TEXT,proof TEXT,reason TEXT);
`;
export type Job = {
	token: string;
	digest: string;
	status: string;
	owner: number;
	base: string;
	members: Member[];
	tip: string | null;
	proof: MergedProof | null;
	reason: string | null;
};
export class IntegrationLedger {
	private db: DatabaseSync;
	private missions: Missions;
	constructor(db: DatabaseSync, missions: Missions) {
		this.db = db;
		this.missions = missions;
	}
	private tx<T>(f: () => T): T {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const v = f();
			this.db.exec("COMMIT");
			return v;
		} catch (e) {
			this.db.exec("ROLLBACK");
			throw e;
		}
	}
	current(id: string, rev: number): Registered | null {
		const r = this.db
			.prepare(
				"SELECT * FROM interface_revision WHERE id=? AND rev=? ORDER BY version DESC LIMIT 1",
			)
			.get(id, rev);
		const record = r
			? {
					version: Number(r.version),
					digest: String(r.digest),
					spec: JSON.parse(String(r.spec)),
					approved: r.approved === 1,
					adopted: r.adopted === 1,
				}
			: null;
		if (
			record &&
			sha256(
				JSON.stringify({
					id,
					planDigest: this.missions.plan(id, rev).digest,
					version: record.version,
					spec: record.spec,
					adopted: record.adopted,
				}),
			) !== record.digest
		)
			throw Error("Contract integrity mismatch");
		return record;
	}
	private authority(id: string, digest: string) {
		const p = this.missions.plan(id);
		if (
			p.digest !== digest ||
			this.db.prepare("SELECT approved FROM mission WHERE id=?").get(id)
				?.approved !== digest
		)
			throw Error("Stale or unapproved mission plan");
		return p;
	}
	register(
		id: string,
		planDigest: string,
		raw: string,
		previous: string | null,
		adopted = false,
	) {
		return this.tx(() => {
			const p = this.authority(id, planDigest),
				old = this.current(id, p.revision);
			if ((old?.digest ?? null) !== previous)
				throw Error("Contract revision precondition failed");
			const slots = this.db
				.prepare("SELECT task,status FROM slot WHERE id=? AND rev=?")
				.all(id, p.revision);
			const scopes = codeScopes(p);
			if (adopted) {
				if (
					old ||
					scopes.some(
						(c) =>
							!slots.some((s) => s.task === c.task && s.status === "REVIEW"),
					)
				)
					throw Error("Adoption requires completed pre-contract candidates");
			} else if (slots.some((s) => s.status !== "PENDING"))
				throw Error("Contract frozen after dispatch; revise the mission");
			const spec = parseContract(raw, p),
				version = (old?.version ?? 0) + 1;
			const digest = sha256(
				JSON.stringify({ id, planDigest, version, spec, adopted }),
			);
			this.db
				.prepare("INSERT INTO interface_revision VALUES(?,?,?,?,?,0,?)")
				.run(
					id,
					p.revision,
					version,
					digest,
					JSON.stringify(spec),
					Number(adopted),
				);
			this.db
				.prepare(
					"INSERT INTO history(id,rev,kind,detail,utc) VALUES(?,?,'CONTRACT_PROPOSED',?,?)",
				)
				.run(id, p.revision, digest, new Date().toISOString());
			return { version, digest, spec, approved: false, adopted };
		});
	}
	approve(id: string, planDigest: string, digest: string) {
		return this.tx(() => {
			const p = this.authority(id, planDigest),
				c = this.current(id, p.revision);
			if (!c || c.digest !== digest) throw Error("Stale contract approval");
			if (c.approved) return;
			this.db
				.prepare("UPDATE interface_revision SET approved=1 WHERE digest=?")
				.run(digest);
			const change = revisionInfo(this.missions.view(id).receipt);
			if (change && !c.adopted) {
				const prior = this.current(id, p.revision - 1),
					old = this.missions.plan(id, p.revision - 1);
				if (
					prior?.digest !== change.previous ||
					!isDeepStrictEqual(change.spec, c.spec)
				)
					throw Error("Steering interface mismatch");
				for (const key of change.impact.retain) {
					const priorH = this.handoffs(prior.digest).find(
						(h) => h.task === key,
					);
					if (!priorH) continue;
					const oldTask = old.draft.tasks.find((t) => t.check === key),
						nextTask = p.draft.tasks.find((t) => t.check === key);
					const oldCheck = old.brief.checks.find((t) => t.id === key),
						nextCheck = p.brief.checks.find((t) => t.id === key);
					if (
						!isDeepStrictEqual(oldTask, nextTask) ||
						!isDeepStrictEqual(oldCheck, nextCheck) ||
						!isDeepStrictEqual(
							prior.spec.stages.find((s) => s.task === key),
							c.spec.stages.find((s) => s.task === key),
						)
					)
						throw Error("Cannot carry changed work");
					const run = String(priorH.run),
						sha = String(priorH.sha),
						proof = review(this.missions.root, run);
					const origin = proof.record.events[0]?.data.contract;
					if (prior.adopted && typeof origin !== "string") continue;
					if (
						typeof origin !== "string" ||
						!proof.verified?.passed ||
						proof.verified.revision !== sha
					)
						throw Error("Unverified previous worker");
					if (
						origin !== prior.digest &&
						!this.wasCarried(prior.digest, key, run, sha, origin)
					)
						throw Error("Missing worker provenance");
					this.db
						.prepare("INSERT INTO carried VALUES(?,?,?,?,?)")
						.run(digest, key, run, sha, origin);
					this.db
						.prepare(
							"UPDATE slot SET status='REVIEW',run=?,detail=? WHERE id=? AND rev=? AND task=? AND status='PENDING'",
						)
						.run(run, sha, id, p.revision, key);
					this.send(c, key, run, sha, String(priorH.path));
					this.db
						.prepare(
							"INSERT INTO history(id,rev,kind,task,detail,utc) VALUES(?,?,'CANDIDATE_RETAINED',?,?,?)",
						)
						.run(id, p.revision, key, sha, new Date().toISOString());
				}
			}
			if (c.adopted)
				for (const s of codeScopes(p)) {
					const slot = this.db
						.prepare(
							"SELECT run,detail FROM slot WHERE id=? AND rev=? AND task=? AND status='REVIEW'",
						)
						.get(id, p.revision, s.task);
					if (!slot) throw Error("Missing reviewable candidate");
					this.send(
						c,
						s.task,
						String(slot.run),
						String(slot.detail),
						s.scope.file,
					);
				}
			this.db
				.prepare(
					"INSERT INTO history(id,rev,kind,detail,utc) VALUES(?,?,'CONTRACT_APPROVED',?,?)",
				)
				.run(id, p.revision, digest, new Date().toISOString());
		});
	}
	// Called inside the scheduler's existing reservation transaction.
	bind(id: string, rev: number, lease: string, expected?: string) {
		const c = this.current(id, rev);
		if (!c && !expected) return;
		if (!c?.approved || c.adopted || c.digest !== expected)
			throw Error("Current contract required to dispatch");
		this.db.prepare("INSERT INTO binding VALUES(?,?)").run(lease, c.digest);
	}
	private send(
		c: Registered,
		task: string,
		run: string,
		sha: string,
		path: string,
	) {
		if (!c.spec.stages.some((s) => s.task === task))
			throw Error("Unauthorized handoff");
		this.db
			.prepare("INSERT INTO handoff VALUES(?,?,?,?,?,?)")
			.run(c.digest, task, c.spec.integration, run, sha, path);
	}
	// Called atomically with the worker's independently verified REVIEW transition.
	deliver(
		id: string,
		rev: number,
		lease: string,
		task: string,
		run: string,
		sha: string,
		file: string,
		recorded: unknown,
	) {
		const c = this.current(id, rev);
		if (!c) return;
		if (
			!c.approved ||
			this.db.prepare("SELECT digest FROM binding WHERE lease=?").get(lease)
				?.digest !== c.digest ||
			recorded !== c.digest
		)
			throw Error("Worker used an unauthorized contract revision");
		this.send(c, task, run, sha, file);
	}
	handoffs(digest: string) {
		return this.db
			.prepare(
				"SELECT h.task,h.receiver,h.run,h.sha,h.path,h.digest AS contract,c.version AS contractVersion,c.rev AS planRevision,'artifact_ready' AS kind FROM handoff h JOIN interface_revision c ON c.digest=h.digest WHERE h.digest=? ORDER BY h.task",
			)
			.all(digest);
	}
	job(digest: string): Job | null {
		const r = this.db
			.prepare("SELECT * FROM integration_job WHERE digest=?")
			.get(digest);
		return r
			? {
					token: String(r.token),
					digest,
					status: String(r.status),
					owner: Number(r.owner),
					base: String(r.base),
					members: JSON.parse(String(r.members)),
					tip: r.tip === null ? null : String(r.tip),
					proof: r.proof === null ? null : JSON.parse(String(r.proof)),
					reason: r.reason === null ? null : String(r.reason),
				}
			: null;
	}
	checkedContract(id: string, planDigest: string, digest: string) {
		const p = this.authority(id, planDigest),
			c = this.current(id, p.revision);
		if (!c?.approved || c.digest !== digest)
			throw Error("Stale or unapproved integration contract");
		return c;
	}
	private wasCarried(
		digest: string,
		task: string,
		run: string,
		sha: string,
		origin: unknown,
	) {
		return (
			typeof origin === "string" &&
			!!this.db
				.prepare(
					"SELECT 1 FROM carried WHERE digest=? AND task=? AND run=? AND sha=? AND origin=?",
				)
				.get(digest, task, run, sha, origin)
		);
	}
	begin(
		id: string,
		planDigest: string,
		digest: string,
	): { job: Job; created: boolean } {
		return this.tx(() => {
			const c = this.checkedContract(id, planDigest, digest),
				p = this.missions.plan(id),
				existing = this.job(digest);
			if (existing) return { job: existing, created: false };
			const handoffs = this.handoffs(digest);
			const members = codeScopes(p).map(({ task, scope }) => {
				const h = handoffs.find((x) => x.task === task);
				const slot = this.db
					.prepare(
						"SELECT status,run,detail FROM slot WHERE id=? AND rev=? AND task=?",
					)
					.get(id, p.revision, task);
				if (
					!h ||
					h.receiver !== c.spec.integration ||
					h.run !== slot?.run ||
					h.sha !== slot?.detail ||
					h.path !== scope.file ||
					slot?.status !== "REVIEW"
				)
					throw Error("Waiting for current scoped candidate handoffs");
				const run = String(h.run),
					sha = String(h.sha),
					r = review(this.missions.root, run),
					input = r.record.events[0]?.data;
				if (
					r.record.state !== "REVIEW" ||
					r.record.mode !== p.mode ||
					r.verified?.revision !== sha ||
					!r.verified.passed ||
					r.baseline?.revision !== scope.base ||
					input?.repo !== scope.repo ||
					input?.file !== scope.file ||
					r.verified.testSha256 !== scope.testHash ||
					r.verified.casesSha256 !== scope.suiteHash ||
					(c.adopted
						? input?.contract !== undefined
						: input?.contract !== digest &&
							!this.wasCarried(digest, task, run, sha, input?.contract))
				)
					throw Error("Stale or unauthorized worker handoff");
				return { task, run, sha, file: scope.file, scope };
			});
			const base = members[0]?.scope.base;
			if (
				!base ||
				members.some(
					(m) =>
						m.scope.base !== base || m.scope.repo !== members[0]?.scope.repo,
				)
			)
				throw Error("Candidate baseline mismatch");
			const started = this.db
				.prepare(
					"UPDATE slot SET status='INTEGRATING' WHERE id=? AND rev=? AND task=? AND status='PENDING'",
				)
				.run(id, p.revision, c.spec.integration);
			if (started.changes !== 1)
				throw Error("Integration task is no longer pending");
			this.db
				.prepare(
					"INSERT INTO integration_job VALUES(?,?,'STAGING',?,?,?,NULL,NULL,NULL)",
				)
				.run(randomUUID(), digest, process.pid, base, JSON.stringify(members));
			const job = this.job(digest);
			if (!job) throw Error("Missing integration reservation");
			return { job, created: true };
		});
	}
	failedProof(
		id: string,
		rev: number,
		c: Registered,
		j: Job,
		proof: MergedProof,
	) {
		this.tx(() => {
			if (proof.passed || proof.contract !== c.digest)
				throw Error("Expected failing proof");
			this.db
				.prepare(
					"UPDATE integration_job SET proof=?,tip=? WHERE token=? AND status='STAGING'",
				)
				.run(JSON.stringify(proof), proof.sha, j.token);
		});
		this.quarantine(id, rev, c, "Merged checks failed");
	}
	intent(
		id: string,
		planDigest: string,
		c: Registered,
		j: Job,
		proof: MergedProof,
	) {
		return this.tx(() => {
			this.checkedContract(id, planDigest, c.digest);
			if (
				!proof.passed ||
				proof.contract !== c.digest ||
				!/^[a-f0-9]{40}$/.test(proof.sha) ||
				!proof.pipeline.passed ||
				proof.pipeline.sha !== proof.sha ||
				proof.components.length !== j.members.length ||
				j.members.some(
					(m) =>
						!proof.components.some(
							(v) =>
								v.task === m.task &&
								v.proof.passed &&
								v.proof.revision === proof.sha,
						),
				)
			)
				throw Error("Merged checks failed");
			const n = this.db
				.prepare(
					"UPDATE integration_job SET status='PROMOTING',tip=?,proof=? WHERE token=? AND status='STAGING'",
				)
				.run(proof.sha, JSON.stringify(proof), j.token);
			if (n.changes !== 1) throw Error("Stale integration writer");
		});
	}
	publish(
		id: string,
		planDigest: string,
		digest: string,
		move: (job: Job) => void,
	) {
		return this.tx(() => {
			const c = this.checkedContract(id, planDigest, digest),
				p = this.missions.plan(id),
				job = this.job(digest);
			if (
				!job ||
				!job.tip ||
				job.status !== "PROMOTING" ||
				!job.proof?.passed ||
				job.proof.sha !== job.tip
			)
				throw Error("Missing verified promotion intent");
			const slot = this.db
				.prepare("SELECT status FROM slot WHERE id=? AND rev=? AND task=?")
				.get(id, p.revision, c.spec.integration);
			if (slot?.status !== "INTEGRATING")
				throw Error("Integration cancelled or fenced");
			for (const m of job.members) {
				const r = this.db
					.prepare(
						"SELECT status,detail FROM slot WHERE id=? AND rev=? AND task=?",
					)
					.get(id, p.revision, m.task);
				if (r?.status !== "REVIEW" || r.detail !== m.sha)
					throw Error("Candidate state changed before publication");
			}
			move(job);
			for (const m of job.members)
				this.db
					.prepare(
						"UPDATE slot SET status='INTEGRATED' WHERE id=? AND rev=? AND task=?",
					)
					.run(id, p.revision, m.task);
			this.db
				.prepare(
					"UPDATE slot SET status='INTEGRATED',detail=? WHERE id=? AND rev=? AND task=?",
				)
				.run(job.tip, id, p.revision, c.spec.integration);
			this.db
				.prepare("UPDATE integration_job SET status='REVIEW' WHERE token=?")
				.run(job.token);
			this.db
				.prepare(
					"INSERT INTO history(id,rev,task,kind,detail,utc) VALUES(?,?,?,'INTEGRATED',?,?)",
				)
				.run(
					id,
					p.revision,
					c.spec.integration,
					job.tip,
					new Date().toISOString(),
				);
		});
	}
	quarantine(id: string, rev: number, c: Registered, reason: string) {
		this.tx(() => {
			const n = this.db
				.prepare(
					"UPDATE integration_job SET status='QUARANTINED',reason=? WHERE digest=? AND status IN ('STAGING','PROMOTING')",
				)
				.run(reason.slice(0, 2000), c.digest);
			if (n.changes === 1)
				this.db
					.prepare(
						"UPDATE slot SET status='BLOCKED',detail=? WHERE id=? AND rev=? AND task=? AND status='INTEGRATING'",
					)
					.run(reason.slice(0, 2000), id, rev, c.spec.integration);
		});
	}
}
