# Phase 8D · Approved form builds

The Build button produced two local apps from owner-approved plans. In each final run, the first candidate failed, the local repair workflow proposed a new backend, and the second candidate passed the API and browser walkthroughs. Both original repositories retained their clean, empty starting commits. The apps are ready for owner review.

| App | Approved revision | Tested app commit | Approved checks | Additional review inputs | Evidence |
| --- | --- | --- | --- | --- | --- |
| Seed Tray Planner | `04f997b6` | `d7f64920c9c6b899eba3bc2a50cdae79b6a76dbd` | 7 API and 7 browser | 5 API and 5 browser | [Tested diff](evidence/phase8d/seed-trays.patch) · [Working preview screenshot](evidence/phase8d/seed-trays.png) |
| Shelf Finder | `b9869601` | `e71bbbe2ce8ec5f48e2083e4bc9c7b9781169527` | 7 API and 7 browser | 7 API and 7 browser | [Tested diff](evidence/phase8d/shelf-finder.patch) · [Working preview screenshot](evidence/phase8d/shelf-finder.png) |

## Plans and repair evidence

Seed Tray Planner rounds positive whole-number requests up to complete trays. Its first candidate treated 2.5 seedlings as 2. Shelf Finder saves and finds local SQLite records. The owner requested a revision before approving it. Revision 2 folds item-name case, trims whitespace and preserves the saved shelf when a move is invalid. Its first candidate redeclared a variable and failed the startup check. The successful shelf build recovered the saved location across process restarts.

The local CPU Captain and workers used pinned Qwen2.5-Coder-1.5B-Instruct Q4_K_M and llama.cpp build 12811. Each final Build used a backend submission, a frontend submission, a reviewer diagnosis and a backend repair. The workbench supplied the server, browser binding, stylesheet and function signature. For repairs it constrained validation and key/value choices to combinations consistent with the approved examples, then compiled the worker's declarative response into JavaScript. The calculator's arithmetic expression came from the model. The model process could neither change the verifier nor publish a passing receipt. Paid API and runner charges were $0. Token usage was unavailable. [Plans, commits, model receipts and failed attempts](evidence/phase8d/apps.json)

Four earlier Build invocations per app exhausted the three-round budget during development. The workbench was improved using those observed failures. These two ideas were used in calibration. The final runs completed through the UI without manual changes to the candidate source. The independently held-out inputs included 89 seedlings in 16 cells, a fractional tray capacity, padded and mixed-case item names, two stored items and a rejected overwrite. [Independent replay](evidence/phase8d/replay.json)

## Scope, files and decisions

The new project form offers **Buildable form app**. Captain proposes fields, actions, saved data and an ordered walkthrough. Editing the brief produces a new digest. Build becomes available after approval. The local workbench displays the passing commit, exact patch, attempt history and a restartable preview. Each preview has its own disposable store and expires after five idle minutes.

Implementation spans the form planner, build runner, verifier, repair constraints, protected runtime assets, idea store, Town review UI and cumulative gate. The repository includes regression controls and a two-patch replay with additional review cases. The existing dependency lockfile was used throughout. [ADR 0016](../adr/0016-approved-form-build.md)

## Verification

The independent replay applied both patches to fresh clones and matched the resulting Git tree IDs before running either app. Git reported CRLF whitespace warnings in the generated HTML. Both patched trees matched byte for byte. Edge compared each workbench diff with the tested Git patch, then used all seven actions in the running preview. The ordered walkthrough and the API checks ran in separate instances. [Checks and tree IDs](evidence/phase8d/replay.json)

Read the acceptance counts above as app-level observations. Deterministic fixture tests in the workbench gates are labeled MOCK. Codex Gate 0B was NOT RUN. A new online dependency advisory refresh was BLOCKED. Automatic approval review denied sending dependency names and versions to a registry. The prior phase's audit is historical and its package manifest and lockfile match this revision.

## Checkpoint and recovery

The implementation is `c94fdf13d595fdec7cc623a09a772d1f70bd95e1`. Use `git worktree add --detach ../agentverse-8d c94fdf13d595fdec7cc623a09a772d1f70bd95e1` to recover it. To reopen an app, launch the local Town with its private project state and select **Captain plan → Start tested preview**. The two private review states are separate. The owner can review either app independently. Further product phases and integration of the app candidates require a separate decision.

## PRD checkpoint

| Field | Outcome |
| --- | --- |
| PHASE | 8D · Build an approved local form app |
| RESULT | PASS for both cumulative gates and both tested app diffs. Fresh registry audit BLOCKED. |
| SCOPE | Two owner-approved form apps with local repair, exact diff and disposable preview. Owner review is pending. |
| FILES | Form planning, repair, verification, Town intake and review, runtime templates, cumulative gates and sanitized evidence. |
| DECISIONS | ADR 0016. The local worker receives a constrained repair grammar after a failed backend check. |
| VERIFICATION | Fresh Windows and Linux checkouts of the implementation revision below. The standalone patch replay also exited 0. |
| LIVE RUNTIME | LOCAL_QWEN · CPU llama.cpp build 12811 · $0 paid APIs. Each final run had three coding calls and one advisory model call. |
| NEGATIVE TESTS | Earlier development Builds failed. Both final Builds retained their failed first candidate. MOCK controls denied stale and unapproved dispatch. Both protected-test tamper checks exited 1 at the expected step. |
| KNOWN LIMITATIONS | Bounded single-page forms and SQLite key/value records. Trial briefs were used to develop the repair mechanism. Preview data expires with its instance. Codex Gate 0B NOT RUN. |
| CHECKPOINT | Local implementation `c94fdf13d595fdec7cc623a09a772d1f70bd95e1`. Recovery command above. Both app trees remain in their private review repositories. |
| NEXT | Stop for the owner's review of both apps. |

| Environment | Command | Exit | Passed / failed / skipped | Elapsed | Evidence |
| --- | --- | --- | --- | --- | --- |
| Windows · Edge, Docker and CPU Qwen | `node scripts/verify.mjs 8d` | 0 | 71 / 0 / 0 | 21.0 min | [Gate](evidence/phase8d/windows.json) · [Foundation](evidence/phase8d/windows-foundation.json) · [Fault control](evidence/phase8d/windows-fault.json) |
| Linux · network-disabled container | `node scripts/verify.mjs 8d-offline` | 0 | 64 / 0 / 0 | 0.8 min | [Gate](evidence/phase8d/linux.json) · [Foundation](evidence/phase8d/linux-foundation.json) · [Fault control](evidence/phase8d/linux-fault.json) |

Counts include the foundation suites. Browser journeys, candidate replays and the protected-test fault controls are recorded separately. Windows coverage across loaded server sources was 87.97% of lines and 81.13% of branches. The intermediate Windows cumulative run on `f1d4f4c` was interrupted when the repair implementation changed. The full run above used the final implementation. [Coverage](evidence/phase8d/coverage.json)
