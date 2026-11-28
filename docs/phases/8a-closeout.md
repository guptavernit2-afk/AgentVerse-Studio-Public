# Phase 8A · Captain plans for new apps

**PASS. Owner review is pending before Phase 8B.** In two fresh Git repositories the normal **New project → Talk to Captain** flow accepted a plain-language idea, proposed screens, records, examples and file assignments, and persisted the plan decision. The operator supplied only a repository path and the idea. Both repositories began without application source or tests. [Full proposals, run receipts and repository hashes](evidence/phase8a/plans.json)

| Idea | Captain’s proposal | Review outcome |
| --- | --- | --- |
| Workshop signup desk | Show the seated and waiting lists, place the third guest on the waiting list, and promote the first waiting guest after a seated guest cancels. The backend module `server/workshops.js` precedes `client/workshop-signup.js`. | **Rejected** in the browser. The proposed records have a seated-guests field and omit storage for the waiting list. [Captain panel](evidence/phase8a/workshop.png) |
| Rain journal | Record millimeters by date and show a seven-day total. The Captain’s examples give 10 mm for entries of 3 and 7 mm and an error for −3 mm. It proposes `server/rainjournal.js` before `client/rainjournal.html`. | **Pending** on the review project. Before implementation, clarify how the seven-day window is anchored. The proposal uses timestamps as record names and its final client-task sentence ends mid-thought. [Captain panel](evidence/phase8a/rain.png) |

## Rejection and dispatch

The workshop repository started at `git init` on `main` with no commit. The browser test inventoried every file and directory, including the index if present, refs, objects and other Git metadata. Before intake, after planning and after rejection plus reopening, the same **27 entries** hashed to **`6eb2902f385ff69f910082e7a2c625ddeb81cb32d59e77abba80d7cace58a24c`**. No commit or index appeared. The rain repo retained its single README commit `858e756be4ba3669b5fabcb5072d15796ae4b39d`. Both repos finished with their initial inventories. Digest comparisons cover paths, types and file contents.

Both original project states recorded **zero coding reservations, zero coding runs and zero worker directories**. Attempting to start workers or approve an outdated digest returned HTTP 409. Trying to approve the rejected plan also returned 409. On a separate restored copy, approval persisted and dispatch was refused. The original rain plan remained pending throughout the test. [Per-project results](evidence/phase8a/plans.json)

## Runtime and architecture

The approved model budget was $0 in paid inference. The CPU runner was llama.cpp build 12811 using the pinned Qwen2.5-Coder-1.5B-Instruct Q4_K_M. The two final plans used 6 and 6 actual local completions, including bounded retries, totaling 62.0 seconds of model process time. Token usage was unavailable. The browser test hashed each saved prompt and response and independently assembled the displayed plan from the raw responses. Raw prompts, model output, private Git repos and SQLite state remain local.

The workbench accepts both an unborn branch and a clean metadata-only starter. The Captain plans one backend and one frontend module for this app profile. Private SQLite state binds the decision to the exact proposal. Coding, executable test generation and app preview for these new ideas await the next phase. [Design decision](../adr/0013-idea-planning.md)

The implementation added `src/idea-plan.ts`, `src/idea-store.ts`, `web/idea.tsx`, `scripts/idea-e2e.mjs` and `tests/idea.test.mjs`. It extended workspace inspection, project intake, the Town service and view, backup, verification and the offline workflow. The checkpoint leaves the existing dependency lockfile in place.

## Verification

Both lanes used fresh checkouts of implementation commit `327ebb7e467e8164f23902514b29df2beed1a1c8` and the frozen local package cache. Counts below include the foundation tests. Each gate also ran the deliberate protected-test tamper control, which exited 1 at the intended step. Non-TAP browser and model checks are recorded separately in the reports.

| Command and environment | Result | Evidence |
| --- | --- | --- |
| `node scripts/verify.mjs 8a`, Windows, Edge, CPU Qwen and Docker | Exit 0 · 63 counted tests passed, 0 failed, 0 skipped · 18.2 min | [Full gate](evidence/phase8a/windows.json) · [Foundation](evidence/phase8a/windows-foundation.json) · [Tamper denial](evidence/phase8a/windows-fault.json) |
| `node scripts/verify.mjs 8a-offline`, network-disabled Linux container | Exit 0 · 56 counted tests passed, 0 failed, 0 skipped · 0.5 min | [Full gate](evidence/phase8a/linux.json) · [Foundation](evidence/phase8a/linux-foundation.json) · [Tamper denial](evidence/phase8a/linux-fault.json) |
| `pnpm audit --json` using the pinned package manager | Exit 0 · 0 high or critical advisories | [Registry result](evidence/phase8a/dependency-audit.json) |

Windows measured 95.75% line and 82.34% branch coverage across loaded server sources. The full gate also exercised earlier repair, cancellation, isolation, browser, performance and restore checks on their own fixtures. [Coverage](evidence/phase8a/coverage.json)

Several development runs failed scope or example checks. In one, the Captain omitted a required numeric input. In another, a checker treated a weekly total and a seven-day total differently. The final planner scopes filenames by role, requests each behavior separately, and retries a missing quantity once. Both briefs were reused during development. The final run demonstrates these two ideas on fresh repositories. Success on unseen ideas remains unmeasured. The earlier cumulative Windows run on `70fa835` was stopped after the focused trial failed, and the entire gate was rerun on the corrected commit. [Development attempts](evidence/phase8a/development-trials.json)

## Checkpoint and handoff

Recover the tested source with `git worktree add --detach ../agentverse-8a 327ebb7e467e8164f23902514b29df2beed1a1c8`. For the private review projects, reopen the Town service with `STUDIO_PROJECT_STATE` set to the matching saved project-state directory. The release evidence commit adds documentation and captured results. Phase 8B requires a separate owner decision before the workbench can turn an approved idea into executable tests and app code.
