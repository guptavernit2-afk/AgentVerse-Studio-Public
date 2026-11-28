# Phase 7 · Local release evaluation

**Owner decision pending.** Two frozen Git projects ran through the local workbench. Subtitle lookup passed on first exposure. The lending desk failed its first mission and passed a corrective mission on the same fixtures. Each project retained its original branch and commit. The paid model/API spend was $0. Token counts were unavailable. All model calls used Qwen2.5-Coder-1.5B-Instruct Q4_K_M with the cached llama.cpp CPU build 12811.

## Try the lending app

In the lending mission, open **Mission control → Preview and export → Start isolated preview → Open candidate preview**. Set **As of** to May 12, 2026 and check out a drill due May 11. The drill appears under **Overdue only**. Returning it removes it from that view. Refreshing keeps the return recorded. The tested ZIP includes the Node server, SQLite-backed API, browser UI, source and delivery manifest. [Lending ZIP](evidence/phase7/lending.zip) · [Screenshot](evidence/phase7/lending.png) · [Run and recovery guide](../adr/0012-local-app-and-recovery.md)

## 7A · Full-stack runner

A separate practice memo app wrote a SQLite record and read it back after a server restart, before the evaluation repos were dispatched. Later controls proved that three restarts changed the process ID and preserved the record. Stopping the preview removed its listener. Killing its owner stopped the container. Inspection confirmed a read-only root and app source, no published ports, network disabled, dropped capabilities, a non-root identity and the configured process and memory limits. A foreign-origin write and stale approval were denied. [Restart evidence](evidence/phase7/restart.json) · [Isolation tests](../../tests/http-app.test.mjs)

## 7B · Frozen project evaluations

The briefs, public test files, required mid-turn revision and independent acceptance oracles were frozen before either Captain received its task. The hidden oracle SHA-256 is `e09e74a55ed274c427fff1e39703f8e24fca58c96d847a649fcc3844254a1e31`. The lending starter already supplied the UI shell, HTTP routes, SQLite checkout and return storage. The coding task covered three broken modules. [Dated freeze and file hashes](evidence/phase7/frozen.json)

| Workbench mission | What actually happened | Evidence |
| --- | --- | --- |
| Subtitle, first exposure | At 7, 10 and 14 ms the baseline incorrectly included expired cues. One worker changed the exclusive-end comparison. The integrated commit `3306b6e78db4410bc7ced5a916551b0a5c2a5373` passed 3 native and 7 hidden timing cases. All 7 passed again after ZIP extraction. One of eight worker reservations used, 109 s elapsed. | [Tested diff](evidence/phase7/subtitle.patch) · [Receipt](evidence/phase7/subtitle.json) · [ZIP](evidence/phase7/subtitle.zip) |
| Lending, first exposure | Three of seven HTTP checks were red on the starter. The backend passed. The revised frontend first repeated a raw status label. Its third reservation received a filename in place of its function signature and returned an invalid module. The connector and final delivery remained blocked. Five of eight worker reservations used, including the cancelled original worker. 249 s elapsed. | [First trial and failed checks](evidence/phase7/lending.json) · [Passing backend diff from this mission](evidence/phase7/first-lending-backend.patch) |
| Lending, corrective replay | A separate mission used the unchanged repo, brief and oracles. The workbench supplied the real signature to a bounded retry, with code lines authored by Qwen. The frontend fixed the revised label and flag. One connector attempt returned unchanged code before its retry passed. All three worker commits merged into `4efd994bd507e7d988ac20f6b27819e979a6288b`. Five of eight worker reservations used, 319 s elapsed. | [Combined diff](evidence/phase7/lending.patch) · [All attempts and final proof](evidence/phase7/lending-replay.json) |

The final lending commit passed 8 native tests, 9 independent component assertions, 4 integrated pipeline examples and 7 HTTP checks. A real browser then passed 9 hidden checks, including duplicate checkout, overdue filtering, persisted status after reload, invalid date rejection, mobile width and keyboard focus. The extracted ZIP independently passed all 7 HTTP and 9 browser checks. The browser test operator approved each fixture export to exercise delivery. MVP approval belongs to the owner.

### Trace the overdue requirement

While the frontend was generating, the operator required overdue loans to produce `{text:"Overdue",overdue:true}`. The workbench cancelled the previous run, marked it stale and required revision 2 approval. Frontend commit `06991560c6e0d4ca785313695af291db37b61e3f` passed the supplemental **Owner revision 2** assertion. The merged commit passed the **overdue after restart** HTTP check and the hidden filter check that excluded returned and due-today tools. Guardian identity `b24a4836-1707-4637-abcc-ba2faa33bce6` accepted evidence `8e277fa3fa0d9726177badc59e5760a643a0efa3b6993dd24e0814f20b5d7711`. The final verification digest inside the ZIP is `2de42a4ea7077b729bcf48f0bd35ab1e23b5209c334f244ad4734312ae576114`. [Frontend diff](evidence/phase7/lending-frontend.patch) · [Connector diff](evidence/phase7/lending-connector.patch) · [Backend diff](evidence/phase7/lending-backend.patch)

The model left an unreachable second return in `03-view.mjs`. The accepted diff preserves it for review. Its supported status inputs are open, returned and overdue. An unexpected status falls outside the frozen contract.

## Comparison

One local coding agent received the same final brief and public examples on separate clean clones. It received two whole-project turns per repo, with no Captain, Guardian or hidden-test feedback. Neither comparison produced a complete passing candidate. The two approaches used different prompt formats, turn structures and total inference budgets. These two cases support no general performance claim. [Subtitle comparison](evidence/phase7/subtitle-single.json) · [Lending comparison](evidence/phase7/lending-single.json)

## Release gates

The final implementation candidate is `7a67f6fd0c8e57ca5aaa570d8d8f0af87bb090c2`. Both fresh-checkout lanes include a frozen offline install, lint, types, build, unit/integration/security suites, a secret scan and the deliberate protected-test tamper failure. Windows also runs Docker isolation and cancellation, earlier live-model replays, browser journeys, the two-project final replay and restoration. The Linux lane uses a network-disabled cached container. [Dependencies and assets](../licenses/phase7.md) · [Public advisory audit](evidence/phase7/dependency-audit.json)

| Local release gate | Result |
| --- | --- |
| Windows full, actual CPU Qwen and Edge | PASS · 60 counted tests, zero failures or skips, 17.3 min. [Gate](evidence/phase7/windows.json) · [Foundation](evidence/phase7/windows-foundation.json) · [Tamper denial](evidence/phase7/windows-fault.json) |
| Linux portable offline, no network | PASS · 53 counted tests, zero failures or skips, 0.8 min. [Gate](evidence/phase7/linux.json) · [Foundation](evidence/phase7/linux-foundation.json) · [Tamper denial](evidence/phase7/linux-fault.json) |

Windows line coverage across loaded server sources was 95.41%, with 82.49% branch coverage. In the synthetic 20-task, 1,000-event Edge fixture, the measured p95 task query was 2.7 ms over 50 requests and p95 event-to-DOM latency was 367 ms over 20 updates. Reconnection took 836 ms. The foreground animation-frame sample averaged 144 frames/s. These are local fixture measurements. [Coverage](evidence/phase7/coverage.json) · [Timing](evidence/phase7/performance.json)

The first full Windows run of this candidate overlapped an earlier cumulative regression run, and an earlier-phase live worker timed out. The serial rerun used the identical code, tests and budgets. [Recorded timeout](evidence/phase7/windows-timeout.json)

A preliminary restore encountered a changed verifier and correctly returned ineligible. The release gate fingerprints the HTTP verifier, rejects delivery on stale proof, runs new checks and Guardian reviews on scratch copies, takes cold backups, and reopens the restored projects. It compares the exact SHA, proof and displayed diff, then independently exercises the restored source. The exported patch checks additionally applied each patch to a new baseline clone and compared every file to its ZIP. [Release replay](evidence/phase7/windows.json) · [Patch replay](evidence/phase7/patch-replay.json) · [Frozen file check](evidence/phase7/freeze-check.json)

The registry audit reported zero high and zero critical JavaScript package advisories. Gitleaks scanned the tracked platform tree, public receipts and unpacked export contents. The supported full-stack runtime is the fixed local Node/HTTP/SQLite profile. Hardware, electricity and preinstalled tools are local resources. Hosted Codex Gate 0B remains outside the approved local route. The owner decides whether to accept this MVP checkpoint. [Audit](evidence/phase7/dependency-audit.json) · [Publication scan](evidence/phase7/publication-scan.json)
