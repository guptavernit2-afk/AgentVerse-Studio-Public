# Phase 8C · Rain Journal build review

Rain Journal records rainfall in millimeters against an observation date. A second date selects the end of a seven-day total. The list retains observations outside that window. The owner-approved revision was `68a683a9`. The original repository stayed clean at `858e756be4ba3669b5fabcb5072d15796ae4b39d`.

## Candidate and evidence

| Item | Verified value |
| --- | --- |
| Rain Journal review commit | `173b33429c6e133a6848183efeb1fbce1b5f0ffb` |
| Tested diff against the original | 5 app files, 178 insertions, SHA-256 `bd4f5a3f274a678b5339e200094fab7b6fa64e218c876b3a0f63767bfb6be19d` |
| Frozen suite | SHA-256 `d362cebc366e70f0f16ed4c75fb92d2b67211ac490d9537ea870ad0ae1db3bc4` |
| Workbench implementation | `f9c78e8e77eb74e6b10ec623ed278bb61a29dbca` |
| Local inference | Qwen2.5-Coder-1.5B-Instruct Q4_K_M, CPU llama.cpp build 12811, 10 backend and 13 frontend calls |

All five Edge cases passed. Each case had its own network-disabled, non-root container and empty SQLite database. Tests exercised opening the journal, recording 10 mm, summing 3 and 7 mm, rejecting a negative reading and handling both seven-day boundaries. The last case recorded four dated readings and expected 23 mm. The runnable suite is byte-identical to the Phase 8B baseline. [Frozen source](evidence/phase8b/acceptance.mjs) · [Red baseline](evidence/phase8b/baseline.tap) · [Passing TAP](evidence/phase8c/browser.tap)

A separate process-restart probe recovered three same-day readings of 0, 1.25 and 2.5 mm from SQLite and returned 3.75 mm. It rejected an impossible calendar date, a negative amount, null and an empty string. An independent replay applied the patch to a fresh clone and compared the resulting Git tree to the tested commit. Git warned about carriage returns in the generated files. The applied bytes produced the exact tested tree. [Replay](evidence/phase8c/replay.json)

## What the agents needed

The immutable plan and baseline authorize the build in a separate checkout. The local backend worker produced the database layer and HTTP adapter. The local frontend worker produced the HTML, browser logic and stylesheet. The reviewer supplied explicit SQL and API guidance, HTML and request-handler scaffolding, and targeted corrections for the date-row rendering and missing return of the parsed POST body. This run required reviewer intervention. Each recorded source file can be reproduced from a local model response and checked against its Git blob.

Two candidates failed HTTP startup. The following candidates passed 0/5, 1/5 and 2/5 browser tests before the candidate above passed 5/5. The initial failing suite, local prompts and responses, intermediate candidate commits, full diff and transient browser targets live in the private local workspace. [Attempt history and successful model receipts](evidence/phase8c/build.json)

## Workbench changes

The implementation adds `src/journal-candidate.ts`, `src/journal-code.ts`, `src/journal-verify.ts`, two build and attestation CLIs, and `tests/journal-build.test.mjs`. It updates the idea store and its review panel, the local inference output budget, and the cumulative gate entry points. The workbench and generated app are separate Git histories. [Decision and verification boundary](../adr/0015-journal-build.md)

## Review and recovery

Open the approved Rain Journal plan in the local workbench. Expand **Tested diff** or choose **Start tested preview**, then **Open Rain Journal preview**. The review pane displays the exact patch bytes. Preview requests run against a snapshot of the tested commit on a separate loopback origin. The preview database is disposable and expires after five idle minutes. Restarting the app process within a running container preserves entries. Opening a new preview creates a fresh data directory.

The build CLI is `node scripts/journal-build.mjs draft|repair|verify <private-state> <approved-digest>`. A targeted repair additionally takes an allowed app path and reviewer feedback. The CLI currently implements the Rain Journal contract. The review checkout and the owner’s original are separate. To recover the workbench implementation, run `git worktree add --detach ../agentverse-8c f9c78e8e77eb74e6b10ec623ed278bb61a29dbca`. The app remains on its local review branch pending owner approval.

## Mandatory verification

**PASS.** The approved budget was $0 in paid model and runner fees. All inference ran locally.

| Environment | Command | Exit | Passed / failed / skipped | Duration | Evidence |
| --- | --- | --- | --- | --- | --- |
| Fresh Windows checkout, local Docker, Edge and Qwen | `node scripts/verify.mjs 8c` | 0 | 68 / 0 / 0 | 27.8 min | [Gate](evidence/phase8c/windows.json) · [Foundation](evidence/phase8c/windows-foundation.json) · [Tamper control](evidence/phase8c/windows-fault.json) |
| Fresh Linux checkout, network-disabled container | `node scripts/verify.mjs 8c-offline` | 0 | 61 / 0 / 0 | 0.8 min | [Gate](evidence/phase8c/linux.json) · [Foundation](evidence/phase8c/linux-foundation.json) · [Tamper control](evidence/phase8c/linux-fault.json) |

The counted tests include the foundation suites. The Windows gate separately ran the five frozen journal cases and the persistence, UI, replay and recovery checks. Both platforms ran the protected-suite tamper controls. The pinned package manager returned exit 0 from `pnpm audit --json` with zero advisories. Windows coverage across loaded server sources was 92.34% of lines and 81.51% of branches. [Dependency audit](evidence/phase8c/dependency-audit.json) · [Coverage](evidence/phase8c/coverage.json)
