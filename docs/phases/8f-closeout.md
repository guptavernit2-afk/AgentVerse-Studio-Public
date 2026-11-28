# Phase 8F · Keep the best tested form repair

**Both reruns retained their stronger tested revision. Both apps still failed acceptance.** Cue Clock kept round two after its final repair broke validation. Ticket Desk kept round one, restarted the final repair from that commit, and finished with a runnable candidate. The workbench exposes both retained diffs and withholds both tested previews.

| App | Last blind trial | Retained on this rerun | Review |
| --- | --- | --- | --- |
| Radio Cue Clock | 1/7 API, 0/7 browser | Round 2 · 2/7 API, 0/7 browser | [Diff](evidence/phase8f/cue-clock.patch) · [Observed form](evidence/phase8f/cue-clock.png) · [Checks and commits](evidence/phase8f/cue-clock.json) |
| Print Ticket Desk | Final candidate failed startup. All 8 examples in each lane were NOT RUN. | Round 1 · 5/8 API, 2/8 browser | [Diff](evidence/phase8f/ticket-desk.patch) · [Observed form](evidence/phase8f/ticket-desk.png) · [Checks and commits](evidence/phase8f/ticket-desk.json) |

Both started from the original empty commits using the previously approved plan digests, briefs and check vectors. The new workbench received private copies of the approval records. It made one Build request per app through the local UI. The workers saw the approved examples and verifier feedback. The independent review cases stayed outside their prompts. These were development reruns of known failures. [Original trial and cases](8e-closeout.md)

## What the workers kept

| App | Round | API passed | Browser passed | Selection |
| --- | --- | --- | --- | --- |
| Clock | 1 | 1/7 | 0/7 | First tested version. |
| Clock | 2 | 2/7 | 0/7 | Added blank-input validation and preserved the negative-input check. |
| Clock | 3 | 0/7 | 0/7 | Lost those two checks. The review checkout stayed at round two. |
| Ticket Desk | 1 | 5/8 | 2/8 | Issuing Maple, detecting a duplicate and three other API examples passed. |
| Ticket Desk | 2 | 2/8 | 0/8 | Fixed unknown Oak. Lost four API and two browser passes. Discarded. |
| Ticket Desk | 3 | 5/8 | 2/8 | The worker received round one's code and the six lost observations, and submitted identical source. The earlier revision remained selected. |

The reviewer independently checked each round's Git parent against the previously retained revision, reconstructed the set of passing checks, and verified the selected commit and patch bytes. Each patch applied cleanly to a fresh empty baseline and reproduced the selected Git tree. Browser execution stops on the first failed example.

**Cue Clock.** Commit `22932e3e8a35a2add29d81073fed42a01269dc06` rejects negative and blank input. It displays `2:5` for 125 seconds and accepts fractional seconds. Of five additional review cases, only the API result for 3,599 seconds passed. The browser failed the first case and four were NOT RUN.

**Ticket Desk.** Commit `9df02d5337cbe3dfa9f1f1059fc7c96c21fea081` retains ticket issuance and duplicate detection across process restarts. Redeeming unknown Oak displays `Already redeemed`, and redeeming issued Maple returns HTTP 400. The independent eight-case replay passed three API and two browser examples. The browser failed step three and five were NOT RUN.

## Verification

| Command or control | Exit | Executed outcome |
| --- | --- | --- |
| `node docs/phases/evidence/phase8f/replay.mjs cue-clock` | 1 | Public API 2 pass, 5 fail. Browser 0 pass, 1 fail, 6 NOT RUN. Review API 1 pass, 4 fail. Browser 0 pass, 1 fail, 4 NOT RUN. |
| `node docs/phases/evidence/phase8f/replay.mjs ticket-desk` | 1 | Public API 5 pass, 3 fail. Browser 2 pass, 1 fail, 5 NOT RUN. Review API 3 pass, 5 fail. Browser 2 pass, 1 fail, 5 NOT RUN. |
| `node --test tests/form-build.test.mjs` | 0 | Four MOCK tests passed, including a repair with a higher total that lost a previously passing case. |
| `node --experimental-test-module-mocks --test docs/phases/evidence/phase8f/syntax-control.mjs` | 0 | One MOCK fault test passed. The real Node parser rejected an injected invalid repair. The functional verifier received only rounds one and three, and round three began from the retained commit. A second, weaker Build in a fresh clone preserved the original partial receipt and patch. |
| Linux · `node scripts/verify.mjs 8d-offline` | 0 | 65 passed, 0 failed, 0 skipped, network disabled. [Linux gate](evidence/phase8f/linux-gate.json) |
| Windows · `node scripts/verify.mjs 8d` | 0 | 72 passed, 0 failed, 0 skipped, with Edge, Docker and local CPU Qwen. Included successful replay of the previously accepted form apps. [Windows gate](evidence/phase8f/windows-gate.json) |
| Retained receipt controls | 0 | On disposable copies of both runs, reopening recovered the identical diff. Modified check bytes, a moved Git reference and revoked approval each blocked access. A partial build could not start a tested preview. [MOCK fault controls](evidence/phase8f/controls.json) |

## PRD checkpoint

| Field | Outcome |
| --- | --- |
| PHASE | 8F · Preserve working behavior through failed repairs. |
| RESULT | PASS for retention on both live runs. FAIL for both mandatory app acceptance gates. Both Build requests returned HTTP 409. |
| SCOPE | Three-round Build workflow, syntax check, candidate selection, feedback from discarded repairs, durable partial review, two approved regression reruns. |
| FILES | Form builder and comparison logic, idea state, Town review UI and types, regression test, ADR, evidence and reproducible patch replay. |
| DECISIONS | A repair must preserve every previously passed API and browser example and add an observed success. Ties retain the incumbent. An incomplete revision has a separate receipt and a reviewable diff. [Retention decision](../adr/0017-retain-tested-form.md) |
| VERIFICATION | Independent Git ancestry, patch-tree identity, API and Edge replay, receipt integrity, and cumulative gates. Commands and counts above. |
| LIVE RUNTIME | LOCAL_QWEN · Qwen2.5-Coder-1.5B-Instruct Q4_K_M and llama.cpp CPU build 12811. Each app used four coding calls and two reviewer calls. $0 paid APIs and runner charges. Token counts unavailable. |
| NEGATIVE TESTS | Both live runs rejected a regressing repair. Ticket Desk also rejected an equal result. The cumulative protected-suite fault control and the retained-receipt controls operated on disposable copies. |
| KNOWN LIMITATIONS | Both apps need further behavioral fixes. The browser suite ends at the first failure. No new blind trial was run. Codex Gate 0B was NOT RUN. |
| CHECKPOINT | Implementation `19dec68ea766da07e98f7be0ed35078c9f93e726`. Recover it in a new directory with `git worktree add --detach ../agentverse-8f 19dec68ea766da07e98f7be0ed35078c9f93e726`. The review patches reproduce the selected trees. Both original app repositories remain at their clean empty baselines. |
| NEXT | Stopped for owner review. |
