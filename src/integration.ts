import { join } from "node:path";
import { mergedChecks, type Registered } from "./contracts.ts";
import { git } from "./fixture.ts";
import type { Job } from "./integration-ledger.ts";
import {
	checkOriginal,
	mergeMember,
	promote,
	startMerge,
	verifyTree,
} from "./merge-git.ts";
import type { Missions } from "./missions.ts";
import { directory, runDirectory } from "./workspace.ts";

function publish(
	store: Missions,
	id: string,
	planDigest: string,
	c: Registered,
	afterGit?: () => void,
) {
	store.integration.publish(id, planDigest, c.digest, (job) => {
		if (!job.tip) throw Error("Missing candidate commit");
		const work = directory(
			join(runDirectory(store.root, job.token), "workspace"),
		);
		for (const m of job.members) checkOriginal(m.scope, store.root);
		verifyTree(work, job.base, job.tip, job.members);
		promote(work, job.base, job.tip);
		afterGit?.();
	});
}
export async function integrate(
	store: Missions,
	id: string,
	planDigest: string,
	digest: string,
	signal: AbortSignal,
	afterGit?: () => void,
) {
	const c = store.integration.checkedContract(id, planDigest, digest),
		p = store.plan(id);
	const { job, created } = store.integration.begin(id, planDigest, digest);
	if (!created) {
		if (job.status === "REVIEW") return job;
		throw Error(
			`Existing integration is ${job.status}: ${job.reason ?? "inspect or reconcile"}`,
		);
	}
	try {
		signal.throwIfAborted();
		for (const m of job.members) checkOriginal(m.scope, store.root);
		const dir = runDirectory(store.root, job.token, true),
			first = job.members[0];
		if (!first) throw Error("Empty handoff");
		const work = startMerge(dir, first.scope.repo, job.base);
		for (const m of job.members) {
			signal.throwIfAborted();
			mergeMember(
				work,
				join(runDirectory(store.root, m.run), "candidate"),
				job.base,
				m.sha,
				m.file,
			);
		}
		const tip = git(work, "rev-parse", "HEAD").trim();
		verifyTree(work, job.base, tip, job.members);
		const proof = await mergedChecks(work, tip, c, p, signal);
		if (!proof.passed) {
			store.integration.failedProof(id, p.revision, c, job, proof);
			throw Error(
				"Merged checks failed; integration branch remains at its base",
			);
		}
		store.integration.intent(id, planDigest, c, job, proof);
		signal.throwIfAborted();
		publish(store, id, planDigest, c, afterGit);
	} catch (e) {
		store.integration.quarantine(
			id,
			p.revision,
			c,
			e instanceof Error ? e.message : String(e),
		);
		throw e;
	}
	return store.integration.job(digest);
}
export function reconcile(
	store: Missions,
	id: string,
	planDigest: string,
	digest: string,
) {
	const c = store.integration.checkedContract(id, planDigest, digest),
		job = store.integration.job(digest),
		p = store.plan(id);
	if (!job) throw Error("No integration to reconcile");
	if (job.status === "REVIEW" || job.status === "QUARANTINED") return job;
	try {
		process.kill(job.owner, 0);
		throw Error("Integration writer PID still exists");
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code !== "ESRCH") throw e;
	}
	if (job.status === "PROMOTING") {
		try {
			publish(store, id, planDigest, c);
		} catch (e) {
			store.integration.quarantine(id, p.revision, c, String(e));
			throw e;
		}
	} else
		store.integration.quarantine(
			id,
			p.revision,
			c,
			"Interrupted before verified promotion intent; work retained",
		);
	return store.integration.job(digest);
}
export function summary(job: Job | null) {
	if (!job) return null;
	return {
		workspace: job.token,
		status: job.status,
		base: job.base,
		sha: job.tip,
		contract: job.digest,
		reason: job.reason,
		members: job.members.map((m) => ({
			task: m.task,
			sha: m.sha,
			file: m.file,
			run: m.run,
		})),
		pipeline: job.proof?.pipeline,
	};
}
