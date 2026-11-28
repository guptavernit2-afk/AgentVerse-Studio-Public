# Phase 3 · One tested integration commit

**Result — PASS.** The workbench combined two parcel-desk fixes on a private Git branch. The final target commit is `4466f0f3ac94e3e5aab7d4c55855a412c878007c`. The original target `main` remains clean at `86d7556ba777349250ba0343a7a555cdc5613651`. [Combined diff](evidence/phase3/parcel-integrated.patch) · [Exact-commit test results and recovery record](evidence/phase3/local-replay.json)

| Input | Original output: remaining, badge | Integrated output: remaining, badge |
| --- | --- | --- |
| Capacity 8, reserved 3 | 11, available | 5, available |
| Capacity 8, reserved 8 | 16, available | 0, empty |
| Capacity 3, reserved 5 | 8, available | 0, empty |

The independent verifier read both modules from the merged SHA. It ran the five protected Node tests, five host comparisons on individual functions, and three complete pipeline examples. The host compared both stages of each pipeline result with frozen expectations. The tests ran with the cached Node Docker image, no network and no host mounts. The original branch failed all three pipeline examples.

## Live runs and scope

The local runtime used Qwen2.5-Coder-1.5B-Instruct Q4_K_M with llama.cpp build 12811 (`00d5c142c`) on CPU. The approved paid-API budget and actual spend were both $0.

- **Prior candidates.** In a separate snapshot, the integration service accepted the actual Phase 2 badge and capacity commits under an explicitly adopted contract. Both candidates predated the contract. Their merged SHA is `a74a5601629f39164ca26899c7eacb2180dff585`. [Combined Phase 2 patch](evidence/phase3/phase2-integrated.patch)
- **Fresh candidates.** The gate reused the actual parcel plan and registered the shared interface before dispatch. The gate operator approved it for the disposable fixture. Two real local Qwen workers had overlapping reservations, separate Git branches and scoped instructions. Their tested candidate SHAs are `b008f056a78b2549f32265fe5b1225ca24dbce8f` and `72549421923319cd219709d1a61bd6f98a653a0f`. The integration worker is deterministic Git and verification code. Both generated modules were matched against their source transcripts. The paid API cost was $0.
- **Contract and handoff.** Each handoff binds the sender's task, receiver, path, run, candidate SHA and approved interface digest. The service checks those records, each commit in the candidate history, and the verified merged tree. [Frozen parcel interface](../../checks/parcel-interface.json) · [Decision record and CLI](../adr/0007-git-integration.md)

## Mandatory checks

Fresh Windows and Linux clones tested workbench revision `3f20ea8adcd834f786c4bc9d59168bf92c02a7b1`. The toolchain used Node 26.13.1, pnpm 11.25.0 and Gitleaks 8.30.0. The cumulative gates include frozen offline install, lint, strict typecheck, build, previous phase regressions, secret scans and the protected-suite failure control. Linux runs the portable gate in a cached, network-disabled container. Windows also runs the Docker fault tests and independently replays the saved model outputs.

| Environment | Command | Exit | Tests |
| --- | --- | --- | --- |
| Windows x64 with the local Docker engine | `node scripts/verify.mjs 3` | 0 | 39/39 passed, zero failed or skipped |
| Linux x64 | `node scripts/verify.mjs 3-offline` | 0 | 35/35 passed, zero failed or skipped |

[Windows gate](evidence/phase3/windows.json) · [Linux gate](evidence/phase3/linux.json) · [Windows Phase 0A](evidence/phase3/windows-0a.json) · [Linux Phase 0A](evidence/phase3/linux-0a.json) · [Windows tamper control](evidence/phase3/windows-fault.json) · [Linux tamper control](evidence/phase3/linux-fault.json)

## Faults and recovery

- A real same-line Git conflict left unmerged index entries in the staging workspace. The safe integration branch and original branch retained their base SHAs.
- Moving the original repo's HEAD or unexpectedly advancing the private integration branch rejected the stale proposal. An intervening edit to a protected test was detected even when the candidate restored that test before its final commit.
- Stale approvals, unknown exports, invalid stage lists, unauthorized fields, corrupted contract bytes and a contract change after dispatch were rejected. Missing candidate handoffs blocked the integration reservation.
- Two individually passing component suites produced a failing composed example in the deterministic Docker control. The service persisted the failed proof, quarantined the staging commit and left the integration branch at the base.
- The live fault injector exited with code 86 after Git moved the branch and before SQLite committed completion. The restarted service found the persisted promotion intent and the actual verified HEAD. A repeated reconciliation preserved the branch reflog and recorded one completion event. The full Windows gate independently repeated this crash using a separate MOCK fixture and the final compare-and-swap implementation.
- An initial sandboxed Windows run could not initialize Git's MSYS local fetch helper. Native Windows and network-disabled Linux both ran the Git controls successfully.

## Checkpoint, limits and remaining work

The implementation lives in `src/contracts.ts`, `src/integration-ledger.ts`, `src/merge-git.ts` and `src/integration.ts`. The mission CLI, SQLite schema, worker enrollment and attempt branches were extended. The three Phase 3 fixture/test files and `scripts/attest-phase3.ts` cover Git, database recovery and behavioral replay. The branch `phase3-local` holds the implementation checkpoint and its companion evidence commit. The CLI can reopen the private mission or print its merge workspace ID for inspection. Keep the private SQLite journals and Git clones together for local recovery.

Phase 3 supports one repository, independent single-module coding tasks and a linear composition of named JavaScript exports over JSON data. The parcel demonstration covers function-level behavior. Browser UI, HTTP integration, and conflict repair beyond quarantine require further work. The original hosted Codex Gate 0B remains NOT RUN under the approved local-only route.

Four MVP milestones remain. Phase 4 adds requirement-to-proof tracking and review. Phase 5 adds the workbench UI. Phase 6 adds steering, preview and delivery. Phase 7 covers hardening and release evaluation. Phase 8 is post-MVP. Phase 4 requires a separate owner decision.

## Phase closeout record

| Field | Record |
| --- | --- |
| Phase | 3 — Collaboration, versioned contracts and Git integration |
| Result | PASS on the approved local route |
| Scope | Two independent fixes, scoped handoffs and one tested integration commit in a disposable target |
| Files | 10 additions and 11 modifications in the verified implementation. Run `git show --name-status 3f20ea8` for the complete list. |
| Decisions | ADR 0007 specifies contract approval before dispatch, explicit adoption of older candidates, conflict quarantine and recoverable Git promotion. |
| Verification | Both cumulative commands exited 0. See Mandatory checks for commands, counts and evidence. |
| Live runtime | Local Qwen2.5-Coder-1.5B-Instruct on CPU produced both changes within the $0 paid-API budget. |
| Negative tests | Conflicts, stale references, contract tampering, failed composition and interrupted promotion are recorded under Faults and recovery. |
| Known limitations | Single-repository JavaScript function pipelines. Conflicts require human review. Hosted Gate 0B is unexecuted. |
| Checkpoint | Workbench `3f20ea8` on `phase3-local`. Use a separate checkout of that SHA to reproduce the code. Reopen the saved private state and follow the ADR's `reconcile` command to recover an interrupted promotion. |
| Next | Phase 4 links each acceptance criterion to a candidate, an independent check and a review. Awaiting owner approval. |
