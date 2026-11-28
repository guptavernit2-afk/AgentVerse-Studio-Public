# Phase 6 · New project and Captain intake

**Result — PASS for the project-intake milestone on the local route.** The browser opened a newly created `weigh-station` Git repository, read a Markdown brief, accepted a typed edit and sent the resulting text to the local Captain. The browser operator reviewed and approved the proposed plan and interface, then dispatched the workers. The same UI displayed their combined tested diff. The owner's original branch and working tree stayed at the baseline. [Run, model receipt and assertions](evidence/phase6-intake/project-live.json) · [Tested patch](evidence/phase6-intake/weigh-station.patch)

## What happened on the fresh repo

The starting commit was `3ea12759bc475dec70fedc4b4a9f083efef42129`. For 800 g gross and 150 g tare, the backend returned 800 instead of 650. The display returned `"650"` where the committed check required `"650 g"`. Across two modules the native tests reported six failures. The Captain's plan assigned the calculation and the presentation to separate coding sessions. Both received their own local Git clones. After the workers' changes all six original cases passed. The integration verifier ran the composed stages on the exact merged tree, including an empty crate and tare exceeding gross weight. All three approved criteria had proof. Guardian reviewed the candidate, then the delivery checker repeated the protected checks at `853c0da665194e75af6311d882a3706a84b8780f`. API spend was $0. The local planner, coding workers and Guardian used Qwen2.5-Coder-1.5B-Instruct Q4_K_M on CPU with llama.cpp build 12811.

[Captain's plan in the browser](evidence/phase6-intake/project-plan.png) · [Combined diff in the browser](evidence/phase6-intake/project-diff.png)

## Verification

| Check | Observed result |
| --- | --- |
| Windows | Fresh clone of `1632138733790bf5cda5ba643dcf33bb6a686f9e`, Node 26.13.1. `node scripts/verify.mjs 6-intake` exited 0. 51 counted tests passed, zero failed or skipped. The live and practice browser runs and historical model replays ran in addition to those tests. [Gate](evidence/phase6-intake/windows.json) · [Foundation](evidence/phase6-intake/windows-foundation.json) · [Intentional tamper failure](evidence/phase6-intake/windows-fault.json) |
| Linux | Same implementation and Node version in a cached Linux container with networking disabled. `node scripts/verify.mjs 6-intake-offline` exited 0. 45 counted tests passed, zero failed or skipped. [Gate](evidence/phase6-intake/linux.json) · [Foundation](evidence/phase6-intake/linux-foundation.json) · [Tamper control](evidence/phase6-intake/linux-fault.json) |
| Proof and recovery | Browser approval state contained zero worker starts. The browser inspected both changed files and exact checks. Reloading and reopening the private state recovered the same integrated SHA and diff. [Live evidence](evidence/phase6-intake/project-live.json) |
| Second repo and typed input | A second newly created repo, `bike-rental`, received a typed-only task. Its one-module rental fee baseline failed two of three tests. The candidate passed all three, and both approved criteria had proof at `82b3bfc510eabb2200597b38d3d06b94e8fcda5a`. This supplemental test stopped at diff review. [Result and patch](evidence/phase6-intake/project-typed.json) |
| Entry points and layout | In Edge, browsing from Home, selecting a folder and pasting the path each reached the repo checks. The new-project form fit a 390-pixel viewport. An unsupported task attachment was rejected and the subsequent Markdown upload was editable. [Entry checks](evidence/phase6-intake/project-entry.json) |
| Coverage | Node measured 96.9% line coverage across loaded server-side sources during the full Windows run. [Per-file results](evidence/phase6-intake/coverage.json) |

## Decisions, failed trials and remaining scope

The initial browser preflight timed out looking for an exact file-name label because the checkbox also displayed the case count. The test now waits for the named checkbox before checking it. The original Windows folder picker process started but the chooser was invisible in the desktop check and timed out. The shipped chooser runs inside the workbench and lists local folders through the authenticated same-origin API. Negative controls cover stale repo revisions, dirty source trees, unknown scopes, unsupported or missing check files, stages that have no shared example, oversize requests and unauthorized commands.

In an early coding attempt the label worker subtracted the tare a second time. Its tests failed and its retry repeated the same candidate. Integration stayed blocked. The stage-scoped worker prompt now identifies the assigned export and the preceding stage's responsibility. The rerun brief also identified backend and frontend responsibilities explicitly. Failed and successful demonstrations used the same committed source and check bytes, tree `a3f01c7eb16da53d9b0fb7fad0326d0bb85b6d68`.

The typed-only bike-rental trial first exhausted its planning attempts by assigning an incompatible role. The planner now restricts code tasks to coding roles and integration tasks to integration, and admits only the valid handoff when the project has a single code stage. The corrected run passed without altering the bike-rental tests.

Implementation and recovery details are in [the intake design](../adr/0010-project-intake.md). The verified changes add the project service, browser form and fresh-repo checks, and extend the existing planner, town server, integration contract and cumulative gate. The server reopens the most recent private project on startup. Keep the state directory and candidate clones together. The workbench currently enrolls supported JavaScript exports with protected tests and case files. Next for Phase 6 are mid-run steering, revision impact, an isolated app preview and export. These remain pending owner review. The hosted Codex Gate 0B remains unrun under the local route.
