# Final release · local workbench and verified app downloads

**Release decision, 28 November 2026.** Close development and release AgentVerse for single-user local use. A user can run a finished app with Node alone, or use the full workbench to approve a plan, inspect a candidate, preview it and take home the tested source. Public hosting is outside the supported deployment scope. [User guide](../../README.md) · [Shelf Finder](../../examples/shelf-finder.zip) · [Seed Tray Planner](../../examples/seed-trays.zip)

## What ran

The frozen implementation is `eed2af5beb7d0a8462fc3c63cc7be89379602008`. The release test used a clean detached workbench, disposable copies of four existing approval states, the local dependency cache and the existing Docker image. The two passing candidates came from earlier **LOCAL_QWEN** builds. This checkpoint made zero planning, generation or repair calls.

| Check | Executed result |
| --- | --- |
| Clean Windows x64 · `node scripts/verify.mjs 8d-offline` | **65 passed**, 0 failed, 0 skipped. [Gate and fault control](evidence/final/windows-gate.json) |
| Clean Linux x64 · same command, container network disabled | **65 passed**, 0 failed, 0 skipped. [Gate and fault control](evidence/final/linux-gate.json) |
| Workbench startup and download | Started via `pnpm start --port 0`. Edge downloaded both passing apps through their review buttons. Both HTTP responses were 200. In each ZIP, all five source files matched the reviewed Git blobs. [Download observations and hashes](evidence/final/downloads.json) |
| Extracted Shelf Finder · `e71bbbe2ce8ec5f48e2083e4bc9c7b9781169527` | Approved examples **7/7 API, 7/7 Edge**. Independent examples **7/7 API, 7/7 Edge**. The persistent server restarted between API actions. [Replay results](evidence/final/extracted-replays.json) · [Tested diff](evidence/phase8d/shelf-finder.patch) |
| Extracted Seed Tray Planner · `d7f64920c9c6b899eba3bc2a50cdae79b6a76dbd` | Approved examples **7/7 API, 7/7 Edge**. Independent examples **5/5 API, 5/5 Edge**. [Replay results](evidence/final/extracted-replays.json) · [Tested diff](evidence/phase8d/seed-trays.patch) |
| User README and preview | The bundled Shelf Finder ZIP was unpacked with Windows `tar.exe` and served twice with `node server.mjs`. Five actions passed, including a lookup after restart. The workbench's **Start tested preview** also opened an isolated loopback page in Edge, saved an item and found its shelf. [Native first run](evidence/final/first-run.json) · [Preview](evidence/final/preview.json) |
| Rejected downloads | Both stale plan hashes and stale candidate revisions returned HTTP 409. Altering a saved patch in a disposable copy invalidated the export even with an already-open passing review. Both incomplete builds hid the button and returned HTTP 409 on direct requests. [Download observations](evidence/final/downloads.json) |

**Mandatory app checks still failed on the two blind ideas.** On their last development reruns, Radio Cue Clock passed 2/7 API and 0/7 browser examples. Print Ticket Desk passed 5/8 API and 2/8 browser examples. The browser stops at its first failure. Those are historical acceptance results. At this checkpoint we exercised their export refusals. [Exact runs, failed and unexecuted examples, and retained diffs](8f-closeout.md)

## Reproduce the release checks

From the release checkout, install the pinned workbench dependencies for the container and Edge replays. For Shelf Finder's standalone first-run smoke test on Windows, only Node 26.13.1 and the built-in archive tool are needed.

~~~powershell
node docs/phases/evidence/final/smoke-example.mjs
~~~

For both exported apps, extract each archive into a separate fresh folder. The replay command checks the manifest against the original approval and reconstructs the recorded Git tree before running the approved and independent walks through the verifier. Use Windows with Edge, Docker's Linux engine and the pinned verifier image.

~~~powershell
$replayDir = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ("agentverse-replay-" + [guid]::NewGuid()))
foreach ($name in "shelf-finder", "seed-trays") {
    $appDir = New-Item -ItemType Directory -Path (Join-Path $replayDir $name)
    tar.exe -xf ".\examples\$name.zip" -C $appDir
    if ($LASTEXITCODE -ne 0) { throw "Extraction failed" }
    node docs/phases/evidence/final/replay.mjs $appDir
    if ($LASTEXITCODE -ne 0) { throw "Replay failed" }
}
~~~

To reproduce a cumulative gate, prepare the tools and offline cache as described in the [operator guide](../verification.md). In a clean clone at the implementation revision above, run `node scripts/verify.mjs 8d-offline`. The offline gate explicitly labels deterministic worker activity **MOCK**. The prior full Windows gate with local inference recorded 72 passes on its [earlier revision](8f-closeout.md).

## PRD closeout

| Field | Final checkpoint |
| --- | --- |
| PHASE | Local release and project closeout. |
| RESULT | PASS for the tested local workbench, verified delivery and two packaged examples. FAIL for the two previously attempted blind apps. |
| SCOPE | One developer, a local browser workbench, bounded repairs, exact-commit review, and independent runnable form downloads. |
| FILES | Form export and review UI, shared Git ZIP routine, workbench startup script, negative tests, two verified examples, user README, operator guide and sanitized release evidence. |
| DECISIONS | Finish the delivery path. Bundle existing tested artifacts for a zero-inference first run. Retain the repair limit and stop new trials. |
| VERIFICATION | Two clean cumulative offline lanes, two real Edge downloads, two extracted Git trees, 52 API/browser observations, a native restart and a workbench preview. |
| LIVE RUNTIME | Node 26.13.1, pnpm 11.25.0. Release verification used Edge and Docker locally. The source builds used Qwen2.5-Coder-1.5B-Instruct Q4_K_M with llama.cpp CPU b12811. Paid API cost $0. |
| NEGATIVE TESTS | Stale plan and commit, changed evidence, incomplete candidates and the cumulative protected-suite fault controls were rejected. |
| KNOWN LIMITATIONS | Narrow form profile, uneven model performance on new ideas, local CPU and initial downloads required for generation. Live inference on the final revision, Codex Gate 0B, and public deployment were NOT RUN. |
| CHECKPOINT | Frozen implementation `eed2af5beb7d0a8462fc3c63cc7be89379602008`. The ZIP SHA-256 values in the [download records](evidence/final/downloads.json) identify the exact distributed files. Runtime state, target copies and raw logs stay outside source control. |
| NEXT | Project closed for owner review. The supported deployment is the local launch in the user guide. |
