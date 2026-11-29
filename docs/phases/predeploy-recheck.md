# Seed Tray Planner repair and deployment recheck

**28 November 2026 · Ready for the next single-user local release.** The first generated app reproduced the fractional-input failure from the [public snapshot test](public-snapshot-user-test.md). One local repair brought the same approved suite to 14/14. The preview worked and the downloaded ZIP passed an independent replay. The tested release candidate is on local branch `codex/public-validation-fix`.

## What changed

The first backend could calculate the number of trays but parsed `2.5` as `2`. In the previous release, the next worker replaced the calculation with addition while fixing validation. The workbench now uses the verifier's results to narrow a repair when every valid calculation already passes and the remaining API failures are invalid inputs for one numeric action. The worker supplies the validation rules. The workbench adds them before the retained calculation and runs the complete verifier again. Review and export verify the local worker responses for both the original source and its scoped repair.

## First-time user replay

The test cloned the public tag anonymously, applied the three changed files, installed the frozen dependencies into an empty store in 15 seconds and started the workbench. A terminal-driven Edge session opened a new project against an empty Git repository. The local Captain proposed all seven published cases in 24 seconds. The test user approved them in the UI. The Build operation took 88 seconds, including its repair.

| Attempt | App Git revision | API | Edge | Observation |
| --- | --- | --- | --- | --- |
| First build | `4acc6363bce11021f1d1953a10e491c7d369c686` | 6 passed, 1 failed | 5 passed, 1 failed, 1 NOT RUN | Entering 2.5 seedlings and 12 cells produced 1 tray. The browser stopped at that failure. |
| Local worker repair | `825a3b38ea1f760360f40750983e37bfca352a27` | **7/7 passed** | **7/7 passed** | The fractional input returned `Invalid counts`. The agent added eight lines to the backend operation. The existing calculation continued to pass its rounding and exact-division cases. |

The verifier suite hash for both attempts and the previous public test was `31e4ff0160f8cf0ba560f84dc55249085b41948029b53144bb6cb38280ebd3de`.

| Release check | Executed result |
| --- | --- |
| Interactive preview | **5/5** visible results matched the API. The preview returned 4 for 37/12 and 3 for 36/12. It rejected negative seedlings, fractional seedlings and fractional tray capacity. |
| Download | Edge downloaded the ZIP. Its manifest identified the passing commit and all five source files matched that commit byte for byte. |
| Independent ZIP replay | **12/12 API and 12/12 Edge** from the extracted source in Docker. Cases covered exact and rounded division, a single tray, zero, blank, malformed and fractional inputs, and 100 seedlings written as `1e2`. |
| Review integrity | Reloading showed the same passing revision. Altering the original backend worker response in a disposable state copy invalidated the review. Restoring it reopened the passing revision. The original user repository remained clean with zero commits. |
| Existing users and examples | The fixed workbench reopened both previously saved passing app reviews. The publicly downloadable Shelf Finder passed **6/6** browser checks, including persistence after a server restart. The published Seed Tray Planner passed **7/7**. |
| Cumulative offline suite | `node scripts/verify.mjs 8d-offline` on a second clean Windows checkout of the release candidate passed **66 tests**, with 0 failed and 0 skipped. The protected-suite tamper control passed. Deterministic activity in this suite is **MOCK**. |

## PRD closeout

| Field | Result |
| --- | --- |
| PHASE | Fix the observed Build failure and recheck before local release. |
| RESULT | PASS for the reported bug, its repair, preview, export, existing downloads and the cumulative offline suite. The first candidate's mandatory failure is recorded above. |
| SCOPE | One developer using the workbench locally. One fresh build of the known Seed Tray Planner brief. |
| FILES | `src/form-build.ts`, `src/form-repair.ts`, `tests/form-build.test.mjs` and local review evidence. |
| DECISIONS | Reuse the same approved cases, three-attempt budget and verifier. Keep the public-snapshot candidate as a local branch with only the public baseline and the fix in its history. |
| VERIFICATION | Same-suite before/after observations, an independent ZIP replay, two example downloads, saved review compatibility and the cumulative Windows suite. |
| LIVE RUNTIME | **LOCAL_QWEN**. Node 26.13.1, pnpm 11.25.0, Qwen2.5-Coder-1.5B-Instruct Q4_K_M, llama.cpp CPU b12811, Docker and Edge. Paid API charges $0. |
| NEGATIVE TESTS | Fractional counts in either field, malformed input, zeros, whitespace, altered ancestor evidence, and the cumulative repair retention and authorization checks. |
| KNOWN LIMITATIONS | Docker, Edge, Node, pnpm and the model were already installed. Hosted deployment, Linux replay, Codex Gate 0B and new blind app trials were NOT RUN at this checkpoint. The earlier Cue Clock and Ticket Desk outcomes remain in their [trial report](8f-closeout.md). |
| CHECKPOINT | Local development commit `32ac762bcb979d4591f8012a2c18486e06d422c6`. Tested release candidate `b623561929fcefd4aa2fe7ae25fafad0ab18947a`, directly based on public `6edd9ab7cc2a10523a93d4a4f0dc8d07e4e1107b`. ZIP SHA-256 `38df16921864ecc7d6cb176534c4fef6fe21aa6fb0655fff0cbb761da111ed45`. Tested patch SHA-256 `ee5a3ac66789fa0085d3a5738a85ddd07923fd856ee2547be9b37937b8ed78f0`. |
| NEXT | Owner review of the tested candidate before publication. |
