# Phase 4 requirement evidence and independent review

The owner-approved plan fixes each task's criterion. The check registry binds each code example to its protected Node test, command, suite and reference implementation of the host comparison. The contract covers the complete feature. An owner additionally maps the integration criterion to an exact executable example or explicitly designates it for manual observation. Registering this rule freezes it for the contract. The local operator is the trust boundary. Model output has no CLI, database or Git authority.

Use the mission CLI with the existing private state directory. Set `$ref` to `@('--state',$state,'--id',$mission,'--digest',$plan,'--contract',$contract,'--sha',$sha)` in PowerShell. The SHA must be the integrated target commit.

```powershell
node scripts/mission.ts proof-rule @ref --file checks/parcel-proof.json
node scripts/mission.ts proof-check @ref
node scripts/mission.ts proof-report @ref
node scripts/mission.ts guardian @ref
node scripts/mission.ts delivery-check @ref
node scripts/mission.ts proof-artifact @ref --artifact $hash
```

The report identifies each requirement and its approved revision, criterion, assigned task and role, worker attempt and commit, integrated SHA, check and independent review. All automated cases execute inside the existing isolated runner. The host supplies the expected values and checks the returned values. The proof artifact records command, exit, duration, suite hashes, verifier and outputs. Its content hash identifies the stored record. The final check repeats the executions and stores a second immutable receipt linked to the review.

An absent proof, missing example, stale revision, failed check or blocking Guardian finding prevents delivery. A pending or interrupted verification invalidates the previous active receipt. The Guardian receives the exact sources and results through a separate offline model call. It can return only a verdict and finding. For an explicitly manual integration criterion, `observe @ref --artifact $hash --observation $note` records the local owner's observation and invalidates a prior review. Manual acceptance still requires passing all mandatory automated checks.

For a failed verified candidate, `repair-plan @ref` proposes one successor revision with the same requirements, checks and a failure receipt. Reapprove the plan and contract, register the same rule, and dispatch through the mission CLI. Mission budget and per-worker attempt limits apply. Prior receipts cannot certify a successor. This CLI evaluates delivery eligibility. The preview and export workflow is scheduled for Phase 6.

Use a fresh checkout and the frozen toolchain described in the README for each verification lane. Run `node scripts/verify.mjs 4-offline` for the portable gate and `node scripts/verify.mjs 4` for the full gate. The full gate needs the Phase 1–3 replay inputs, a running local Docker engine with the pinned image cached, and the prepared local model and binary. Set `STUDIO_LOCAL_MODEL` and `STUDIO_LLAMA_BIN` to their absolute paths when they are outside the checkout. Set `STUDIO_PHASE4_OUTPUT` to an existing private directory to keep the verification state there. The closeout includes the generated state ID and sanitized evidence.

The new tables migrate existing schema-v2 mission stores in place. Retain the private state, including Git workspaces and SQLite files, together. `proof-report` reopens the active evidence. Local Guardian quality is bounded by the small model, and the graph describes the approved criteria.
