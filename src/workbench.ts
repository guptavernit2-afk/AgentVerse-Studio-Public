import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, type Proof } from "./check.ts";
import { sha256 } from "./fixture.ts";
import { Journal } from "./journal.ts";
import type { Provider } from "./local-process.ts";
import {
	candidate,
	checkout,
	type Enrollment,
	enroll,
	patch,
	type Request,
	runDirectory,
	snapshot,
} from "./workspace.ts";

function artifact(dir: string, name: string, value: string) {
	writeFileSync(join(dir, name), value, { flag: "wx", mode: 0o600 });
	return { name, sha256: sha256(value) };
}
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
export async function run(
	state: string,
	request: Request,
	provider: Provider,
	options: {
		signal?: AbortSignal;
		started?: (id: string) => void;
		verify?: typeof check;
		expectedScope?: Enrollment;
		contract?: { digest: string; note: string };
		contractRetry?: { provider: Provider; fromStart: boolean };
	} = {},
) {
	const e = enroll(request, state);
	const expected = options.expectedScope;
	if (
		expected &&
		(e.base !== expected.base ||
			e.repo !== expected.repo ||
			e.branch !== expected.branch ||
			e.file !== expected.file ||
			e.test !== expected.test ||
			e.cases !== expected.cases ||
			e.suiteHash !== expected.suiteHash ||
			e.testHash !== expected.testHash)
	)
		throw new Error("Approved repository revision or scope changed");
	if (options.verify && provider.mode !== "MOCK")
		throw new Error("Local inference requires the independent verifier");
	const id = randomUUID(),
		dir = runDirectory(state, id, true);
	const journal = new Journal(state),
		control = new AbortController();
	const onAbort = () => control.abort();
	const poll = setInterval(() => {
		try {
			if (journal.read(id).state === "CANCELLING") control.abort();
		} catch {
			control.abort();
		}
	}, 100);
	const deadline = setTimeout(onAbort, 480000);
	options.signal?.addEventListener("abort", onAbort, { once: true });
	const verify = options.verify ?? check;
	try {
		journal.create(id, provider.mode, {
			...e,
			...(options.contract ? { contract: options.contract.digest } : {}),
		});
		options.started?.(id);
		if (options.signal?.aborted) control.abort();
		control.signal.throwIfAborted();
		const worker = checkout(dir, e);
		journal.move(id, "ENROLLED", "BASELINE");
		const before = await verify(worker, e.base, e, control.signal);
		const baseline = artifact(dir, "baseline.json", json(before));
		if (
			before.native.exit !== 1 ||
			!before.oracle.assertions.some((a) => !a.pass)
		) {
			journal.move(id, "BASELINE", "FAILED", {
				baseline,
				reason:
					"Both the checked-in test and the independent oracle must reproduce the bug",
			});
			throw new Error("Bug not reproduced");
		}
		let head = e.base,
			failed = before,
			stage = "BASELINE";
		for (let turn = 1; turn <= 2; turn++) {
			control.signal.throwIfAborted();
			const source = snapshot(worker, head, e.file);
			const failures = failed.oracle.assertions
				.filter((a) => !a.pass)
				.slice(0, 2);
			const feedback = JSON.stringify(failures).slice(0, 1200);
			const signature =
				options.contractRetry &&
				snapshot(worker, e.base, e.file).match(
					/^export function [A-Za-z_$][\w$]*\([^()\r\n]*\)/m,
				)?.[0];
			const rebuild =
				signature &&
				options.contractRetry &&
				(options.contractRetry.fromStart || turn > 1);
			const prompt = rebuild
				? [
						e.bug,
						options.contract?.note,
						"Write a fresh implementation. Use the input/output specification above. Function signature:",
						signature,
					].join("\n")
				: [
						`Repair only ${e.file}. ${e.bug}`,
						...(options.contract ? [options.contract.note] : []),
						"Keep its public interface. Return the complete JavaScript module in one code block.",
						`Observed failed checks: ${feedback}`,
						"Current source:",
						source,
					].join("\n");
			if (prompt.length > 5100)
				throw new Error("Module and feedback exceed local prompt budget");
			journal.move(id, stage, "GENERATING", {
				turn,
				head,
				baseline,
				prompt: artifact(dir, `prompt-${turn}.txt`, prompt),
			});
			const codingProvider =
				rebuild && options.contractRetry
					? options.contractRetry.provider
					: provider;
			const proposal = await codingProvider.propose(
				e.file,
				prompt,
				dir,
				control.signal,
			);
			control.signal.throwIfAborted();
			const response = artifact(dir, `response-${turn}.txt`, proposal.raw);
			head = candidate(worker, e, proposal.file, proposal.source);
			journal.move(id, "GENERATING", "CHECKING", {
				turn,
				head,
				response,
				runtime: proposal.runtime,
				durationMs: proposal.durationMs,
			});
			const after = await verify(worker, head, e, control.signal);
			const evidence = artifact(dir, `check-${turn}.json`, json(after));
			control.signal.throwIfAborted();
			if (
				after.passed &&
				after.native.counts.tests === before.native.counts.tests
			) {
				const original = enroll(request, state);
				if (original.base !== e.base || original.branch !== e.branch)
					throw new Error("Original revision changed during attempt");
				const diff = artifact(dir, "candidate.patch", patch(worker, e, head));
				journal.move(id, "CHECKING", "REVIEW", {
					turn,
					head,
					baseline,
					evidence,
					diff,
					originalHead: original.base,
					originalClean: true,
				});
				return { id, dir, base: e.base, head, turn, state: "REVIEW" };
			}
			// Preserve the failed attempt on disk and in the next transition.
			if (turn === 2) {
				journal.move(id, "CHECKING", "FAILED", {
					evidence,
					reason: "Attempt budget exhausted",
				});
				throw new Error("Attempt budget exhausted");
			}
			journal.move(id, "CHECKING", "RETRY", { turn, head, evidence });
			stage = "RETRY";
			failed = after;
		}
		throw new Error("Attempt budget exhausted");
	} catch (error) {
		const current = journal.read(id).state;
		const reason = error instanceof Error ? error.message : String(error);
		if (current === "CANCELLING")
			journal.move(id, current, "CANCELLED", { reason });
		else if (current !== "FAILED") {
			if (options.signal?.aborted) {
				journal.cancel(id);
				journal.move(id, "CANCELLING", "CANCELLED", { reason });
			} else journal.move(id, current, "FAILED", { reason });
		}
		throw new Error(`${id} ${journal.read(id).state}: ${reason}`);
	} finally {
		clearInterval(poll);
		clearTimeout(deadline);
		options.signal?.removeEventListener("abort", onAbort);
		journal.close();
	}
}
export function review(state: string, id: string) {
	const dir = runDirectory(state, id),
		journal = new Journal(state);
	try {
		const record = journal.read(id);
		for (const event of record.events)
			for (const value of Object.values(event.data)) {
				if (
					value &&
					typeof value === "object" &&
					"name" in value &&
					"sha256" in value
				) {
					if (
						typeof value.name !== "string" ||
						!/^(baseline\.json|candidate\.patch|(prompt|response)-[12]\.txt|check-[12]\.json)$/.test(
							value.name,
						) ||
						sha256(readFileSync(join(dir, value.name))) !== value.sha256
					)
						throw new Error("Artifact integrity check failed");
				}
			}
		if (record.state !== "REVIEW" && record.state !== "REJECTED")
			return { record };
		const entry = record.events.findLast((ev) => ev.state === "REVIEW"),
			e = record.events[0]?.data as Enrollment;
		if (!entry || !e) throw new Error("Missing enrollment or review record");
		const diff = readFileSync(join(dir, "candidate.patch"), "utf8");
		const sha = String(entry.data.head);
		if (diff !== patch(join(dir, "candidate"), e, sha))
			throw new Error("Stored patch differs from Git");
		const baseline: Proof = JSON.parse(
			readFileSync(join(dir, "baseline.json"), "utf8"),
		);
		const verified: Proof = JSON.parse(
			readFileSync(join(dir, `check-${entry.data.turn}.json`), "utf8"),
		);
		if (
			verified.revision !== sha ||
			!verified.passed ||
			baseline.revision !== e.base ||
			baseline.passed
		)
			throw new Error("Evidence revision mismatch");
		return { record, baseline, verified, diff };
	} finally {
		journal.close();
	}
}
