# First-time user test of the public snapshot

The [fix and deployment recheck](predeploy-recheck.md) records the passing release candidate for the failure below.

**28 November 2026 · Hold deployment of the builder.** A visitor could download and run both published example apps without signing in. From an empty project, the workbench produced the requested plan and waited for approval. Its generated Seed Tray Planner still accepted fractional seedlings after all three build attempts. The workbench preserved the strongest candidate for review and withheld delivery.

## What a visitor could do

| User action | Observed result |
| --- | --- |
| Get the public source | An HTTPS clone with Git credentials and prompting disabled resolved tag `local-preview-1` to commit `6edd9ab7cc2a10523a93d4a4f0dc8d07e4e1107b`. |
| Run the examples | Both ZIPs downloaded anonymously, matched their published SHA-256 values, extracted into separate empty directories and started with `node server.mjs`. |
| Use Shelf Finder | **6/6 browser checks passed.** Saved Trail Atlas at B2, found it with lowercase input, updated it to C4, and rejected a blank shelf. A new server process found the item at C4 using uppercase input. An unknown item returned “Not found”. |
| Use the published Seed Tray Planner | **7/7 browser checks passed.** The app rounded 25/12 up to 3, returned 3 for 36/12 and 1 for 1/12. It rejected zero seedlings, zero cells, an empty input and 2.5 seedlings. |
| Start the full workbench | The frozen dependency install succeeded in 14 seconds using an empty package store. `pnpm start --port 0` opened Harbor District in Edge. The trial used fresh workbench state and a newly initialized Git repository. |
| Approve a plan and build | The local model proposed all seven published Seed Tray Planner cases in 21 seconds. The Build button became available after the tester approved the plan in the UI. The build ran for 125 seconds and returned HTTP 409 after its third attempt. |
| Reopen the project | A restarted workbench showed **Best tested version · incomplete**, the round-one Git revision, both check counts and an expandable five-file diff. It hid the preview and download buttons. Direct preview and export requests for the current plan both returned HTTP 409. The original target still had zero commits and a clean working tree. |

The known brief let us compare a fresh generation with the published example. The two used different Git revisions. The packaged [Seed Tray Planner](../../examples/seed-trays.zip) is `d7f64920c9c6b899eba3bc2a50cdae79b6a76dbd`. The packaged [Shelf Finder](../../examples/shelf-finder.zip) is `e71bbbe2ce8ec5f48e2083e4bc9c7b9781169527`. The [download manifest](evidence/final/downloads.json) lists both archive hashes.

## Fresh build and repairs

Each candidate had seven required API cases and the same seven required Edge cases. The API ran every case. Edge stopped at the first failure in each round. The verifier suite hash was `31e4ff0160f8cf0ba560f84dc55249085b41948029b53144bb6cb38280ebd3de`.

| Round | Candidate Git revision | API pass / fail | Edge pass / fail / NOT RUN | Result |
| --- | --- | --- | --- | --- |
| 1 | `5a2792b89479e4122e191ac29fadd20df6634c8a` | 6 / 1 | 5 / 1 / 1 | Kept for review. For 2.5 seedlings and 12 cells, the API returned `1` and Edge timed out waiting for `Invalid counts`. |
| 2 | `8524df0862d526d3b9ed9b12ac713b106d007105` | 4 / 3 | 0 / 1 / 6 | Rejected. The API correctly rejected 2.5, but returned 37 for 25/12, 36 for 24/12 and 13 for 1/12. |
| 3 | `5a2792b89479e4122e191ac29fadd20df6634c8a` | 6 / 1 | 5 / 1 / 1 | Reproduced the first candidate and its fractional-input failure. The repair budget ended. |

In the retained candidate, `server/operation.mjs` calls `parseInt` before validating each count. That turns the string `2.5` into the integer `2`, which passes the positive-count check. The approved plan explicitly required `Invalid counts` for this input. A passing preview and a ZIP of this fresh build were **NOT RUN** because verification failed.

## Cumulative offline check

In a second clean checkout at the same public commit, `node scripts/verify.mjs 8d-offline` finished in 150 seconds on Windows. **65 tests passed, 0 failed, 0 skipped**, including the foundation tests. The protected-suite tamper control also passed. Deterministic worker activity in this suite is **MOCK**. The three build attempts above used **LOCAL_QWEN**.

## PRD closeout

| Field | First-time user checkpoint |
| --- | --- |
| PHASE | User acceptance of the public local preview on Windows x64. |
| RESULT | PASS for both packaged apps, workbench startup, plan approval and retention. FAIL for the fresh build. |
| SCOPE | Anonymous download, cold dependency install, two standalone apps, one new build from a known brief, and recovery after restarting the workbench. |
| FILES | This sanitized evidence report. Application source and public artifacts were tested at their published revisions. |
| DECISIONS | Use actual Edge through Playwright from the terminal and one published brief. The test user approved the matching plan. The agents handled both repairs. |
| VERIFICATION | 13 standalone browser checks, seven plan cases compared, verifier results for three build attempts, and a separate workbench restart to check the retained diff and both delivery refusals. |
| LIVE RUNTIME | LOCAL_QWEN with Qwen2.5-Coder-1.5B-Instruct Q4_K_M and llama.cpp CPU b12811. Node 26.13.1, pnpm 11.25.0, Edge 158.0.4370.45 and the local Docker verifier. Paid API cost $0. |
| NEGATIVE TESTS | Invalid standalone inputs, unknown shelf item, rejected repair regression, and preview/export refusal for an incomplete build. |
| KNOWN LIMITATIONS | The machine already had Node, pnpm, Edge, Docker, the verifier image, model and runner. Installation of those prerequisites, Codex Gate 0B, Linux first-run testing and hosted deployment were NOT RUN at this checkpoint. |
| CHECKPOINT | Public source `6edd9ab7cc2a10523a93d4a4f0dc8d07e4e1107b`. Retained candidate `5a2792b89479e4122e191ac29fadd20df6634c8a`. |
| NEXT | Owner review. Before deploying the builder, repeat the fresh-build test after addressing the repair failure. Require all 14 checks, then open the resulting preview and run its exported ZIP. |
