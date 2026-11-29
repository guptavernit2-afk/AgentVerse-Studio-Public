# AgentVerse documentation

[User guide and diagrams](../README.md) · [Contributing](../CONTRIBUTING.md) · [Local release evidence](phases/final-closeout.md)

## Find the right guide

| I want to… | Start here |
| --- | --- |
| Try a build in my browser | [Hosted quick start](../README.md#try-your-first-build) · [Live builder](https://agentverse-studio-demo.vercel.app/) |
| Inspect the public release | [Hosted verification report](phases/hosted-builder-release.md) · [Product brief and hosting notes](hosted-builder-prd.md) |
| Run AgentVerse or a bundled app | [Quick start and troubleshooting](../README.md#run-a-finished-app) |
| Understand how approval, repair and delivery work | [Architecture diagrams](../README.md#architecture) · [Form build decision](adr/0016-approved-form-build.md) |
| Enroll an existing JavaScript repository | [Project intake](adr/0010-project-intake.md) · [Steering and delivery](adr/0011-steering-delivery.md) |
| Reproduce a test result | [Verification setup](verification.md) · [Exact release revisions and replay commands](phases/final-closeout.md#reproduce-the-release-checks) |
| Back up or restore a mission | [Local app and recovery guide](adr/0012-local-app-and-recovery.md#backup-and-recovery) |
| Understand safety boundaries and check ownership | [Isolation decision](adr/0003-isolation.md) · [Phase 0 threat model](security/phase-0.md) |
| Check asset and tool terms | [Third-party notices](licenses/phase7.md) · [Model and runner terms](adr/0004-local-engineering.md) |

## Architecture decisions

The [original PRD](../PRD.md) records the original product and completed phase requirements. Read it alongside the decisions below. ADR 0004 sets the current single-developer, local workbench scope and $0 paid-API budget.

| Subject | Decisions |
| --- | --- |
| Foundation | [0001 · Stack](adr/0001-stack.md) · [0002 · Runtime](adr/0002-runtime.md) · [0003 · Isolation](adr/0003-isolation.md) · [0004 · Local engineering](adr/0004-local-engineering.md) |
| Existing repositories | [0005 · Repository workbench](adr/0005-repo-workbench.md) · [0006 · Local missions](adr/0006-local-missions.md) · [0007 · Git integration](adr/0007-git-integration.md) · [0008 · Proof review](adr/0008-proof-review.md) |
| Desktop and delivery | [0009 · Harbor District](adr/0009-town.md) · [0010 · Project intake](adr/0010-project-intake.md) · [0011 · Steering and delivery](adr/0011-steering-delivery.md) · [0012 · Local app and recovery](adr/0012-local-app-and-recovery.md) |
| New apps | [0013 · Idea planning](adr/0013-idea-planning.md) · [0014 · Generated baseline](adr/0014-generated-baseline.md) · [0015 · Journal build](adr/0015-journal-build.md) · [0016 · Approved form build](adr/0016-approved-form-build.md) · [0017 · Retain tested behavior](adr/0017-retain-tested-form.md) |

## Phase history and evidence

| Checkpoint | Closeout |
| --- | --- |
| Foundation and local inference | [0A · Verifier harness](phases/0a-closeout.md) · [Local CPU model trial](phases/local-model-trial.md) |
| Local repair and missions | [1 · Repository repair](phases/1-closeout.md) · [2 · Missions](phases/2-closeout.md) · [3 · Integration](phases/3-closeout.md) · [4 · Independent proof](phases/4-closeout.md) |
| Workbench UI and delivery | [5 · Harbor District](phases/5-closeout.md) · [6 · Intake](phases/6-intake-closeout.md) · [6 · Steering and delivery](phases/6-closeout.md) · [7 · Full-stack preview and recovery](phases/7-closeout.md) |
| New app approvals and builds | [8A · Planning](phases/8a-closeout.md) · [8B · Protected baseline](phases/8b-closeout.md) · [8C · Rain Journal](phases/8c-closeout.md) · [8D · Form builds](phases/8d-closeout.md) |
| Blind trials and repair retention | [8E · Frozen blind trial](phases/8e-closeout.md) · [8F · Retained repairs](phases/8f-closeout.md) |
| Local release | [Exact-commit downloads and final verdict](phases/final-closeout.md) · [Windows gate](phases/evidence/final/windows-gate.json) · [Linux gate](phases/evidence/final/linux-gate.json) |
| Workbench UI review | [Desktop and mobile checks, screenshots and local preview instructions](phases/ui-review.md) |

Closeouts record the implementation revisions, commands, mandatory failures and links to sanitized evidence. A **MOCK** result covers a deterministic fixture. **LOCAL_QWEN** records execution by the pinned local model. **NOT RUN** marks unexecuted work, and **BLOCKED** identifies an unavailable prerequisite.
