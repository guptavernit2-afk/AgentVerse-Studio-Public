# Local mission planning and dispatch

Phase 2 uses the existing Qwen CPU model for planning and coding. SQLite owns approval, eligibility and task state. A mission targets a small, owner-controlled JS repository within the Phase 1 input contract. A frontend or backend task proposes one scoped module change. Integration is a distinct role with a registered end-to-end criterion. Real Git integration requires Phase 3.

## Brief and CLI

Keep the brief outside the target repo or commit it before enrollment. Supply an absolute repo path, a short issue description and up to eight check registrations. Each code registration identifies the one writable file, a protected Node test and its JSON case suite. The workbench pins branch, base SHA and check hashes. It exposes up to three concrete examples per check for planning. The verifier runs every registered case on the candidate. The owner supplies an observable end-to-end criterion for an integration registration.

```json
{
  "repo": "C:/projects/parcel-desk",
  "brief": "Show an empty badge at zero available lockers. Compute remaining capacity after reservations.",
  "checks": [
    {"id":"badge","file":"parcel-badge.mjs","test":"badge.test.mjs","cases":"badge.cases.json"},
    {"id":"reserve","file":"remaining-slots.mjs","test":"reserve.test.mjs","cases":"reserve.cases.json"},
    {"id":"handoff","kind":"integration","criterion":"Given five lockers with five reserved, expect zero remaining and an empty badge."}
  ]
}
```

```powershell
node scripts/mission.ts plan --state $state --brief $briefFile --budget 4
node scripts/mission.ts show --state $state --id $mission
node scripts/mission.ts approve --state $state --id $mission --digest $digest
node scripts/mission.ts start --state $state --id $mission --digest $digest
node scripts/mission.ts show --state $state --id $mission
node scripts/studio.ts review --state $state --id $workerRun
```

Use an existing private state directory outside both the workbench and target. `plan` returns a mission ID, revision and digest. The local owner reviews the goals, dependency edges, files and criteria before approving that digest. `start --task <check-id>` dispatches a single eligible task. `revise` takes the current digest and a new brief file. It saves a new requirement, criterion and scope snapshot, invalidates the previous approval and fences earlier in-flight results. `show --revision <n>` reads a historical snapshot. `cancel --revision <n> --task <id>` stops pending work or signals the active Phase 1 worker. `recover` reconciles dead supervisor PIDs conservatively.

## Model boundary

The planner generates role, implementation goal, dependencies and its choice of a registered criterion. A JSON grammar gives each registered check one task key. The host validates references, roles, complete check coverage, permitted criteria, prerequisite edges and cycles. Validation allows a single correction with the observed rejection. Raw prompts and responses are retained in private planning directories. Planning uses at most 1,024 output tokens per call and a 4,096-token context. The coding provider retains the Phase 1 limits. No hosted model, credential or paid fallback is used. Role assignments and prose still require human judgment.

## Storage and limits

The Phase 2 schema lives in `missions.sqlite` alongside the Phase 1 journal. A revision contains the approved inputs and full structured plan. Its digest includes the revision number. Task slots carry leases, supervisor PIDs, worker run IDs, candidate SHAs and terminal reasons. A transition and its history event commit in one transaction. The shared cap is two active reservations per state directory. A duplicate start cannot reserve the same task twice. The default mission budget is eight worker runs, selectable from one through twenty at creation. Revisions consume the original remaining budget. New dispatch closes one hour after the first reservation. Each coding worker retains its eight-minute deadline and two-generation limit.

Independent tasks may overlap. Production dependencies require integration evidence. A green worker moves to review only after the supervisor reopens the actual Phase 1 record and matches the check hashes, scope and commit. Disposable scheduler tests use explicitly labeled MOCK integration events. The live API has no path for applying those events to a local-model plan. An uncertain crashed worker holds its slot and requires operator investigation. Reusing the same mission to redispatch it automatically could duplicate work. A stopped private state directory, its Git clones and SQLite files form the recovery backup.

## Reproduce the gates

Use the prepared offline toolchain and fresh-checkout procedure in the README. Run `node scripts/verify.mjs 2-offline` for cumulative cross-platform controls. For the full Windows gate run `node scripts/verify.mjs 2` with the Phase 1 replay variables and `STUDIO_PHASE2_STATE`, `STUDIO_PHASE2_MISSION`, `STUDIO_PHASE2_HOLDOUT_STATE`, and `STUDIO_PHASE2_HOLDOUT`. Supply one exercised real mission and one separate, unapproved real planner fixture. The gate validates transcript digests, replays the verified candidates against their exact baselines, checks the approval/lease history, and confirms zero starts in the holdout. Live acceptance tests authorize only the disposable repo fixture and record the gate operator as the approving actor.
