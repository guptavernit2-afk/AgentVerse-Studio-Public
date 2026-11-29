# Public release of Local Preview 2

On 28 November 2026, AgentVerse Studio was published for single-user local use. The public tag points to `b623561929fcefd4aa2fe7ae25fafad0ab18947a`, the exact workbench revision that passed the [pre-deployment recheck](predeploy-recheck.md). The release includes the workbench source, the freshly repaired Seed Tray Planner and the previously tested Shelf Finder. [Public GitHub release](https://github.com/guptavernit2-afk/AgentVerse-Studio-Public/releases/tag/local-preview-2)

## Signed-out visitor checks

| Action | Executed result |
| --- | --- |
| Open the release | A fresh Edge context opened the public release page with a **Sign in** link and no user session. Both downloadable app assets were visible. |
| Download the workbench | Clicking **Source code (zip)** downloaded the archive. All 420 extracted files matched the tagged Git tree byte for byte. |
| Clone the workbench | The README's Git clone command with credentials disabled resolved to the exact release commit. |
| Start AgentVerse | From the extracted archive, the frozen dependency install finished in 13 seconds with an empty package store. On Windows x64 with Node 26.13.1 and pnpm 11.25.0, `pnpm start --port 0` opened Harbor District. **New project** opened the repository intake form. No page errors occurred. |
| Run Shelf Finder | The release asset downloaded without credentials and matched its recorded SHA-256. The extracted app started with `node server.mjs`. All **6/6** browser checks passed, including case-insensitive lookup and persistence after a server restart. |
| Run Seed Tray Planner | The release asset downloaded without credentials and matched the pre-deployment ZIP. The extracted app started with `node server.mjs`. All **7/7** browser checks passed, including rounding, zero counts and fractional seedlings. |

The release asset `seed-tray-planner.zip` has SHA-256 `38df16921864ecc7d6cb176534c4fef6fe21aa6fb0655fff0cbb761da111ed45`. The release asset `shelf-finder.zip` has SHA-256 `375bd58a364f3ee81fb1a4325c5abc0ad259518bb14886846ac85c3fe6f7726b`.

## Hosted verification

The tag's Linux job passed. Its Windows job failed the mandatory fixture integration check with “Expected clean generated fixture”. On a local Windows machine the same check failed with a shortened temporary path and passed with the full path. The workflow on `main` now supplies the full runner temp path for the Windows checks. The only differences between the tag and `main` at `50b8c90119e0cf55cb803a3c7250867f668f5ddf` are the workflow and the README quick start. [Original tag run](https://github.com/guptavernit2-afk/AgentVerse-Studio-Public/actions/runs/46142456213) · [Follow-up workflow run](https://github.com/guptavernit2-afk/AgentVerse-Studio-Public/actions/runs/46142846680)

After the workflow correction, both hosted jobs finished. The Windows 2025 and Ubuntu 24.04 evidence artifacts each reported **66 passed, 0 failed, 0 skipped**.

## PRD closeout

| Field | Checkpoint |
| --- | --- |
| PHASE | Publish the tested public snapshot and verify the anonymous first run. |
| RESULT | PASS for release publication, source download, local workbench startup and both release assets. |
| SCOPE | Public GitHub distribution of the single-user local workbench. |
| FILES | Git tag and GitHub release, two runnable assets, updated quick start, Windows runner temp-path configuration and sanitized release evidence. |
| DECISIONS | Preserve the tested commit under the new tag. Update the README on the default branch to direct visitors to this release. |
| VERIFICATION | Signed-out Edge download, complete archive comparison, frozen install, local startup and 13 standalone app checks. The [earlier acceptance recheck](predeploy-recheck.md) contains the 66-test Windows result and the exact app build and export checks. |
| LIVE RUNTIME | Windows x64, Node 26.13.1, pnpm 11.25.0, Edge 158.0.4370.45. No model calls during publication. The pre-deployment build used LOCAL_QWEN on CPU. Paid API cost $0. |
| NEGATIVE TESTS | Unknown item, rejected blank shelf update, zero and fractional counts. The original hosted Windows failure is recorded above. Deterministic worker fixtures in the offline suite are MOCK. |
| KNOWN LIMITATIONS | Node, pnpm, Edge and Git were already installed. Model provisioning, a fresh generation after publication, Codex Gate 0B and hosted application deployment were NOT RUN during this release check. |
| CHECKPOINT | Public tag `local-preview-2` at `b623561929fcefd4aa2fe7ae25fafad0ab18947a`. |
| NEXT | Released for local use and returned to the owner. |
