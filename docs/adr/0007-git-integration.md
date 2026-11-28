# Phase 3 · Integrating reviewed local changes

An approved mission can combine independent JavaScript workers into one tested Git commit. The operator registers a versioned interface and a verifier-owned set of end-to-end examples. Each example gives the arguments to the first function and an expected output at every stage. Subsequent functions receive the preceding return value as their sole argument. Every stage must name a code task and the export in its frozen case suite. The integration task must depend on every code stage. The JSON contract is copied into private SQLite state and bound to its mission, plan revision, specification and version by a SHA-256 digest.

## Owner workflow

Start with an approved mission and a private state directory from the Phase 2 workflow. Inspect the registered contract before approving the digest printed in the mission view.

```powershell
node scripts/mission.ts contract --state $state --id $mission --digest $plan --file $interfaceFile
node scripts/mission.ts approve-contract --state $state --id $mission --digest $plan --contract $interfaceDigest
node scripts/mission.ts start --state $state --id $mission --digest $plan
node scripts/mission.ts show --state $state --id $mission
node scripts/mission.ts integrate --state $state --id $mission --digest $plan --contract $interfaceDigest
```

See the [parcel contract](../../checks/parcel-interface.json) for a complete example. To replace a contract before dispatch, supply the previous digest to `contract --contract`, review the new version, and approve its digest. Once a task starts, a contract change requires a new plan revision. Owner-authored changes cannot overwrite an active interface version. The model only receives its allowed module and relevant interface text. Each new worker gets an isolated clone and named attempt branch. Its enrollment records the contract digest and its output stays bound to the tested candidate SHA.

When a worker passes the independent Phase 1 checks, the same SQLite transaction moves it to review and sends its scoped `artifact_ready` handoff to the registered integration task. The handoff names the sender task, receiver, writable path, worker run, immutable SHA, plan revision and contract version. The integration service requires the complete set and reopens each private run to check its evidence and Git history.

A pre-Phase-3 mission with completed, unbound candidates can use `contract --adopt` explicitly. Adoption records that these workers predate the interface. It checks and retests their exact commits under the new contract. This is how the two original Phase 2 commits entered the parcel demonstration. A second demonstration dispatched real workers after contract approval.

## Publication and recovery

The service reserves one writer per contract, creates a private clone, and initializes separate staging and integration branches at the approved base. It fetches each immutable candidate by SHA. Every commit in the bounded attempt must descend linearly from the approved base, modify only its allowed regular file, and preserve the protected checks. A Git conflict leaves the conflicting index and files available for inspection. Stale originals require a newly reviewed candidate.

The verifier reads the staged commit by SHA. It reruns every protected module test, repeats the host comparisons, then runs the composed pipeline inside the cached network-disabled Docker image. The host retains the expected traces and compares the intermediate and final outputs. A failed check quarantines the proposal. The private integration branch stays at its prior head.

A passing proof and candidate SHA are durably recorded before publication. Under a SQLite writer lock the service rechecks approval, handoffs and original repository state; Git then compares and swaps the integration ref from the expected base to the verified SHA. Completion records and task transitions commit together. The original repository and platform branches never receive a feature merge.

After an interrupted run use `mission.ts reconcile` with the same state, mission, plan and contract arguments. A live supervisor retains the reservation. If the owner process is gone, a durable verified intent can be reconciled from the actual Git ref. An unexpected HEAD, dirty workspace or interruption before verified intent requires inspection. Repeated completion leaves the existing commit and event intact. Review the private clone from its reported workspace ID under the state directory. The promoted branch is `studio-integration`.

## Verification scope

Supported features compose dependency-free named exports with bounded JSON inputs and outputs. This phase exercises users' observable feature behavior through the composed functions. HTTP routing, browser screens and general multi-repository integration are outside this contract format. Handoffs contain tested artifacts. General agent messaging remains a later workbench concern.

Use the fresh-checkout prerequisites in the README. The cumulative commands are `node scripts/verify.mjs 3-offline` on the portable lane and `node scripts/verify.mjs 3` for the full local lane. The full gate also takes the Phase 1/2 replay variables and `STUDIO_PHASE3_FIXTURE`, the private directory containing the two integration fixture references and crash observations. It reruns both baseline and merged behavioral checks and ties them to the original worker outputs. The protected release evidence excludes private journals, local repo copies and raw inference sessions.
