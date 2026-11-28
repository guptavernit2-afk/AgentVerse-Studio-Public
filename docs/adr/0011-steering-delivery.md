# Owner revisions and local delivery

## Change an assignment

Open **Mission control → Steer workers** in a local coding mission with an approved plan and interface. Pick a coding task and its role, write the instruction for the next worker turn, and supply pipeline arguments and one expected result per stage as JSON arrays. For a weighing station, inputs `[11,10]` and outputs `[1,"1 gram"]` specify both the calculation and the new singular label.

**Review impact** lists affected tasks, upstream candidates eligible for reuse, and the registered checks that will run against the integrated revision. Discarding the proposal leaves the active mission alone. **Apply revision for approval** saves an immutable revision in SQLite. New dispatch requires both plan and interface approval. A running worker from the prior revision loses its lease, receives cancellation, and its late result becomes stale. The scoped instruction goes into the newly approved worker's real model prompt. You can also cancel a selected worker, retry within the mission's existing attempt limit, or change the assigned coding role through a revision.

Only an independently verified, completed upstream candidate whose assignment, scope and interface stage match can be carried forward. Its original run and commit stay visible. All component suites and composition examples run again on the combined candidate. The owner example supplements the protected repository tests. Conflicting changes to committed expectations require a project against an updated source commit. This implementation supports the enrolled JavaScript pipeline and its declared stage order.

## Inspect and deliver

After integration, run proof checks, request Guardian review and check delivery. In **Mission control → Preview and export**, **Show executed tests** opens the final verifier's component and pipeline results. **Start isolated preview** opens a separate loopback origin. Enter a JSON argument array to execute the candidate in a network-disabled Docker container and inspect each stage's value. The preview accepts its own form submissions, uses a random URL and receives no town session cookie. Stop it from the workbench. Inactivity expires the preview after five minutes.

Approve or reject the delivery after inspection. A rejection closes the preview and the server refuses export. Approval enables the ZIP download. It contains the candidate's tracked files, a README and a JSON manifest with the exact SHA, plan, interface, test results and Guardian review. The private mission database and local model files stay on the machine. The export size limit is 32 MiB of tracked source. Source licenses travel with the project.

**Restore and recheck checkpoint** creates a separate private clone and a new commit with the same Git tree. It runs the protected component tests and pipeline checks on the restored commit and shows its SHA and receipt. The selected repository and approved candidate keep their existing refs.

## Reproduce verification

Use `node scripts/verify.mjs 6-offline` for the cumulative portable lane after preparing the pinned tools and package cache. The full local command is `node scripts/verify.mjs 6` with the prior private model fixtures, cached Docker runtime, local model and supported browser available. The full gate runs both the original fresh-repo journey and a second journey that changes the requirement during real inference. Both operate on newly initialized private fixture repositories.
