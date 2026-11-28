# Phase 6 · Steering, preview and delivery

**Passed on the local engineering route.** In a fresh weigh-station Git repo, the browser operator changed a label requirement while the assigned Qwen worker reported `GENERATING`. The original repository stayed clean at `0c2b27cb352db060effd3ef47c8b9b659e524a2b`. The local Captain, coding workers and Guardian used Qwen2.5-Coder-1.5B-Instruct Q4_K_M on CPU with llama.cpp. Paid API usage was $0. [Recorded project and tested diff](evidence/phase6/steering-project.json)

## What changed during work

For gross weight 11 and tare 10, the approved revision requires the pipeline to produce `[1,"1 gram"]`. Other quantities keep their usual labels. The operator first discarded an impact proposal. Applying the subsequent proposal fenced revision 1 at 2026-11-27T17:29:38.296Z. Its label run `deab44f2-5208-4195-b025-a0052b189c57` settled as stale. An integration request using the original plan and interface returned HTTP 409. Revision 2 needed fresh approvals. Its new coding run `c0983d00-2170-4994-825a-5a4aaae5e8f2` received the scoped instruction in its recorded prompt. The completed backend commit `4718e99722ade484ad089c7821baf27ddcd43c48` was reused and retested. [Owner entered the change](evidence/phase6/steering-impact.png) · [Revision approval](evidence/phase6/steering-plan.png) · [Timestamped mission and worker events](evidence/phase6/steering-timeline.json)

The original intake mission from the same clean checkout was also used to display the complete impact review for the same edit. The operator discarded that proposal. [Impact and planned tests in the browser](evidence/phase6/reviewed-impact.png)

## Tests on the delivered commit

The revised label check first recorded `"1"` for input `[1]`, with expected value `"1 gram"`. The integrated candidate was `b85d89bb6715f40e47a4fd3c3bcaed5de8620a75`. Guardian accepted it, and the final delivery verifier repeated the checks on that SHA. The unchanged repository tests have three backend and three label cases. The independent verifiers additionally check three backend and four label examples. Integration runs the three original traces, the singular-label trace, and an independent replay of that revised criterion. [Exact inputs, observed outputs, review and receipt](evidence/phase6/steering-live.json) · [Combined diff](evidence/phase6/weigh-station.patch) · [Diff in the browser](evidence/phase6/steering-diff.png)

## Preview, export and restore

In **Mission control → Preview and export**, the browser entered `[11,10]` and observed `[1,"1 gram"]` on a separate loopback host. No town session cookie reached it. Stopping the preview closed the listener. Rejecting the delivery caused a direct export request to return HTTP 409. The browser then approved the delivery and downloaded a ZIP. Each tracked file in the archive matched the delivered Git blob, and the evidence hash matched the owner decision. An independent extraction passed all 6 native tests in a network-disabled, read-only Docker run. Restoring the checkpoint produced a separate commit `0e2d544827c2e0688e32485104c54c5865ab3b36` with the same tree and reran the component checks and 5 integration executions. [Preview screenshot](evidence/phase6/steering-preview.png) · [Verified ZIP](evidence/phase6/steering-export.zip) · [Standalone ZIP test](evidence/phase6/export-replay.json)

## Mandatory gates

| Fresh checkout of `eb64fed23bf80e403b04f800a2e01e1c74e79225` | Observed result |
| --- | --- |
| Windows, Node 26.13.1 · `node scripts/verify.mjs 6` | 56 counted tests passed, zero failed or skipped. The gate also ran the model replays, the town browser journeys and both fresh-project journeys in 14.9 minutes. [Gate](evidence/phase6/windows.json) · [Foundation](evidence/phase6/windows-foundation.json) · [Tamper control](evidence/phase6/windows-fault.json) |
| Linux, Node 26.13.1 · `node scripts/verify.mjs 6-offline` | 50 counted tests passed in a network-disabled cached container. Zero failed or skipped. [Gate](evidence/phase6/linux.json) · [Foundation](evidence/phase6/linux-foundation.json) · [Tamper control](evidence/phase6/linux-fault.json) |
| Coverage | 97.12% lines and 83.52% branches across loaded server sources on Windows. [Per-file coverage](evidence/phase6/coverage.json) |

The portable regressions cover owner revision conflicts, approval rejection, stale leases, cancellation and retry, preview startup failure, cancellation during startup, cross-origin requests and cleanup. Both cumulative gates checked the clean install, lint, types, unit, integration and security suites, build and secret scans. Each also confirmed the expected failure after tampering with a protected test.

## Decisions and limits

The preview executes the enrolled JavaScript pipeline. Edits fence running turns from the superseded revision. A completed unaffected upstream candidate can be reused after its assignment, scope and interface have been checked. The merged candidate always receives fresh proof. Export and restore require a separate owner decision. The gate exercised that decision through browser automation. [Implementation and operator guide](../adr/0011-steering-delivery.md)

During preflight the browser could not select the worker from its exact accessible name. Explicit control labels fixed selection. Opening an additional preview tab required a shared browser context. The initial preview referrer policy also prevented the browser form from supplying the required origin. The preview now uses a same-origin referrer policy and retains its origin check. These fixes were included before both clean-checkout gates. Local development stops here for owner review.
