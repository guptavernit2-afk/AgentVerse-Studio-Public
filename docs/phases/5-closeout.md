# Phase 5 · Harbor District

**Result — PASS on the $0 local route.** From the browser, two local Qwen workers edited separate files in a disposable Git repository. The workbench checked both changes, integrated their commits, verified the three approved criteria, obtained an independent local Guardian review and repeated the delivery checks. The final target commit was `be2350757045f9f4ec9e6d3967940ea4a5d95c2d`. The frontend worker changed an identity function into an increment. The backend worker doubled the reading. [Live browser observations and tested diff](evidence/phase5/town-live.json)

![Harbor District home screen](evidence/phase5/harbor-district.png)

The Phase 4 handoff was reviewed against the parcel graph. An exact full-locker example was originally missing. The proof report marked it missing and blocked delivery. The cumulative Phase 5 gate replayed that denial and the successful review on the frozen parcel commit. [Phase 4 proof chain](4-closeout.md)

## Review the product

Open the running town, or build and launch it using the [town guide](../adr/0009-town.md). The default map shows the previously verified parcel mission. **Replay mission** advances through its recorded events. **Inbox → New local coding mission** creates a separate metrics repo. Approve its plan, inspect and approve its interface, and dispatch the workers. Select the buildings, characters or roster entries to inspect their work. The proof ledger shows the tested target SHA and each exact check.

## Verification

| Gate | Observed result |
| --- | --- |
| Windows | Fresh checkout of `f082743d017dec9870ed450bd46a97043879aeb9`. `node scripts/verify.mjs 5` exited 0. 48 counted tests passed, zero failures or skips, plus the two browser lifecycles and cumulative model replays. [Full gate](evidence/phase5/windows.json) · [Foundation](evidence/phase5/windows-foundation.json) · [Fault injection](evidence/phase5/windows-fault.json) |
| Linux | Same implementation SHA and Node 26.13.1. `node scripts/verify.mjs 5-offline` exited 0 in the cached network-disabled Linux container. 42 tests passed, zero failures or skips. [Offline gate](evidence/phase5/linux.json) · [Foundation](evidence/phase5/linux-foundation.json) · [Fault injection](evidence/phase5/linux-fault.json) |
| Offline browser fixture | Edge 158.0.4370.45, explicitly MOCK workers, actual failing and passing tests, Git integration, diff and three covered criteria. The target SHA was `02f37a25a36ec1d395326f120fd43ac13d51f4b6`. [Result](evidence/phase5/town-mock.json) · [Screenshot](evidence/phase5/town-mock.png) |
| Local-model browser run | Same browser and unchanged protected checks. Qwen2.5-Coder-1.5B-Instruct Q4_K_M ran on CPU via llama.cpp build 12811. The fixture plan was supplied by the test operator. Both coding attempts and Guardian review used the real model. [Result](evidence/phase5/town-live.json) · [Screenshot](evidence/phase5/town-live.png) |
| Coverage | 95.17% line coverage across server-side source files loaded by Node in the full gate. Client interactions were exercised in the browser. [Per-file report](evidence/phase5/coverage.json) |

The browser checks observed walking after dispatch, an idle scene before dispatch, paused observation, reduced-motion preference, working keyboard controls and phone-width layout. Clicking the Design Studio artwork opened the tested diff. The proof view showed three covered criteria. Reconnection and reload restored task history and the same integrated commit. Injected older and duplicate snapshot cursors could not roll the visible result back. The portable guard tests also exercised blocked and unknown states and refused cross-origin subscriptions, anonymous reads and stale mutations.

## Decisions and limitations

A separate browser check clicked Pixel directly, measured walking in the parcel replay and opened a new local coding mission from the inbox. The registry audit reported zero known vulnerabilities at the time of the check. [Entry-point observations](evidence/phase5/entry.json) · [Advisory scan](evidence/phase5/advisories.json)

The island, buildings, characters and portraits are drawn locally. PixiJS presents the scene, React supplies the accessible controls and the server derives activity from the mission and worker journals. For a single-developer workbench a complete snapshot on change keeps recovery simple. Missing intermediate transport frames cannot omit durable history. At this scale the server polls the local journals while a browser is connected. The platform never infers successful work from elapsed animation time.

The first browser run exposed horizontal overflow on a 390-pixel screen. Navigation spacing was corrected. The first live fixture used ambiguous stage descriptions and one worker returned its original source. The workbench rejected it. Explicit input/output behavior was added to the fixture brief and contract. The acceptance checks were preserved. The initial Windows verification build hit an entropy error in the WASM bundler. The native esbuild package completed the production build under the same security settings.

The CLI connects one existing mission per server. The built-in practice and live sample repos are disposable. Use a persistent CLI-enrolled mission to retain its target and state. Replay on the landing screen uses the saved parcel events with compressed timing. Preview, export, steering and general project setup remain later work. Hosted Codex Gate 0B remains unrun.

**Checkpoint.** The workbench implementation is `f082743d017dec9870ed450bd46a97043879aeb9` on `phase5-town`. The companion evidence commit adds the reports and screenshots. New areas include `web/`, the town source, server and shared types, launch/build tools and browser and session tests. Restore this revision in a separate checkout and use the frozen install and verification commands. The next proposed phase adds owner steering, revision impact analysis, isolated preview and export. It awaits owner approval.
