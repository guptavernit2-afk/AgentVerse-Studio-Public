# Phase 0A closeout

| Field | Recorded outcome |
| --- | --- |
| PHASE | 0A · Offline foundation and feasibility |
| RESULT | **PASS** on native Windows x64 and network-disabled Linux x64, from independent fresh checkouts of the same source. |
| SCOPE | Repository baseline, pinned development tools, CI skeleton, schema-only Codex probe, known MOCK worker, protected acceptance oracle, independent Git evidence, research and threat model. The original MVP and later gates remain in the PRD. |
| FILES | 32 tracked files at the verified source, including the PRD, README, AGENTS, project configuration, CI, checks, scripts, typed fixture and tests, three ADRs, research, security and phase plan. The following checkpoint adds this closeout, six evidence JSON files and their checksum manifest. |
| DECISIONS | App Server over stdio is the live spike candidate. Its actual execution permissions remain unqualified. Start with one target stack profile. Keep original, worker and verifier distinct, pin the acceptance suite, retain the real red baseline, and reject unknown fixture code. Preserve project and per-task limits as separate ceilings. Full details in [phase plan](0a-plan.md) and [ADRs](../adr/). |
| VERIFICATION | `node scripts/verify.mjs 0A` exited 0 in both environments. Each ran 2 unit, 1 integration and 6 security tests; 9 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo. Each also executed its compiled fixture and independent red/green acceptance checks. Detailed command arguments, exit codes and durations are in the lane reports below. |
| LIVE RUNTIME | **NOT RUN**. Zero product-agent sessions and zero model turns. The official 0.172.0 CLI generated schemas locally. No live budget or account was used. |
| NEGATIVE TESTS | Altered suite, unauthorized package script, unknown fixture contents, non-SHA verification, misleading runtime completion, malformed events, overlapping roots, directory aliases and multiply-linked input covered. The separate tamper control made the entire gate exit 1 in both lanes. A synthetic secret made Gitleaks exit 23 as configured. |
| KNOWN LIMITATIONS | Only the known benign fixture executes on the host. Hosted GitHub Actions has not been dispatched. The Windows lane used a normal local user for temporary junction creation. Only the Linux lane enforced network isolation at the container boundary. Generic secure target execution, provider auth, usage, steering, cancellation and orphan cleanup require Gate 0B. Pixel Office's referenced source repository returned 404. |
| CHECKPOINT | The source SHA is `06c9a42cc0cc20d2bebb5e8d6aa5721ddf36a061`. For recovery, make a separate local clone, detach at that SHA and run the [reproduction steps](../../README.md). The immutable evidence-only commit is discoverable with `git log -1 --format=%H -- docs/phases/0a-closeout.md`. |
| NEXT | **Gate 0B awaits owner approval.** Specify the credential route, permitted model, billing constraints, disposable workspace location and isolation mode. Proposed live limits remain two sessions, one turn each, five minutes per turn and zero automatic retries. Phase 1 requires its own approval. |

## Evidence from the verified source

| Check | Native Windows x64 | Linux x64, Docker WSL2 |
| --- | --- | --- |
| Environment | Windows build 26300, Git 2.55.0.windows.4 | Kernel 6.18.58.1-microsoft-standard-WSL2, Git 2.39.5 |
| Toolchain | Node 26.13.1, pnpm 11.25.0, Gitleaks 8.30.0 | Same pins |
| Frozen install, lint, strict typecheck, build | Each exited 0 | Each exited 0 |
| Independent test on broken base | `234c284b9d22f5353ad8a9e23867c13476749f83`, exit 1 | `dc9934af1121962d5bb244eac022382c46b41c20`, exit 1 |
| Same test on repaired candidate | `6c3b8419adff6853633bdb4986d5d522cbb716a7`, exit 0 | `fe1c706eb31ea25d187d9a8ac3b9cd535d34907f`, exit 0 |
| Original repo after the attempt | Base HEAD and original contents preserved, clean | Base HEAD and original contents preserved, clean |
| Secret scanning | 32 tracked files and sanitized evidence clean; detector positive control exit 23 | Same result |
| Deliberately changed acceptance suite | Entire gate exit 1 at integration; build did not run | Same result |

The known MOCK worker changed `a - b` to `a + b`. The trusted suite was frozen before the attempt at SHA-256 `b08a87b9d0eb638a3f9e3963fda220d6e23dfe1e69b7a7cca114d95ea8ddad1c`. Fixture SHAs identify the disposable repos used for those runs. The reports preserve the actual diff, fixture tree IDs and test observations. The platform Git history contains the harness and its evidence.

- [Windows gate report](evidence/0a/windows.json) and [Windows tamper control](evidence/0a/windows-fault.json).
- [Linux gate report](evidence/0a/linux.json) and [Linux tamper control](evidence/0a/linux-fault.json). The qualified run used `--network none`, a read-only root filesystem, no Linux capabilities, a non-root user, and an input bundle mounted read-only. Offline check image ID `sha256:621f99c73575530be1cba0d6c431ed91cf929b624bb04bb6143ee974a8e68436`.
- [Codex protocol probe](evidence/0a/schema.json). The local CLI generated 331 JSON files and the probe located all eight required method names. This establishes the advertised protocol surface.
- [Registry advisory snapshot](evidence/0a/advisories.json). During connected preparation, `pnpm audit --registry=https://registry.npmjs.org --audit-level high --json` exited 0 and reported zero advisory counts across severities. [SHA-256 manifest](evidence/0a/SHA256SUMS).

## Issues found during verification

1. Managed Windows shell restrictions prevented creating a test junction. The same harmless fixture ran on the native user lane. The fixture uses a local clone with copied Git objects and no hardlinks.
2. The first fresh Windows gate rejected missing machine-readable test counts. All suites now request TAP explicitly, and the gate requires a positive count with every test passing.
3. The first network-disabled Linux install lacked pnpm's cached registry metadata. Image preparation now carries that metadata and the content store. The passing rerun retained supply-chain policy checks and disabled network access.
