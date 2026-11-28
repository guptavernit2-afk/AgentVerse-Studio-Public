# Phase 4 · Requirement-to-Proof Graph

**Result — PASS on the local engineering route.** On the approved parcel-desk mission, the proof service checked three criteria at integrated commit `4466f0f3ac94e3e5aab7d4c55855a412c878007c`. A separate local Guardian reviewed the modules and results. The delivery check then repeated the mandatory executions against the same Git objects. [Machine-readable graph, review and final cases](evidence/phase4/parcel-proof.json)

## One requirement from approval to review

| Link | Observed value |
| --- | --- |
| Mission and revision | `3247917f-db2c-4955-96de-63830f61cb45`, revision 1 |
| Integration task | `handoff` depends on `reserve` and `badge` |
| Approved criterion | Given a capacity of 5 with 5 reserved, expect zero remaining slots and an empty badge. |
| Worker commits | Capacity `72549421923319cd219709d1a61bd6f98a653a0f` and badge `b008f056a78b2549f32265fe5b1225ca24dbce8f` |
| Checked target | `4466f0f3ac94e3e5aab7d4c55855a412c878007c` |
| Check | The isolated runner invoked the capacity function with `[5,5]` and passed its result into the badge function. The host compared both outputs with `[0,"empty"]`. Exit 0. |
| Reviewed artifact | `7eaf7944f6e12cd2014a6113e65f8f2517ded61f782f498bf82181becb5c0dde` |
| Guardian | `ba650353-b420-4641-86ba-b527086ab8dc` returned `accept`. The local runtime received source snapshots and the check results. It had no editing tools. |
| Final replay | `1f6515bca6dc69d2e2aa46d9cc1f0d08ead87b79d20daf9e0d1d34594a94aef6` |

**With proof missing**, the three original contract examples and both component suites passed. Two criteria had exact evidence. The handoff criterion was `MISSING` because none of those examples used five lockers and five reservations. Both review and delivery rejected that state. The gate operator then bound an additional verifier-owned case to the original criterion. That invalidated the earlier verification for the new rule. After rerunning, the report showed 3/3 criteria covered. Delivery still rejected the candidate until its separate review completed. The fixture operator supplied no manual approval in the real parcel demonstration. [Frozen example](../../checks/parcel-proof.json)

## Phase closeout

| Field | Record |
| --- | --- |
| Phase and scope | 4. A local proof registry, exact-revision checks, case-level links, evidence inspection, an independent read-only Guardian, a manual-observation flow, a bounded repair revision and a final verification gate. |
| Files and decision | `src/proof.ts`, schema migration and dispatch in `src/missions.ts` and `src/mission-runner.ts`, CLI, protected example, tests, replay tool and cumulative gates. [CLI and architecture decision](../adr/0008-proof-review.md) |
| Windows verification | Fresh clone of `40c0746d6176886d4a501aad7cedc27ce7e4d7d6`, Node 26.13.1. `node scripts/verify.mjs 4` exited 0. 45/45 cumulative tests passed, zero failed or skipped. The live replays run in addition to the counted tests. [Windows gate](evidence/phase4/windows.json) · [Foundation](evidence/phase4/windows-0a.json) · [Tamper control](evidence/phase4/windows-fault.json) |
| Linux verification | Same revision and Node version in the cached, network-disabled CI container. `node scripts/verify.mjs 4-offline` exited 0. 39/39 cumulative tests passed, zero failed or skipped. [Linux gate](evidence/phase4/linux.json) · [Foundation](evidence/phase4/linux-0a.json) · [Tamper control](evidence/phase4/linux-fault.json) |
| Live runtime | The coding commits came from the Phase 3 Qwen workers. Phase 4 made a new offline Guardian call using Qwen2.5-Coder-1.5B-Instruct Q4_K_M and llama.cpp build 12811 on CPU. Paid API spend $0. |
| Negative tests | Missing exact example, missing or stale artifact, changed protected rules, extra model fields, absent review, and execution against a superseded SHA blocked progress. A Docker fixture (`MOCK` workers) passed the original merged suite but failed a new exact case. A single successor repair revision preserved the checks, produced a different commit, and passed. A second Docker fixture demonstrated artifact-bound manual observation. |
| Checkpoint and recovery | Use the verified workbench revision above or the Phase 4 publication commit on GitHub. The private proof database and Git workspace are stored together under the state ID in the graph. Use `proof-report` to inspect current coverage and `proof-artifact` to retrieve a receipt by hash. |
| Known limits | Coverage describes the approved examples. Check execution supports the single-repo JavaScript pipeline. Manual observations depend on the local owner's judgment. The small model's assessment is advisory and a required passing review cannot override failed checks. The hosted Codex gate remains unexecuted. |
| Next | Phase 5 is the interactive town workbench with real event-driven agent movement, an evidence inspector and approvals. Awaiting owner review. |

The first Windows coverage-wrapper run incorrectly inherited the parent Node test context, which suppressed TAP counts. The verifier rejected it. Clearing the inherited test context for the child process restored normal independent reporting. Node measured 97.92% line coverage in the proof engine and 96.56% across the source modules loaded by the coverage run. The aggregate excludes unloaded modules, including mission-runner.ts. [Per-file coverage](evidence/phase4/line-coverage.json)
