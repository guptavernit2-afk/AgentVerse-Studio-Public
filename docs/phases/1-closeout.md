# Phase 1 · A tested local Git diff for owner review

**Result — PASS.** The workbench produced a real, unmerged candidate for a separate local pagination repo created for this trial. The owner’s next decision is whether to accept the diff.

| Check at exact target revision | Baseline `6d5b1c9` | Candidate `33f37b6` |
| --- | --- | --- |
| Checked-in Node regression suite | 4 passed, 2 failed, exit 1 | 6 passed, 0 failed, exit 0 |
| Independent host comparisons including the precision case | 4 passed, 3 failed | 7 passed, 0 failed |
| Source paths changed relative to baseline | — | `src/page-count.mjs` only |

[Open the exact patch](evidence/phase1/page-count.patch) or [read the independent replay with both TAP runs](evidence/phase1/local-replay.json). The test module and original cases have identical digests at both revisions. The verifier matched the model's extracted JavaScript to the Git blob byte for byte. The original `main` remained clean at `6d5b1c94ddab6b3d027f1db4be4596ad2cb92158`. The separately retained candidate is `33f37b61020d6c781030d8a9c37ec77a3b9eeaa8`.

## Scope, files and architectural decisions

This checkpoint implements single-developer local repo enrollment, an independent worker clone, a bounded provider interface, offline Qwen inference, a deterministic test provider, separate verification processes, SQLite persistence, cancellation, conservative restart recovery, and CLI review, export and rejection. The implementation is in `src/{workspace,journal,local-process,check,workbench}.ts` and `scripts/studio.ts`. Gate additions are in `tests/phase1*.ts`, `scripts/attest-phase1.ts`, `scripts/verify-phase1.mjs` and the existing offline workflow. The shared module extractor preserves the old label adapter. The protected Phase 0 tests and PRD are unchanged. [Architecture, input contract and commands](../adr/0005-repo-workbench.md)

## Live runtime and failed proposals

The cached Qwen2.5-Coder-1.5B-Instruct Q4_K_M model ran on CPU using llama.cpp build 12811, commit `00d5c142c`. Paid API spend was $0. Three separate runs each produced one real model response. In the final run generation took 3.538 seconds. No human edited the generated source. All native repo tests ran inside the digest-pinned non-root Node container on local Docker Engine 29.9.2.

The first bug report described the missing final page. Against the original branch, 21 items with page size 10 produced 2 instead of 3, and 4 items produced 0 instead of 1. The first model candidate passed all six tests. An independent check then found that 9,007,199,254,740,991 items with a page size of 2 produced 4,503,599,627,370,495 instead of 4,503,599,627,370,496. The second proposal repeated that error after receiving the counterexample. Both earlier SHAs still fail the expanded verifier. [Earlier model diffs and observations](evidence/phase1/earlier-candidates.json)

For the final run the supervisor pinned that one extra case before inference. The original repo, Node tests and six cases were left intact. The final issue description explicitly instructed Qwen to divide first and then round the quotient upward. Its response retained an unnecessary but harmless explicit zero guard. [Pinned supplemental case](evidence/phase1/precision.cases.json)

## Mandatory verification and negative controls

All lanes tested platform checkpoint `37241127ff74609f945b05dff1b80cbcb1303969` in fresh clones. Node 26.13.1, pnpm 11.25.0 and Gitleaks 8.30.0 ran from prepared local caches. Frozen install, lint, strict typecheck, compiled build, compiled fixture replay and secret scans passed. No mandatory tests were skipped, cancelled or marked TODO.

| Environment and command | Exit | Observed result |
| --- | --- | --- |
| Windows x64, `node scripts/verify.mjs 1` | 0 | 11 prior tests, 9 Phase 1 offline tests, 2 Docker control tests and a separate exact-commit replay passed |
| Linux x64 in offline WSL2 Docker, `node scripts/verify.mjs 1-offline` | 0 | 11 prior tests and 9 Phase 1 offline tests passed |
| `node scripts/check-gate-failure.mjs`, invoked in both lanes | 0 | Both injected gates exited 1 at the protected-suite check |

[Windows full gate](evidence/phase1/windows.json) · [Linux offline gate](evidence/phase1/linux.json) · [Windows cumulative checks](evidence/phase1/windows-0a.json) · [Linux cumulative checks](evidence/phase1/linux-0a.json) · [Windows tamper](evidence/phase1/windows-fault.json) · [Linux tamper](evidence/phase1/linux-fault.json)

Both OS lanes rejected dirty enrollment, traversal, linked directories, editing the protected test, an unexpected worker change, duplicate dispatch IDs, stale state transitions, corrupted event sequences and invalid JSON. A timeout reaped the actual controlled child process. A separate CLI cancelled an active process before candidate creation. A new process recovered an exited supervisor as `NEEDS_ATTENTION` without dispatch. A reopened journal rejected a modified patch. The Windows Docker lane also inspected isolation on a running Linux container, cancelled it, and verified removal. The Docker-backed MOCK control used a different milliseconds conversion repo. The release replay inspected the final **LOCAL_QWEN** transcript and reran the actual pagination files.

## Limitations, checkpoint and review

Phase 1 supports one dependency-free JavaScript module and checked-in tests that can run with the three selected files. This was a purpose-built separate repo. Three real model turns and human diagnostic guidance were needed to cover the precision case. Cancellation controls used a supervised test process and an actual running verifier container. Abrupt termination during live model inference was not exercised. Hosted Codex Gate 0B remains **NOT RUN** under the owner-approved local-only route.

The owner can reopen run `3f8a9f70-8585-4d48-9488-8e4a608262f4` with the CLI and the existing private state directory. The candidate lives on its detached commit in that run's independent clone. The exported patch has SHA-256 `dde760d41771fda6294b9a78902089f50f631ff9d9c383b9a64e9c4f0cce02df`. The platform implementation can be inspected in a fresh clone at `3724112`. This companion evidence checkpoint adds only documentation and observations. Phase 2 awaits a separate owner decision.
