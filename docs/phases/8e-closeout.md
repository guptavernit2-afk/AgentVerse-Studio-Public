# Phase 8E · Blind trial of the frozen Build button

**FAIL. Neither of the two approved apps qualified for a working preview.** Each received one Build request and three tested candidates. Each final patch reproduced the failure when applied to an empty repository. Both original targets still point to their clean starting commits.

| App and approved plan | Final candidate | What the owner can review |
| --- | --- | --- |
| Radio Cue Clock · `f6687b4e` | `fc2149bd4d089ce7a1e780c5653efeea9d8150b9` | [Tested diff](evidence/phase8e/cue-clock.patch) · [Round 3 screenshot](evidence/phase8e/cue-clock-round3.png) · [Rounds and replay](evidence/phase8e/cue-clock.json) |
| Print Ticket Desk · `736408a1` | `6904afeb165fc588e8561cda5028871c8e7472ff` | [Tested diff](evidence/phase8e/ticket-desk.patch) · [Round 1 screenshot](evidence/phase8e/ticket-desk-round1.png) · [Rounds and replay](evidence/phase8e/ticket-desk.json) |

## What failed

**Radio Cue Clock.** The first candidate rendered zero seconds as `00:00`. The final repair padded the entire input to a minimum of two characters. Entering `125` displayed `125`, and entering `-1` displayed `-1`. Blank input was the only passing API example. In the independent cases, `3600` displayed `3600` and `music` displayed `music`.

**Print Ticket Desk.** The first candidate issued a ticket and detected its duplicate across process restarts. Redeeming an unknown ticket displayed `Already redeemed`. In round two, issuing a valid ticket returned HTTP 400. The final repair generated `return String(a + );` in the backend. Node rejected the file at line 5, and the final candidate failed startup in both independent replays. The screenshot shows the unknown-ticket defect in **round one**. The final candidate could not render a page.

| App | Round | Passed API examples | Passed browser examples | First observed failure |
| --- | --- | --- | --- | --- |
| Clock | 1 | 1 of 7 | 0 of 7 | Zero displayed as `00:00`. |
| Clock | 2 | 0 of 7 | 0 of 7 | Zero displayed as `00`. |
| Clock | 3 | 1 of 7 | 0 of 7 | Six API examples failed. The first browser example failed and six were NOT RUN. |
| Ticket Desk | 1 | 5 of 8 | 2 of 8 | Redeeming unknown Oak displayed `Already redeemed`. |
| Ticket Desk | 2 | 1 of 8 | 0 of 8 | Issuing Maple returned HTTP 400. |
| Ticket Desk | 3 | 8 NOT RUN | 8 NOT RUN | Startup failed before the first example. |

The browser verifier stops at its first failure. Both Build requests returned HTTP 409 after round three. Both workbenches withheld the tested-preview control.

## Freeze, approval and custody

The trial ran from a clean detached checkout of `8aaad684abd771f58c41cddd81bf2311e1768bc4`. Before the local Captain drafted either plan, the coordinator recorded SHA-256 digests of the two briefs and both sets of held-out cases. Each target began as a separate empty Git repository. The owner approved the Captain's exact plan digest for each app. The preselected cases stayed outside the briefs, agent prompts and repair feedback. [Freeze record](evidence/phase8e/freeze.json) · [Briefs](evidence/phase8e/briefs.json) · [Held-out cases](evidence/phase8e/review-cases.json)

The CPU workers used Qwen2.5-Coder-1.5B-Instruct Q4_K_M with llama.cpp build 12811. Per app, they generated the backend and frontend, followed by two local reviewer diagnoses and two backend repairs. The frozen runner compiled the structured repair responses into JavaScript. The coordinator compared the preserved prompt, response, review and source hashes with the receipts. No manual app edits occurred. Paid API and runner charges were $0. Token counts were unavailable.

## Independent verification

For each app, the verifier applied the diff to a fresh clone of its untouched original. It compared the resulting full Git tree with the tested candidate tree, then ran the public and held-out examples on independent instances using the frozen API and Edge browser checks. Ticket Desk's API harness restarts a healthy process between steps. A second replay rebuilt each tree from the review artifacts alone.

| Command or check | Exit or result | Observation |
| --- | --- | --- |
| `node docs/phases/evidence/phase8e/replay.mjs cue-clock` | 1 · FAIL | Public API 1 pass, 6 fail. Public browser 1 fail, 6 NOT RUN. Held-out API 5 fail. Held-out browser 1 fail, 4 NOT RUN. |
| `node docs/phases/evidence/phase8e/replay.mjs ticket-desk` | 1 · FAIL | Both startup checks failed. All 8 public and 8 held-out examples in each lane were NOT RUN. |
| `node --check server/operation.mjs` in each replay | Clock 0 · Ticket Desk 1 | Ticket Desk produced `SyntaxError: Unexpected token ')'`. |
| Both final patch trees | Matched | Clock `4a8fd995286e3ce281f3bdfb02abb81e68cf5c6b`. Ticket Desk `690e20d860b43eed58a8a66da0c8f57febc78caa`. |

## Frozen workbench regressions

The platform regression suites include Gate 0A's unit, integration and security counts. Scripted browser journeys and intentional fault controls have individual exit results in the linked records.

| Environment | Command | Exit | Passed / failed / skipped | Evidence |
| --- | --- | --- | --- | --- |
| Windows, Edge, Docker and local CPU Qwen | `node scripts/verify.mjs 8d` | 0 | 71 / 0 / 0 | [Windows gate and fault control](evidence/phase8e/windows-gate.json) |
| Linux, network-disabled container | `node scripts/verify.mjs 8d-offline` | 0 | 64 / 0 / 0 | [Linux gate and fault control](evidence/phase8e/linux-gate.json) |

## PRD checkpoint

| Field | Outcome |
| --- | --- |
| PHASE | 8E · Blind Build trial |
| RESULT | FAIL for both trial apps. |
| SCOPE | Two fresh single-page form briefs, individual owner approvals, one Build each, bounded local repair, independent replay and owner review. |
| FILES | Phase closeout, original briefs and freeze hashes, independent cases, tested patches, app receipts, failure screenshots, regression evidence and standalone replay command. Workbench implementation stayed at the freeze revision. |
| DECISIONS | ADR 0004 and ADR 0016. The selected tasks exercise duration formatting and ticket-state transitions. Both fit the existing form profile. |
| VERIFICATION | Replays and commands above. The two approved digests, original commits, worker and reviewer receipts, tested revisions and case outcomes appear in each app's evidence file. |
| LIVE RUNTIME | LOCAL_QWEN, CPU llama.cpp build 12811, $0 paid APIs. Deterministic regression fixtures are labeled MOCK. Codex Gate 0B was NOT RUN. |
| NEGATIVE TESTS | Empty original pages returned 404. Both mandatory app gates failed and withheld previews. The cumulative verifier also injected a protected-suite change in a disposable clone. |
| KNOWN LIMITATIONS | The frozen repairs failed to generalize to these two briefs. The sample contains two apps. Trial coverage ends at the first failed browser example or at failed startup. |
| CHECKPOINT | Recover the frozen workbench in a new directory with `git worktree add --detach ../agentverse-8e 8aaad684abd771f58c41cddd81bf2311e1768bc4`. The checked-in patches and replay commands reproduce the tested trees. |
| NEXT | Stopped for owner review. |
