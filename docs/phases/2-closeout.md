# Phase 2 · Local planning and task orchestration

**Result — PASS.** The parcel-desk mission produced two independently verified candidate commits. An unfamiliar library-kiosk brief produced a three-task proposal on its first local model turn with the final planner. The kiosk mission remains unapproved with zero worker starts.

## Owner review

| Parcel task | Baseline failures | Independently replayed candidate | Review |
| --- | --- | --- | --- |
| Show the correct customer badge | Zero remaining displayed `available`. One of two tests failed. | `53b64bb9cbc14b9579638cebdad04ea9963f2e39`, 2/2 Node tests and 2/2 host comparisons passed. | [Badge patch](evidence/phase2/badge.patch) |
| Compute free lockers | Capacity plus reservations gave 11 for (8, 3). All three tests failed. | `8c82c0e27d5a515dd6c0bac272557708044690b8`, 3/3 Node tests and 3/3 host comparisons passed. | [Capacity patch](evidence/phase2/reserve.patch) |
| Verify the customer handoff | Requires both prerequisite changes to be integrated. | Pending. No integration worker or merge ran. | Inspect the dependency edges in the live evidence. |

Each code change took one Qwen turn. Both isolated clones descend from `86d7556ba777349250ba0343a7a555cdc5613651`. The replay matched both raw model responses to their committed blobs and re-enrolled the original clean repo. The registered test and case-file hashes matched at both revisions. Worker reservations overlapped for about 14.6 seconds. The verifier also exercised concurrent dispatch in separate OS processes with an explicitly labeled MOCK integration state. [Model plans, approval events, Git diffs and test output](evidence/phase2/local-replay.json)

## Scope and decisions

The CLI supports plan, revise, approve, start, cancel, recover, and show. Requirement and criterion snapshots are versioned with the plan and its digest. SQLite transactions reserve budgets, bind each worker to its lease, fence late results and record events. The headless view reports scope, dependencies, worker IDs, candidate SHAs and blockers. A live coding task reaches review after the supervisor reopens independent Phase 1 evidence. The real integration service is a Phase 3 deliverable.

The general-purpose planner chooses roles, goals, one registered acceptance example per task and dependency edges. The host supplies the check registry and allowed examples. An owner supplies the integration acceptance example as part of the brief. The final structured output uses one key per registered check. Planning and coding both use the cached Qwen2.5-Coder-1.5B-Instruct Q4_K_M weights with llama.cpp build 12811, commit `00d5c142c`. The provider spent $0 in paid API credits.

The gate operator approved only revision 3 of the disposable parcel fixture, digest `fd9a40c3d07282122192078dc0a68b359761ceb0908940e8a354e2a6ea30ed79`. The earlier two revisions received no worker reservations. The library plan used the final grammar and stopped before approval. In that plan the role assignments and check bindings were valid, but some goal descriptions restated particular sample values. The owner still needs to review whether the goals cover the full brief. [Architecture, limits, private storage and CLI commands](../adr/0006-local-missions.md)

## Failed trials and negative controls

The first parcel proposal used a vague integration criterion. The second copied the badge criterion into the backend task. Neither was approved. The next planner experiment produced two invalid proposals and exhausted its correction budget. Binding each task to a frozen acceptance example produced the exercised parcel plan. On the weather brief, an earlier array-based schema allowed duplicate task IDs. The validator rejected both proposals. After changing the schema to use one key per check, the same weather brief passed. The library brief then tested the finished planner on an additional repo. All three repos were created locally for this work. The private transcripts are available in their fixture state directories. [Attempt hashes, durations and validation errors](evidence/phase2/planner-trials.json)

The mandatory offline controls rejected malformed plans, unknown roles/checks, out-of-scope fields, missing dependencies, cycles, invalid or cross-task criteria, stale approvals, forged success and late completions. They exercised two overlapping worker processes, racing duplicate starts, enforced capacity and budget, cancellation, crash recovery and blocked integration. A Windows sandbox run initially failed because Git and Node returned different capitalization for the same temp directory. Native canonical path comparison fixed it. The sandbox test, native Windows lane and Linux lane all passed afterward.

## Verification

Fresh clones tested implementation commit `3b1fd549ef7042b305bb6f4494ba4fbb2efcde8c` using Node 26.13.1, pnpm 11.25.0 and Gitleaks 8.30.0. Both cumulative gates ran the frozen offline install, lint, strict typecheck, build, secret scans, previous offline checks and the protected-suite tamper control. The injected gate failed with exit 1 on each OS as required.

| Lane | Command and exit | Observed result |
| --- | --- | --- |
| Windows x64 with the local Linux Docker engine | `node scripts/verify.mjs 2`, exit 0 | 31/31 automated tests, 0 skipped. Replayed the Phase 1 pagination candidate, both Phase 2 candidates, and both real mission transcripts. |
| Linux x64 in the cached offline CI image | `node scripts/verify.mjs 2-offline`, exit 0 | 29/29 automated tests, 0 skipped. Live model and nested Docker replay belong to the Windows host lane. |

[Windows gate](evidence/phase2/windows.json) · [Linux gate](evidence/phase2/linux.json) · [Windows Phase 0A](evidence/phase2/windows-0a.json) · [Linux Phase 0A](evidence/phase2/linux-0a.json) · [Windows tamper control](evidence/phase2/windows-fault.json) · [Linux tamper control](evidence/phase2/linux-fault.json) · [Phase 1 live regression](evidence/phase2/prior-live-replay.json)

## Files, checkpoint and recovery

The main additions are `src/planner.ts`, `src/missions.ts`, `src/mission-runner.ts`, `scripts/mission.ts`, `scripts/attest-phase2.ts`, and `tests/phase2.test.ts`. Existing changes share the pinned model transport and suite parser, bind worker enrollment to approved Git scope, and extend the cumulative gate and offline workflow. The platform implementation and sanitized evidence live on the local `phase2-local` branch. A fresh checkout at the implementation SHA reproduces the code. The private state directories preserve the SQLite journals, raw transcripts and candidate clones. Reopen the parcel mission by its ID `e5568a68-2acd-42db-ba2e-0ce1fc8f4d90`. Uncertain supervisors remain quarantined for inspection and cannot automatically redispatch work.

GitHub `main` was read back at `402b1db701efa9b3570b8736d108b43b0bd88285`, an empty publication marker with the same tree as the approved Phase 1 checkpoint `0cdf4570589942bcc21a9847fcb93c7685306296`. Before pushing, the sole workflow was inspected and the marker included GitHub's documented `[skip actions]` instruction. The authenticated repository Actions API subsequently returned zero push workflow runs for the published SHA. Phase 2 is local for owner review. Hosted Codex Gate 0B remains NOT RUN under the approved local route. Phase 3 requires separate approval.
