# Phase 8B · Rain journal test review

**The workbench gate passed. The journal baseline is red.** The owner approved Rain Journal revision 2 for test generation and a baseline run. Five executable browser tests ran on the selected README-only commit and all five stopped at the missing page. The owner’s next decision is whether to build against this frozen suite. [Actual TAP](evidence/phase8b/baseline.tap) · [Runnable test source](evidence/phase8b/acceptance.mjs) · [Review panel](evidence/phase8b/review.png)

## Approved corrections

The three timestamp-named record definitions became one type, `RainfallEntry (date, rainfallMm)`. The completed frontend task lets users enter a date and rainfall in millimeters, shows validation errors, and refreshes the entry list and the total for the selected date plus its six preceding dates. The frontend still depends on the backend. The screens, original acceptance examples, file assignments and backend task were preserved. The edit was made through the local review UI. The prior plan is archived by its digest. The owner approved the revised digest `68a683a90229d915f67195fcfe812ed3f01ef5287bdf215cef74bdad1d943ea4`. [Original and corrected fields, approval and hashes](evidence/phase8b/revision.json)

## What ran

The accepted plan used the same CPU Qwen2.5-Coder-1.5B-Instruct Q4_K_M weights and llama.cpp build 12811. The test author made six local completions in 20.97 seconds of model process time. Paid API cost was $0. Token usage was unavailable. Qwen generated the concrete case names, dates, readings and proposed totals. A verifier-owned Playwright driver supplies the actions and assertions. The operator supplied no tests. The independently checked boundary example required one retry when the model predicted 24 mm for two readings totaling 23 mm. [Vectors and inference receipts](evidence/phase8b/baseline.json)

| Generated test | Obligation in the frozen suite |
| --- | --- |
| Open the journal | Show the date, measurement, submit control, entries and total. |
| Record one dated reading | Save 10 mm on January 1, 2023 and display a total of 10 mm. |
| Add two readings | Readings of 3 and 7 mm within the selected week give 10 mm. |
| Reject a negative reading | Submitting −3 mm shows an error, adds no entry and leaves the total at zero. |
| Check both window boundaries | For April 15, 2023, readings at offsets −7, −6, 0 and +1 were 10, 20, 3 and 4 mm. Include 20 and 3 to get 23 mm. |

The verifier ran `node --test --test-isolation=none --test-reporter=tap <private-run>/acceptance.test.mjs` with the pinned Edge/Playwright setup. Each test requested `/client/rainjournal.html` from a read-only loopback view of Git commit `858e756be4ba3669b5fabcb5072d15796ae4b39d`. Each received HTTP 404 and failed its page-load assertion. The result was **exit 1, 0 passed, 5 failed, 0 skipped**. Downstream UI, persistence and arithmetic assertions await an implementation. Before and after the run, all 42 repository and Git metadata entries had inventory hash `c6ff506f730442360151fecd2e841b36533040bb7f3c246d6f0400b8aa831665`. There were zero coding reservations and zero coding runs. The published TAP replaces private machine paths with `<private-run>` and trims trailing spaces. The receipt includes hashes for both the original and public TAP.

The frozen test SHA-256 is `d362cebc366e70f0f16ed4c75fb92d2b67211ac490d9537ea870ad0ae1db3bc4`. An independent clean-checkout replay checked the raw model response hashes, reproduced the exact test bytes and observed all five failures again. On a separate verifier fixture, the same driver passed with an entries list present and failed after its removal. Portable controls also rejected a bad calendar date, an incorrect window total, a changed signed input and stale approval. [Replay and controls](evidence/phase8b/replay.json)

## Engineering checkpoint

Verified implementation `779fdff3ddc71aaf421c53f0420d0c2be1bebf43` adds versioned pending-plan edits, revision-bound generation, a measurement-journal test profile, a trusted browser driver and a persisted review panel. The main additions are `src/journal-tests.ts`, `src/idea-baseline.ts`, `checks/measurement-journal/browser-driver.mjs`, `tests/journal-tests.test.mjs` and `scripts/attest-idea-baseline.mjs`. Changes also cover project intake, the Town server and UI, fresh-repo inspection, offline verification and revision tests. The package lockfile stayed at the previous checkpoint. [Design decision and replay contract](../adr/0014-generated-baseline.md)

| Mandatory check | Observed result | Evidence |
| --- | --- | --- |
| `node scripts/verify.mjs 8b`, fresh Windows checkout, local model, Docker and Edge | Exit 0 · 66 counted tests passed, 0 failed, 0 skipped · 19.6 min | [Full gate](evidence/phase8b/windows.json) · [Foundation](evidence/phase8b/windows-foundation.json) · [Tamper denial](evidence/phase8b/windows-fault.json) |
| `node scripts/verify.mjs 8b-offline`, fresh Linux checkout in a network-disabled container | Exit 0 · 59 counted tests passed, 0 failed, 0 skipped · 0.6 min | [Full gate](evidence/phase8b/linux.json) · [Foundation](evidence/phase8b/linux-foundation.json) · [Tamper denial](evidence/phase8b/linux-fault.json) |
| `pnpm audit --json`, pinned package manager | Exit 0 · zero high and critical advisories | [Advisory report](evidence/phase8b/dependency-audit.json) |

The first Windows attempt stopped when the Phase 1 Docker MOCK case hit its process timeout. The isolation and cancellation case in that same step passed. Docker answered its health check and had no running verifier containers. The complete serial rerun used the identical commit, test cases and timeouts. [First attempt](evidence/phase8b/windows-first-attempt.json)

Counts include the foundation tests. Additional browser and live-model journeys, including the intentional red baseline, have their own receipts. Windows coverage across loaded server sources was 93.57% of lines and 82.01% of branches. [Coverage](evidence/phase8b/coverage.json)

The generator currently supports the dated measurement-journal profile and its documented UI hooks. Future app replay needs isolated data per case. The test source and receipts live outside the target repository. Recover the verified platform with `git worktree add --detach ../agentverse-8b 779fdff3ddc71aaf421c53f0420d0c2be1bebf43`. The final documentation checkpoint adds the captured evidence. App implementation remains pending owner review.
