# Phase 0A scope and evidence map

The owner's approval covers the offline research, toolchain, Git checkpoint, known fixture, independent oracle, CI skeleton and mandatory offline checks. The original v2 PRD is byte-preserved. Decisions supplement it. The review's optional dashboard release, feature cuts and relaxed percentage-based release threshold were not adopted.

| Gate 0A obligation | Executable evidence |
| --- | --- |
| Clean reproducible install | Fresh local clone with exact Node/pnpm versions, clean Git status and no installed tree; frozen install using only a prepared store |
| Lint, types, unit, integration, security, build | Root commands and real child exit codes; TAP counts include failures, cancellations, skips and todos; compiled fixture is executed |
| Typed MOCK start/tool/end | Typed union and decoder, known observations recorded around the actual patch; forged, malformed and unsupported observations rejected |
| Distinct platform, original, worker and verifier | Real paths and independent Git dirs; baseline and candidate SHAs/tree IDs, actual diff, preserved clean original |
| Frozen acceptance suite | Protected hash checked before target execution; broken baseline exits 1, candidate exits 0; suite tamper and unexpected candidate script rejected |
| Secret exclusion | Gitleaks 8.30.0 on a materialized tracked snapshot and sanitized evidence; a synthetic positive control must return the designated detection exit |
| Integration path and unsupported modes | Stack, runtime and isolation ADRs, risk report, competitor matrix; separately measured offline 0.172.0 protocol surface |
| Honest failure propagation | Repeat the full verifier on a disposable committed source copy with a modified oracle; expect nonzero gate exit and retain the sanitized failure summary |

The executable mapping is in [checks/gate-0a.json](../../checks/gate-0a.json). A mapping is evidence of coverage planning. Actual gate runs in fresh checkouts supply the outcomes. Provider sessions, containment qualification, account access, usage, cancellation, process-tree reaping and live changes require Gate 0B.

## Local environment inspected

Windows x64 26H2 build 26300.10075, Intel Core Ultra 5 225H, 14 logical processors, 15.44 GiB visible RAM. Installed host Node 24.15.0, Git 2.55.0.windows.4, PowerShell 7.6.9, Docker CLI 29.9.2; the earlier inspection showed the Docker WSL2 backend stopped. Provisioning used a project-local Node 26.13.1 Windows x64 archive, SHA-256 e2edda75bfb089654705cf65a13b58933bfd5f57148e8ebda916f58a2474f1f7. The GitHub repository advertised zero refs (Git exit 2) immediately before local initialization. The existing desktop Codex binary was 0.171.0-alpha.13.2. The independent protocol probe used an official 0.172.0 binary.

## Handoff

Archive only sanitized reports against an immutable source commit. Keep the subsequent evidence-only checkpoint distinct from that source SHA. A passing 0A leaves Gate 0B awaiting owner approval. Phase 1 additionally requires a new phase decision.
