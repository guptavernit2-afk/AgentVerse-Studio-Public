# AgentVerse Studio — Product Requirements & Engineering Specification

**Version:** 2.0 | **Date:** 2026-11-27 | **Status:** proposed baseline, awaiting Phase 0 approval  
**Repository:** `agentverse-studio` (new repository; working product name)  
**Audience:** project owner, Codex implementation agent, contributors and reviewers  
**Supersedes:** the original AgentVerse civilization-simulation PRD. Do not implement that PRD in this repository.

> **Product in one sentence:** An interactive, animated engineering town where a manager agent delegates real software projects to specialized coding agents, users steer their work, and every delivered change is backed by reviewable execution evidence.

## 0. Instructions for Codex — read first

This document is the authoritative product baseline. You are building AgentVerse Studio, not a simulated society, chatbot, static dashboard or animated mockup. Do not create an entire autonomous system in one pass.

- Start with **Phase 0 only**. First read this entire document, inspect the actual repository and environment, identify feasibility risks, and propose an implementation plan. Wait for the owner to approve before writing implementation code. The owner may approve a small feasibility spike separately.
- At each subsequent phase, restate the phase objective, files/modules likely to change, assumptions, test plan, and security impact. Implement only the approved scope. Stop at the end of the phase and present evidence for review. Never start the next phase automatically.
- Treat the PRD, explicit user decisions, and recorded ADRs as requirements. If they conflict, stop and identify the conflict. Do not quietly weaken a gate or substitute a mock for a real capability.
- Use actual terminal outputs and checked artifacts to support claims. No invented tests, screenshots, provider capabilities, successful builds, pricing, usage figures, agent activity or security guarantees. A mock is explicitly labeled `MOCK`; an unrun live test is `NOT RUN`. An unavailable prerequisite is `BLOCKED`, not `PASS`.
- The coding agents used **inside the application** are distinct from Codex building this application. Their credentials, runtime, workspaces, permissions and costs must be treated separately. Never expose the platform's own repository to product agents by default.
- Keep code modular, strictly typed, small, documented and reproducible. Pin a compatible toolchain and lockfile. Avoid unnecessary frameworks, premature microservices and feature creep. Record significant changes in ADRs. Do not add libraries without explaining the need and checking license/security compatibility.
- No real remote deployment, package publication, Git push, credential discovery, destructive filesystem action, privilege escalation or paid live execution without explicit authorization. Do not disable sandboxing to make a test pass. No hardcoded tokens or collection of raw hidden model reasoning.
- Do not commit `.env`, runtime sessions, target-project copies, private logs or artifacts containing secrets. Only store sanitized evidence in the platform repo. Ask the owner before a Git push or destructive cleanup; local phase checkpoint commits may be made if approved.

### Mandatory phase closeout format

```text
PHASE: <number/name>
RESULT: PASS | FAIL | BLOCKED
SCOPE: implemented / deliberately deferred
FILES: added / changed / removed
DECISIONS: ADRs and deviations from PRD
VERIFICATION: exact command, environment, exit code, pass/fail/skip counts, artifact path
LIVE RUNTIME: provider/version, approved budget, observed behavior or NOT RUN
NEGATIVE TESTS: failure injected, actual outcome
KNOWN LIMITATIONS: reproducible issues and residual risks
CHECKPOINT: commit SHA or uncommitted status, recovery instructions
NEXT: proposed scope, awaiting owner approval
```

Every phase is cumulative: rerun prior regression checks where applicable. No red mandatory gate may be overridden by a polished interface. An approved scope change requires a recorded PRD/ADR change, not an undocumented exception.

---

## 1. Product vision and pivot

### 1.1 Problem statement

A single coding assistant can build substantial software, but complex projects have dependencies, parallel work, integration risks, review bottlenecks and ambiguous completion. Users repeatedly prompt a generalist and struggle to determine who is responsible for what, why a task is blocked, which code actually changed, whether tests were executed and what happens when requirements change.

Existing multi-agent orchestrators make delegation possible, but the product opportunity is a **human-readable, interactive engineering studio**, where users can walk through an animated town, understand the state of the software project and intervene at the correct point without losing traceability. The product must support real engineering work, not fictional work performed by NPCs.

### 1.2 User experience

The user is the project owner. They enter a small technology town, approach the Captain (manager), describe a project and review a proposed technical plan. The Captain delegates work to the frontend, backend, integration and quality specialists. These are persistent role identities with separate task-scoped coding sessions. They write actual files, run real checks and exchange structured handoffs in an approved project workspace.

The user watches tasks appear and characters work at their departments. Selecting a character opens its current mission, public communications, file changes, logs, blockers and evidence. The user can send an instruction directly to a specialist, request a plan revision, pause dispatch, review a checkpoint, inspect a running preview, or approve delivery. Activity animations reflect actual events and never imply unobserved progress.

### 1.3 Product principles

1. **Real work first, world second:** a headless run must work before the animated presentation is added.
2. **AI proposes; deterministic code enforces:** the manager is not trusted to bypass scheduling, safety or verification.
3. **Evidence over self-report:** completion requires checks tied to an exact candidate revision and requirement revision.
4. **Isolation before concurrency:** agents do not share mutable workspaces. Git worktrees help coordination but are not a security boundary.
5. **User control:** plans, material changes, sensitive actions and final delivery have appropriate human approvals.
6. **Truthful UX:** separate model narration, observed execution, verified claims, blocked work and mock data.
7. **Local-first, extensible:** one owner, one active project initially; provider adapters can grow without rewriting the platform.

### 1.4 Explicit non-goals (MVP)

- Civilization simulation, autonomous economy, hunger, relationships or random social events from the former project.
- Generic agent marketplace, multi-user cloud SaaS, arbitrary untrusted remote repositories, autonomous production deployment, autonomous purchasing, unrestricted shell access, or unlimited background work.
- Building an LLM or coding harness from scratch; launching five different provider integrations at once.
- MMO, 3D/VR, licensed Marvel artwork, complex physics, pathfinding AI or gamified scores that reward unverified output.
- Promising to produce arbitrary production-ready applications from one prompt. The MVP targets small, explicitly scoped web apps and feature additions.

## 2. Existing work and proposed differentiator

Public documentation reviewed on 2026-11-27; no hands-on benchmark or source-code audit is claimed. Codex must perform a bounded Phase 0 comparison and record pinned versions/licenses before borrowing code or assets.

| Project / reference | Relevant existing capability | What to investigate |
|---|---|---|
| [Pixel Office](https://pixeloffice.org/) | Real agent coworkers, coding and live pixel-art office | Closest product; compare owner intervention, task/verification evidence and workspaces. |
| [Paperclip](https://github.com/PaperclipAI/paperclip) / [core concepts](https://github.com/paperclipai/paperclip/blob/master/docs/start/core-concepts.md) | Organizational hierarchy, delegated tasks, atomic assignment, budgets and governance | Learn about task leases and delegation; compare security, provenance and review. |
| [ChatDev](https://github.com/OpenBMB/ChatDev) | Legacy virtual software company; newer configurable multi-agent workflows | Study planning, task graphs, collaboration and human review. |
| [MetaGPT](https://github.com/FoundationAgents/MetaGPT) | Role-based software company and structured software engineering artifacts | Study contracts, architecture specifications and role responsibilities. |
| [Claude Office Visualizer](https://github.com/paulrobello/claude-office) | Animated office driven by coding-session events, boss/subagents, timeline and task views | Study event mapping, reconnection, UX and rendering; respect asset/code licenses. |
| [Official Codex SDK](https://github.com/openai/codex/tree/main/sdk/typescript) / [SDK documentation](https://learn.chatgpt.com/docs/codex-sdk) | Programmatic local coding threads and streamed events | Validate actual version, session isolation, structured results, authentication and cancellation. |
| [Codex platform / app-server overview](https://developers.openai.com/blog/codex-as-a-platform) | Client protocol with lifecycle controls and approval events | Validate app-server versus SDK for interactive control; do not assume every feature is available through both. |

**Proposed contribution, not a world-first claim:** The **Requirement-to-Proof Graph**, presented as an interactive engineering town. Every material requirement traces to tasks, approved contracts, execution attempts, immutable candidate commits, independent verification artifacts and human decisions. A user can inspect or steer an agent in the town and immediately see the actual dependency and evidence impact, not just chat text or completion percentages.

### 2.1 Core differentiation: Requirement-to-Proof Graph (RPG)

The graph connects:

```text
Requirement revision -> acceptance criterion -> task revision
  -> dependency/contract revision -> attempt -> candidate commit/tree
  -> verifier run -> evidence -> independent review -> approval -> delivery
```

Example: `REQ-03: filter expenses by category` links to frontend/backend tasks, a versioned API contract, each candidate commit, contract and browser test artifacts, and a final integration SHA. Clicking an affected item reveals what proved it, what remains unverified and why a later change invalidates that proof. A requirement revision does not rewrite or erase old evidence; it marks affected coverage stale. Delivery is blocked until required current evidence is available or a nonmandatory exception is disclosed. A mandatory failed check cannot be waived in MVP.

The town is a second view of the same graph. This makes it possible to evaluate the concept with measurable criteria (Section 15), rather than claiming an animated interface alone is innovative.

## 3. Personas and prioritized user stories

| Priority | As a project owner, I want to... | Acceptance intent |
|---|---|---|
| P0 | Describe a project to the Captain | Receive a structured, editable, coherent plan and clarification requests if needed. |
| P0 | Approve the plan before implementation | No executable task starts without a valid approval for its current revision. |
| P0 | Have specialists work on independent tasks | Real file changes, separate attempts/workspaces, dependencies enforced. |
| P0 | See actual status and blockers | Task and agent states match persisted execution events, including after refresh. |
| P0 | Verify and review work | Inspect commits, tests, evidence, review outcome and incomplete criteria. |
| P0 | Interrupt/stop work safely | Stop new dispatch, cancel running work where supported, show the actual confirmed state. |
| P0 | Review/export the final app | See a local preview or clear preview blocker, delivery report and exportable candidate. |
| P1 | Enter the town and select any specialist | Clickable animated original characters; keyboard-accessible equivalent controls. |
| P1 | Change a requirement mid-project | Revision and impact preview; affected proofs invalidated; controlled reapproval. |
| P1 | Send a message to an agent | Task-scoped instruction routed via orchestrator; delivery acknowledgment or clear queued state. |
| P2 | Swap providers, design characters, manage many projects | Deferred until the single-provider MVP passes all gates. |

P0 and P1 are required for the complete MVP, but implemented in the phase order below. P2 is post-MVP.

## 4. Engineering team and collaboration rules

| Identity (working name) | Role | Allowed responsibilities | Restrictions |
|---|---|---|---|
| Captain | Manager and architect | Clarify requirements, draft plans/contracts, assign roles, propose revisions, summarize delivery | Planning tools only initially; no arbitrary shell, direct task status mutation, final approval or bypass. |
| Architect | Frontend/UI specialist | Layout, components, accessibility, frontend tests | Work only on approved target paths; no unilateral API-contract changes. |
| Engineer | Backend specialist | Server, domain logic, storage, API and unit tests | Work only on approved backend paths; no unilateral frontend edits. |
| Connector | Integration specialist | API adapters, client-server contracts, end-to-end integration work | Must use versioned contracts; requests approval for external service access. |
| Guardian | QA/review specialist | Inspect candidate code, review against criteria, identify bugs, recommend repairs | Read-only access to candidate; cannot approve own implementation or alter acceptance tests. |

All five may use the same supported Codex model initially. Role specialization comes from context, tools, constraints, and separate sessions, not marketing labels. Captain initially handles system architecture to avoid a sixth role. Use original superhero-like designs and names; the user's Marvel concept is inspiration, not permission to use Marvel sprites, logos, voices or likenesses publicly. Allow custom skins later. Keep a license manifest for fonts, tiles and art.

### 4.1 Agent context and memory

Persistent role profile: identifier, display name, role prompt version, capability list, permission profile and optional model configuration. Project-scoped memory: approved spec, relevant task, dependency results, contract versions, handoffs, previous attempt summary and owner instructions. A provider session is scoped to a project/task/attempt and never silently reused across unrelated projects. A durable role identity does not imply unrestricted persistent conversation memory.

Only relevant project state is passed to an agent. Limit context length; summarize older accepted work with pointers. Do not grant agents access to unrelated repositories, app database, other session transcripts, raw credentials or the full host filesystem. Display concise public decisions and tool observations; never request or expose hidden chain-of-thought.

### 4.2 Handoffs and escalation

An agent sends a structured handoff: sender, recipient/role, task ID, requirement/contract version, message type (`question`, `contract_proposal`, `artifact_ready`, `blocker`, `review_feedback`), text and artifact references. The orchestrator validates recipients and access and records it. Messages are advisory, not commands. An agent may propose another task; only an approved plan revision can expand scope. Prevent unbounded loops: per-task retries and project attempt/time limits; repeated unresolved blockers escalate to the Captain and owner.

## 5. Functional requirements

### FR-01 — Project creation and safe workspace enrollment

Create a project from a user-approved empty/scaffolded local Git repository or an explicitly approved clean existing local repository under a configured workspace root. App repo and target repo are separate. Show canonical location, branch, baseline commit, detected stack and dirty/untracked state. Refuse dirty or non-Git input by default; offer explicit safe alternatives, never automatic stash/reset/delete. Disallow arbitrary host paths, symlink escapes and parent traversal. Create an immutable project baseline reference and target run workspace; do not touch user working files. Reject unsupported platforms/configurations instead of relaxing policy.

### FR-02 — Manager conversation and structured plan

Receive brief and constraints, ask essential questions, propose a project spec with stable requirement IDs and testable acceptance criteria; show assumptions, chosen stack, files/contracts, risks, phases, task graph, role assignments, dependencies, check definitions, proposed budget and permissions. Validate schema and logical structure before displaying for approval. Plans must be dynamic (not fixed task templates). A template may seed scaffolding, but must be disclosed. Plan editing produces a new immutable revision. Reapproval required before new work. The manager must not be able to invent completed task IDs, trusted results or permissions.

### FR-03 — Scheduling and state

Task statuses (persisted server-side): `PROPOSED`, `PENDING`, `READY`, `RUNNING`, `VERIFYING`, `IN_REVIEW`, `VERIFIED`, `INTEGRATED`, `BLOCKED`, `REPAIR_REQUIRED`, `FAILED`, `CANCEL_REQUESTED`, `CANCELLED`, `STALE`. `VERIFIED` means independently checked candidate ready for integration; `INTEGRATED` means candidate is in the integration history and integration checks succeeded. A task may be marked stale even after integration when affected requirements change. Project statuses: `DRAFT`, `AWAITING_APPROVAL`, `ACTIVE`, `PAUSED`, `NEEDS_ATTENTION`, `FINAL_REVIEW`, `DELIVERED`, `CANCELLED`.

A deterministic scheduler validates an acyclic graph, allocates an atomic lease per ready task, checks dependencies and budgets, and dispatches only if the current plan is approved. Dependents consume known integrated prerequisites/contracts rather than unverified files. Concurrency default 2 workers, configurable within safe limits; reserve a slot for verification/review or schedule it explicitly. No duplicate active attempt or double commit on repeated requests. Manager-generated plans that contain cycles, missing references, unsupported roles, impossible checks or empty criteria are rejected.

```text
PROPOSED -> PENDING (approved) -> READY -> RUNNING -> VERIFYING
  -> IN_REVIEW -> VERIFIED -> INTEGRATED
  -> REPAIR_REQUIRED -> READY (new attempt, within limit)
  -> BLOCKED / FAILED / CANCEL_REQUESTED -> CANCELLED
Any affected completed or running revision -> STALE (via controlled invalidation)
```

State transitions are validated in a single service, not arbitrary DB updates or provider messages. All state mutations have a durable event and actor. In-flight invalidation fences the attempt; late provider output cannot approve or merge a stale candidate.

### FR-04 — Real coding runtime

Implement a provider-neutral adapter, initially backed by an official Codex interface and a deterministic fake. Use structured streamed events, real working directories, bounded sessions and public outputs. Handle start, continue/resume (if supported), cancel/interrupt (if supported), usage reports and recoverable/terminal errors. Persist provider run/thread IDs. A missing capability must be surfaced in the UI; do not fake support. When native active-turn steering is not available, queue the instruction for the next safe turn after user confirmation. Do not claim immediate cancellation until verified; terminate/reap child process tree where required.

### FR-05 — Workspaces, contracts and integration

Each implementation attempt operates on a dedicated branch/worktree or isolated checkout derived from a recorded base SHA. Write permission is limited by actual sandbox/OS containment plus allowed-path policy checks. Agents do not edit the integration branch directly. The orchestrator inspects the actual changed paths and records diff/stat/candidate commit. Unauthorized changes reject the attempt, not just warn. Read-only reviewers cannot change candidate code. File path policy is canonical, deny-by-default, and covers symlinks, submodules, hooks, configuration and generated outputs.

Use a dedicated integration workspace with a single writer and expected-head compare-and-swap. Integrate only verified candidates from current revisions; serially cherry-pick/merge under orchestrator control. Never auto-overwrite conflicts. If the integration base changes, recompute relevant tests against the resulting merge candidate. A conflict produces an explicit repair task against the new base. A new combined tree is not equivalent to the individually verified candidates; run integration checks on it. If integration fails, retain the last valid head and quarantine the failed candidate. Use an atomic durable record of intended and observed Git operations and reconcile after crash. Preserve original target branch unless owner explicitly authorizes final merge.

Architecture artifacts include approved API request/response schemas, errors, shared conventions and storage/schema migrations. A contract revision invalidates dependent acceptance evidence. Agents must not silently change contracts. Frontend can work against an approved mock server/contract while backend develops separately.

### FR-06 — Requirement-to-Proof verification and review

A task proposal defines acceptance criteria, trusted check IDs, inputs and expected artifacts. The owner-approved check registry is separate from agent narrative. The platform runs checks independently against the exact candidate tree in a controlled execution environment. Capture command/arguments, exit code, duration, timeout, base and candidate SHA, requirement and check revision, sanitized stdout/stderr, artifact hashes and verifier identity. A screenshot is supporting evidence only, not proof of behavior. A model review is advisory quality evidence, not a substitute for a failing executable check.

The Guardian reviews the actual immutable candidate and evidence. The task is verified only when required checks pass, changed paths are permitted, relevant criteria have explicit evidence links, and independent review has no unresolved blocking findings. When a criterion cannot be automated, mark it `MANUAL_REVIEW_REQUIRED` and require owner approval backed by a documented observation. Agents cannot edit verification definitions, erase tests, replace test scripts with always-success commands, forge test output or approve their own work. Product tests and generated-app tests are distinct suites. Preserve test/check provenance; reject an attempt that changes protected tests without authorized revision. Final delivery repeats required checks on the final integration SHA, not just worker branches.

### FR-07 — User interaction and requirement revisions

Click a character to inspect current task, context summary, message log and evidence. Send a scoped instruction; persist the owner-authored request and acknowledgment. Pure questions do not mutate code. Material changes create a proposed task/requirement revision with affected dependency graph, reason, costs and acceptance checks. On approval, pause affected dispatch, fence in-flight affected attempts, mark downstream proof stale, and create new tasks/repair attempts as necessary. Unaffected verified work remains valid only when the dependency analysis and candidate/check scope justify it. If impact cannot be proven, conservatively mark affected project-level evidence stale. Old history remains visible.

Pause stops new dispatch; current executions continue or stop per explicit user option and displayed provider capability. Resume reconciles current state. Stop requests cancel, waits for confirmation, and leaves no unobserved merge or deployment. Approval requests show exact operation, scope, expiry and revision; denial leaves operation blocked. A stale approval is rejected.

### FR-08 — Animated town and command center

A 2D top-down/isometric stylized tech campus: Command HQ, Design Studio, Engineering Lab, Integration Hub, QA Lab, Town Square. Five distinctive original sprites. User controls an optional avatar or clicks buildings/characters; both lead to the same action panel. Camera pan/zoom, readable names and status markers, reduced-motion option, keyboard navigation and accessible DOM alternative. Start with low-resolution tiles and simple sprite animations; polish after correctness.

| Authoritative event/state | Visual response |
|---|---|
| Plan proposed / approval needed | Captain at command desk, approval indicator |
| Task ready/assigned | Agent walks to relevant station |
| Observed file edit/tool running | Typing/working animation with observed tool label |
| Handoff recorded | Speech bubble or meeting indicator, opens message |
| Waiting on dependency | Waiting indicator and dependency link |
| Verification started | QA station active |
| Check failed | Failure marker and repair action, not automatic success |
| All task gates satisfied | Verified marker linked to proof |
| Runtime disconnected/unknown | Unknown/offline indicator, no fake work |
| No active work | Idle, with cosmetic motion clearly nonproductive |

Additional views: project setup, Captain chat/plan approval, mission board (dependency graph + accessible table), agent inspector (task, logs, diff, proof), review inbox, timeline/history, settings/budget, and preview/export. Clickable task/requirement links connect these views. The canvas is read-only presentation; mutations use validated API commands. Backend state is authoritative. No synthetic progress percentages based on time elapsed. Progress can show verified/total tasks and criteria, with explicit stale/blocked counts.

### FR-09 — Live events, history and recovery

Persist append-only, monotonically sequenced project events. Record causal references, attempt IDs, source and sanitized payloads. Produce snapshot + cursor, replay missed events after reconnect, deduplicate by sequence/id, detect gaps and resync. Retain final history after app restart; recover active attempts only when runtime state is provable. Unknown runtime status becomes `NEEDS_ATTENTION`, not success or automatic duplicate run. Restore/view earlier Git checkpoints without destructive history rewrite. A restoration creates a new reviewed candidate and invalidates affected evidence. Event history replay reconstructs recorded UI state; model reruns are not deterministic replay.

### FR-10 — Delivery and local preview

For supported small web apps, start a bounded preview using an approved start command in an isolated target environment. No automatic external deployment, arbitrary host ports or internet exposure. Render preview on a separate local origin (or open explicitly); do not grant it access to management credentials or embed privileged same-origin scripts. Display startup, health, logs, stop button and limitations. Export an approved Git candidate/archive with source, run instructions, requirements coverage, test reports, known limitations and license notes. Explicit owner action needed to merge to their original branch or push. A preview failure is not a passing delivery when preview is a required criterion.

## 6. Architecture and stack

```mermaid
flowchart TD
    U[Owner] --> W[React UI and PixiJS town]
    W <-->|REST commands / WS events| A[Fastify API]
    A --> O[Orchestrator and policy engine]
    O --> D[(SQLite + event log)]
    O --> M[Captain planning adapter]
    O --> S[Scheduler and task leases]
    S --> R[Provider adapter]
    R --> C[Codex runtime / fake]
    C --> X[Isolated target workspaces]
    X --> G[Git integration service]
    O --> V[Independent verifier]
    V --> E[Evidence store]
    G --> V
    E --> D
    V --> O
    D --> A
```

### 6.1 Recommended implementation choices (confirm Phase 0)

- Node.js active LTS, pinned compatible version (do not assume installed). TypeScript strict mode, pnpm workspace or npm workspaces (choose one; prefer pnpm if supported). React + Vite, PixiJS, Zustand for UI state, Zod for shared schemas, Fastify + WebSockets, SQLite using a supported driver and migrations, Git CLI via safe argument arrays, official Codex SDK/app-server as appropriate, Vitest + Playwright. Monaco or a simpler read-only diff component after core works.
- Local-first Windows-friendly setup; verify native Windows restrictions and WSL2/container option. Development commands must have clear PowerShell-compatible equivalents. If native containment cannot be proven, use WSL2/Linux container or other supported sandbox for live execution. Do not silently use unrestricted host execution.
- One server process and one database initially. No message broker, Kubernetes, Redis, vector store, separate LLM agents framework or cloud hosting needed for MVP. SQLite WAL/transactions, migration checks and explicit backup/recovery path. Filesystem artifacts live under managed roots, never in web-public directory.
- Provider authentication and sandbox configuration: Phase 0 documents supported mode, version and observed behavior. Use a legitimate, authorized credential route. Local login, API billing and the owner's Codex plan/allowances are separate concerns; do not assume entitlement, free usage or automatic credential access. Store only references/status, not credentials in SQLite or UI. Model names and costs configurable; no hardcoded unverified SKU.

### 6.2 Proposed monorepo layout

```text
agentverse-studio/
  PRD.md
  README.md
  AGENTS.md                 # concise repo-specific implementation instructions
  package.json
  pnpm-workspace.yaml      # if pnpm selected
  apps/
    web/                   # React, routes, accessible panels, Pixi scene
    server/                # Fastify composition, API, websocket, lifecycle
  packages/
    contracts/             # Zod schemas, typed API/event payloads
    orchestrator/          # planner validation, policies, DAG, state machine
    runtime/               # adapter interface, fake, Codex transport
    workspace/             # isolated execution, Git, leases, path policy
    verification/          # trusted checks, review, evidence linking
    persistence/           # SQLite migrations/repos, event transaction
    town/                  # presentation assets, event-to-state mapping
  fixtures/                # benign offline repositories, plans, event traces
  tests/                   # cross-module integration, fault/security, E2E
  scripts/                 # reproducible setup, phase gates, smoke tests
  docs/
    adr/
    research/
    phases/
    security/
    licenses/
  .github/workflows/
  .env.example
  .gitignore
```

Runtime data uses an explicitly configured directory outside source control (`projects/`, `workspaces/`, `evidence/`, `db/` underneath). The Phase 0 ADR can simplify this layout; do not scaffold dozens of empty packages merely for appearances.

### 6.3 Module ownership

API accepts commands and reads projections, never directly mutates task status. Orchestrator owns transitions, task eligibility and approvals. Persistence owns atomic state/event changes and query projections. Runtime adapter emits observations but cannot approve tasks. Workspace service owns Git operations, process roots and candidate creation. Verification owns trusted runner/check configuration and evidence artifacts. Town consumes typed project events, never calls a coding provider directly. UI uses server projections plus ephemeral presentation state.

## 7. Domain schema and API contracts

Use actual Zod discriminated unions and database constraints. IDs opaque and server-generated; timestamps UTC ISO-8601; project sequence monotonic; revisions immutable. All project-scoped queries validate the project and owner/local session. Exact schema may evolve by ADR, not by untyped shortcuts.

### 7.1 Core entities

| Entity | Essential fields and invariants |
|---|---|
| Project | ID, title, approved root, original branch/head, integration head, active spec revision, status, limits, timestamps |
| RequirementRevision | requirement ID, revision, project ID, description, criterion IDs, source, status, parent revision |
| PlanRevision | project ID, revision, task/dependency graph, assumptions, contract refs, validation, approval reference |
| AgentProfile | role ID, name, role/prompt version, capabilities, permission profile, provider config ref |
| TaskRevision | task ID, version, project, assigned role, requirement+criteria refs, dependencies, contract refs, paths, checks, retry limit, status |
| Attempt | task revision, attempt no., agent session/provider ID, lease/fence token, base SHA, workspace ID, start/end, outcome, candidate SHA |
| ContractRevision | versioned schema/API/path convention, affected task IDs, immutable artifact |
| CheckDefinition | check ID/version, trusted command argv, expected artifacts, timeout, permission profile, required flag |
| CheckRun / Evidence | attempt/candidate SHA, requirement/check version, verifier, exit/status, duration, log/artifact IDs and hashes |
| Review | candidate SHA, reviewer identity, findings and severity, required disposition, evidence refs |
| Approval | actor, operation, scope/revision/hash, status, expiration, timestamps, idempotency key |
| Handoff / Message | project, task revision, actor/recipient, type, sanitized body, evidence refs |
| Event | project, seq, event ID, time, source, type, correlation, payload schema version |
| Usage / Budget | run ID, provider counters when available, cost/estimate source, limits, reservation, timestamp |
| Delivery | final integration SHA, approved requirement revision, coverage, evidence refs, owner approval, export metadata |

Enforce unique task revision and attempt number, one active lease per task, one active integration writer per project, unique event sequence within project and foreign keys for all references. Use transactional outbox/append when a state changes; command and event should commit together. External processes and Git operations need reconciliation because they cannot be atomically committed with SQLite.

### 7.2 Illustrative approved task shape

```json
{
  "id": "TASK-004",
  "revision": 2,
  "role": "backend",
  "title": "Implement category-filtered expenses API",
  "requirementRefs": [{"id": "REQ-03", "revision": 1}],
  "criteria": ["CR-03A", "CR-03B"],
  "dependencies": ["TASK-001"],
  "contractRefs": [{"id": "API-EXPENSES", "revision": 1}],
  "allowedPaths": ["apps/api/src/expenses/**"],
  "requiredCheckIds": ["expense-unit-v1", "expense-contract-v1"],
  "maxAttempts": 3,
  "status": "READY"
}
```

IDs above are examples; the planner must generate actual task/requirement mappings. Allowed paths and check IDs are validated against owner-approved policy. A raw agent-proposed shell string is never a trusted check definition.

### 7.3 Provider-neutral adapter (illustrative contract)

```ts
interface CodingRuntime {
  capabilities(): Promise<RuntimeCapabilities>;
  start(input: StartAttemptInput): Promise<RuntimeHandle>;
  events(handle: RuntimeHandle): AsyncIterable<RuntimeEvent>;
  continue?(handle: RuntimeHandle, instruction: ScopedInstruction): Promise<void>;
  cancel(handle: RuntimeHandle): Promise<CancelResult>;
  reconcile(handle: RuntimeHandle): Promise<ObservedRuntimeState>;
}
```

Normalized events: `attempt.started`, `tool.started`, `tool.finished`, `file.observed`, `message.public`, `approval.requested`, `usage.reported`, `attempt.completed`, `attempt.error`, `attempt.cancelled`, `runtime.unknown`. Internal events include `plan.approved`, `task.assigned`, `task.transitioned`, `contract.revised`, `handoff.recorded`, `check.started`, `check.finished`, `review.recorded`, `candidate.integrated`, `evidence.stale`, `project.paused`, `delivery.approved`. Do not map a provider's completion event directly to `task.verified`.

Official SDK/app-server transports are implementation options, not simultaneous mandatory dependencies. Phase 0 must choose based on observed capabilities. SDK for bounded tasks; app-server when interactive approvals/interrupt/steer truly require it. Avoid a private protocol if documented interfaces suffice. Pin version and write parser compatibility tests; unknown event types handled safely with redacted diagnostics.

### 7.4 REST and event API (proposed v1)

| Method / route | Purpose |
|---|---|
| `POST /api/v1/projects` | Register approved target workspace and brief |
| `GET /api/v1/projects/:id` | Snapshot, status, cursor |
| `POST /api/v1/projects/:id/plans` | Request manager plan or revision |
| `GET /api/v1/projects/:id/plans/:revision` | Read proposed/approved graph |
| `POST /api/v1/projects/:id/approvals/:approvalId/decision` | Approve/deny exact revision/action |
| `GET /api/v1/projects/:id/tasks` | Task list, dependency and proof state |
| `GET /api/v1/projects/:id/tasks/:taskId` | Attempts, diff, reviews, evidence, blockers |
| `POST /api/v1/projects/:id/tasks/:taskId/instructions` | Scoped owner message or revision proposal |
| `POST /api/v1/projects/:id/tasks/:taskId/retry` | Request permitted retry; preserve previous attempt |
| `POST /api/v1/projects/:id/control` | Pause/resume/cancel with expected revision |
| `GET /api/v1/projects/:id/evidence/:id` | Authorized evidence metadata/content |
| `GET /api/v1/projects/:id/events?after=<seq>` | Cursor-based event catch-up, bounded pages |
| `POST /api/v1/projects/:id/preview` | Start/stop approved local preview |
| `POST /api/v1/projects/:id/delivery` | Request final review or authorized export |
| `WS /api/v1/events` | Subscribe with project ID/cursor; validate session and origin |

Mutations use schema validation, explicit actor, idempotency key and expected revision as relevant. Reject stale/conflicting operations with stable error codes; no unauthenticated privileged endpoints. Never send a raw unrestricted filesystem path from client to runner. Errors are sanitized. Snapshot and stream are consistent at a sequence boundary; if requested cursor is too old, return `RESYNC_REQUIRED`. Backpressure and bounded event sizes mandatory.

## 8. Security, isolation and operational limits

### 8.1 Threat model

The project includes executable AI-generated code. Treat model outputs, repository contents, README instructions, tool output, webpages, test fixtures and inter-agent messages as untrusted data. The owner is trusted to authorize scope but cannot override hard platform safety constraints through agent chat. Assume a generated task can attempt path escape, credential theft, malicious package installs, prompt injection, protected-test tampering, command injection, uncontrolled network calls or process exhaustion. Security claims are valid only for tested deployment modes, not all possible host setups.

### 8.2 Required controls

- Separate platform repo/database, target workspaces, verification rules and provider credentials. Git worktrees share Git metadata and are **not** a sandbox. Use a tested runtime sandbox and stronger OS/container containment where appropriate, with least-privilege user, scoped writable mounts, read restrictions, process/network limits, no Docker socket, no host root/home mounts or unrestricted parent directories. A local live mode is unsupported unless Phase 0 verifies boundaries. Do not mount real secrets into generated-app test/preview containers. Provider transport may need network/credentials; separate the trusted transport from untrusted target commands where supported, document the actual boundary and refuse a configuration that cannot enforce it.
- Allow canonical project roots only; validate symlinks, traversal, reparse/junction points on Windows, archive entries, Git options, submodules, hooks and repo configuration. Use spawn/execFile argument arrays without shell interpolation, sanitize environment and disable untrusted hooks where supported. Deny arbitrary user/model command composition in platform APIs. Verify changes independently after each attempt.
- Network disabled for target code/verification by default. If dependencies are required, approve scoped installation via a controlled preparation step, pin versions/lockfile and record the policy. Never allow arbitrary outbound networking because an agent requests it. Unknown or unapproved tool capability fails closed.
- Bind local management server to loopback; validate Origin, Host and CSRF/session token for mutations/WebSockets, use secure local bootstrap mechanism, do not leak token to previews or logs. Do not assume localhost alone is secure. Restrict preview to separate origin and isolated credentials; content security policy, safe rendering and download path checks.
- Sanitize/escape agent content and terminal output. Treat logs/diffs as text (no executable HTML/JS), strip sensitive values and control sequences, enforce limits and never store raw provider secrets. No telemetry without explicit opt-in. Provide local project data deletion/export with explicit confirmation; preserve relevant audit metadata according to documented policy.
- Hard limits: defaults proposed at two concurrent workers, max three attempts per task (including initial), 20 tasks and 40 attempts per project run, 10-minute per-attempt wall clock, 60-minute project active runtime, max output/artifact sizes and preview idle timeout. Phase 0 may tune after measurement; changing limits is explicit. Reserve budgets before dispatch; cancel and escalate on exhaustion. Where provider token/cost data unavailable, label unknown and enforce time/turn/attempt ceilings; do not claim a strict dollar cap without observable accounting and enforcement. Live runs require explicit authorization and configured limits. No repeated retry on auth errors, policy denials or permanent configuration failures.
- Runtime failure handling: bounded exponential backoff for transient transport issues, no duplicate attempts on unknown state, cancellation fencing, crash reconciliation, lease expiration only after process state verified, orphan cleanup limited to managed roots. Retain audit events and last known good head.

### 8.3 Mandatory negative tests

Benign fixtures must demonstrate that out-of-root reads/writes, symlink/junction escape, unauthorized path changes, protected test tampering, shell metacharacters in paths, attempted network access in restricted mode, stale approvals, forged check events, duplicate dispatch, stale attempt completion, prompt injection seeking forbidden actions, and unauthorized API/WS origin cannot create a privileged effect. Test actual containment with harmless canary files/processes; policy unit tests alone are insufficient. No real secrets or destructive payloads in fixtures. Verify cancellation/restart leaves no unexpected process or merge. Document residual platform limitations honestly.

## 9. UX and visual requirements

### 9.1 Default layout

Desktop-oriented interface: central town canvas with camera; left sidebar project/mission board; top status (active project, runtime mode, connection, budget, pause); right drawer for selected character/task; bottom timeline or log panel; distinct approval inbox. User can collapse panels. Maintain one clearly visible badge for `MOCK` / `LIVE` or disconnected status. Prefer polished pixel-art styling, original characters with consistent palettes and readable states, subtle animations, nonintrusive audio (off by default). No game mechanic required to use essential controls. The town and a plain table must expose the same actionable truth.

### 9.2 Screens and empty/error states

1. Project onboarding: root selector/approved path, environment checks, brief, live/mock selection and cost warning.
2. Captain: chat, clarifications, spec, task graph, risk/assumption list, approve/deny/revise.
3. Town: movement, agent click/keyboard interaction, observable status, live vs disconnected indicators.
4. Mission board: columns and graph, dependency arrows, blocked reasons, filters and evidence counts.
5. Agent inspector: role, active task, allowed scope, public messages, actual observed logs, candidate diff, checks and handoffs; no hidden reasoning.
6. Proof inspector: criterion -> task -> commit -> check evidence -> review/approval; stale reason; original artifact hashes and sanitized output.
7. Review inbox: pending permission/plan/requirement/delivery decisions, exact scope, reject/approve controls.
8. Preview and delivery: status, final SHA, limitations, test summary, export and stop preview.

Every screen has loading, empty, disconnected, failed, blocked and stale state where applicable. Ensure accessible labels, focus management, contrast, reduced motion and keyboard alternatives. At 1280×720 the main controls remain accessible; use responsive panels rather than tiny text. Town must not freeze when terminal events are noisy; throttle visual rendering without dropping durable backend events.

## 10. Verification methodology and reproducibility

### 10.1 Test layers

| Layer | Required coverage |
|---|---|
| Unit | Task state machine, graph validation (cycles/missing refs), leases, path policy, event schemas, evidence invalidation, budget accounting |
| Property/invariant | Random acyclic graphs, duplicate commands, allowed state transitions, no verification without checks/current SHA, monotonic event sequence |
| Integration | Real temporary Git repos/worktrees, SQLite migrations/transactions, deterministic fake runtime, process supervision, merge conflicts and crash reconciliation |
| Contract | Provider adapter normalized events, API schemas, event compatibility, versioned shared API contracts, fake/live parity in documented capabilities |
| Security/fault | Section 8.3, budget exhaustion, provider timeout/errors, restart in critical window, stale completion, independent evidence forgery/tampering |
| E2E | Playwright: create project, plan, approve, parallel tasks, proof inspector, rejection/repair, steering, reconnect, final delivery and accessible keyboard path |
| Live opt-in | Actual Codex session(s), sandbox canaries, unfamiliar tasks, integration and independent test outcomes; report actual costs/unknowns |

Default CI must run without any API credentials. Deterministic fake runtime produces actual fixture patches and runs trusted local checks, with predictable event streams. It is not an AI. Keep `MOCK` clearly visible and separate results from live runs. A fake runtime proves orchestration mechanics, not model capability. Live gates are run explicitly by the owner with budget; they cannot be silently skipped and counted as passed. Use fresh disposable repositories with safe fixtures. Check original branch/file preservation in all integration tests.

### 10.2 Proposed root commands

Phase 0 chooses and implements equivalents for the following, documents exact syntax and prerequisites in README, and pins the lockfile. Commands here are a specification, not existing commands. Example if pnpm selected:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm test:security
pnpm test:e2e
pnpm build
pnpm verify:phase -- 0
pnpm dev
# Explicit owner opt-in only (no live call in default CI):
pnpm smoke:live
```

CI uses frozen install, lint, typecheck, offline tests, build, appropriate OS matrix, sanitized artifacts and failure exit codes. Every `verify:phase` runs actual required checks (not a script that prints PASS). Phase verification documents command output, environment, test counts and exact candidate SHA. Unit coverage target >=80% lines for core orchestration/verification packages after Phase 4; meaningful invariant and negative coverage takes priority over aggregate percentage. No `skip`/`todo` for mandatory gates; document optional skips separately.

## 11. Phase-wise implementation roadmap and mandatory gates

### Phase 0 — Research, repository setup and feasibility (no product feature build)

**Deliverables:** README, AGENTS.md, ADRs for stack/runtime/isolation, compatible versions and lockfile, minimal workspace/CI skeleton, competitor capability matrix with source links and licenses, a disposable Codex adapter spike, threat model, and a short technical risk report. Investigate Pixel Office, Paperclip and Claude Office first; read official SDK/app-server docs and check currently installed runtime. Do not clone or borrow implementation indiscriminately. Use a temporary target repo with a benign test and one deliberately broken function; agent receives a bounded fix task, not platform access.

**Gate 0A (offline):** clean install; lint/typecheck/test/build skeleton from a fresh checkout; no secrets; mock adapter emits typed start/tool/end events; benign fixture and target root distinct; document chosen integration path and unsupported modes.

**Gate 0B (live, owner opt-in):** actual coding runtime authenticates using supported method; programmatically creates a session, modifies only disposable target, emits observable events, captures real diff, independently runs target test and records actual exit status. Verify two isolated sessions and workspaces, cancellation or documented capability limitation, actual child-process cleanup, and read/write/network sandbox canaries. Test unsupported/invalid credentials and fail safely. Record billing/usage availability, versions, and Windows/WSL/container behavior. If live credential or containment is unavailable, mark gate BLOCKED; owner can authorize offline-only progress explicitly, but live feasibility remains unresolved and no live mode may be advertised.

**Stop:** present decision memo: SDK vs app-server vs staged adapter, auth route, containment feasibility, cost controls, competitor gaps, recommended Phase 1 scope. No next phase until approval.

### Phase 1 — Headless single-agent execution and workspace foundation

**Deliverables:** SQLite persistence/migrations, project enrollment, safe root/workspace manager, provider interface and fake/live transport, attempt records, normalized events, bounded execution, logs, cancellation/recovery, diff/candidate capture. Minimal CLI or HTTP test harness; no animated town yet.

**Gate:** create fresh temp repo, agent applies a real patch (fake in offline tests; separately live), test passes independently, actual commit/diff recorded and original repo untouched. Unauthorized path change rejected; symlink/traversal canaries fail safely; dirty repo rejected; process timeout and cancellation tested; corrupted/duplicate events rejected or reconciled; restart preserves durable state. Mock/live visibly separate. Regression + security tests must pass.

### Phase 2 — Captain planning and deterministic orchestration

**Deliverables:** structured manager plan, role profiles, requirement/criterion revisions, task graph validation, human approval, task state machine, scheduler, atomic leases, budget reservation, failure/blocker handling, headless mission view.

**Gate:** unfamiliar brief yields an actual structured plan with distinct frontend/backend/integration work and valid criteria; malformed model plan, unknown role, missing dependency and cycles rejected. Before approval zero task execution. Two independent tasks run concurrently under cap; dependent task stays blocked until required prerequisite state (use an explicitly labeled deterministic integration-state fixture until the real Git integration service is implemented in Phase 3). Duplicate start requests never double-dispatch; exhausted budget blocks new starts; crash recovery avoids duplicate live work. No status transition caused solely by model narration. Live planner gate requires an actual manager model, not canned plans.

### Phase 3 — Collaboration, versioned contracts and Git integration

**Deliverables:** scoped handoffs, contract registry, isolated per-attempt branches, allowed-path enforcement, protected files, immutable candidate commits, integration service, conflict handling and stale-base logic. Distinct frontend/backend tasks work in parallel against same approved contract; integration waits for required candidates.

**Gate:** real Git fixture with two independent changes combines correctly; intentional same-line conflict is detected and quarantined, no silent overwrite; stale candidate rejected/rebased via controlled repair; unauthorized contract change rejected; app/target original branch intact. Test crash between Git operation and database commit; reconciliation detects actual HEAD and leaves no duplicate integration. Mandatory integration tests run against merged tree. At this phase, basic trusted checks must prevent unsafe merge even before full proof UI exists.

### Phase 4 — Verification engine and Requirement-to-Proof Graph

**Deliverables:** check registry and runner, SHA/version-bound evidence, protected acceptance criteria, Guardian review, proof graph, repair attempts, final delivery guard, manual-review flow. Add evidence inspector data model and machine-readable coverage report.

**Gate:** deliberately broken code and false agent claim fail; fake test output alone cannot mark task verified; changed protected test or command rejected; test evidence from another SHA/revision rejected; failed check creates bounded repair; a correct fix produces new candidate and independently passing checks; Guardian cannot approve its own code or mutate candidate; required evidence gap blocks delivery. Test integration regression even when individual branches passed. Show traceability from each criterion to candidate SHA/check result/review, plus stale evidence handling. Mandatory unit, property, integration, security checks green.

### Phase 5 — Interactive animated engineering town

**Deliverables:** React application, shared typed API, WebSocket snapshots/cursor, original PixiJS map/sprites, accessible navigation, command center, mission board, agent inspector, timeline, approval inbox, proof views. Use real event mappings from FR-08 (Section 5); test with fake first, then live when allowed.

**Gate:** browser E2E runs full offline lifecycle through UI; observed event triggers correct character action; no event -> no productive animation; paused/blocked/disconnected displayed correctly; refresh and reconnect rebuild exact state, duplicate/out-of-order events do not regress UI; test keyboard navigation/reduced motion; inspect actual fixture diff/evidence, not placeholder cards. At least one screenshot/recording of real offline run (explicit `MOCK`) and one live observation if available. UI polish cannot hide red gates.

### Phase 6 — Steering, impact analysis, preview and delivery

**Deliverables:** owner-to-agent messaging, task and spec revision workflow, dependency impact preview, approval fences, cancellation/reassignment/retry controls, local preview isolation, export/report, checkpoint restoration.

**Gate:** mid-project requirement changes invalidates only provably affected criteria/tasks or conservatively project proof; affected in-flight stale output cannot integrate; unapproved revision cannot execute; unrelated work preserved; scoped instruction reaches real runtime or honest queued state; rejected approval prevents action. Preview runs target on isolated origin, stop cleans up, no token leakage, export includes exact approved SHA and evidence report; restoration creates new candidate and rechecks. Test canceled preview, startup failure and final review rejection. E2E verifies full user journey.

### Phase 7 — Hardening, live end-to-end evaluation and MVP release

**Deliverables:** security/fault tests across supported environments, backup/restore, observability, bounded logs, recovery guide, license manifest, reproducible installation, independent acceptance fixtures, demo instructions and evidence. Fix regressions before feature expansion.

**Gate:** run full offline CI from fresh checkout; verify all security cases; no unresolved critical/high security issues in supported mode; no secrets in repo/evidence; validate behavior under concurrency/reconnect/crash. With owner-approved budget, run **at least two distinct unfamiliar small projects or substantial features**, using actual agent model(s), with an independent acceptance oracle designed before execution. At least one full-stack project must have separate frontend/backend/integration attempts, actual code, independently passing final candidate tests, traceability, user review and export. Record failed attempts, unknown usage, actual time and known limitations. If required live tests fail or are unavailable, release status is offline prototype or blocked, not verified live MVP. Owner approves final release.

### Phase 8 — Post-MVP, explicitly deferred

Multiple providers (Claude Code/Gemini CLI or other supported runtime adapters), custom agent builder/skins, skill profiles, project portfolio/multiple towns, advanced task delegation, remote collaboration, GitHub PR workflow with scoped permissions, richer animation/3D/VR, task benchmarking and safe project templates. Each feature has its own design, threat model, acceptance tests and approval. Do not start Phase 8 to avoid unfinished Phase 0–7 gates.

## 12. Demo scenario and acceptance oracle

### 12.1 Example: Student Expense Tracker (development demo, not sole benchmark)

Owner brief: Build a small local app that creates, lists and filters expenses by category, shows totals, persists records and has a usable mobile-friendly dashboard. No real authentication, payments, cloud deployments or external services required for first demo. Architecture and stack are generated/proposed and approved, not prescribed by animated roles.

Captain produces requirement IDs and an API contract; frontend works on dashboard and empty/error states; backend implements storage and validated endpoints; Connector integrates them; Guardian reviews and runs contract/functional tests. Intentionally inject a harmless regression in a fixture branch (e.g., incorrect total calculation); system must show real failure and create a bounded repair attempt, not use a scripted success animation. Owner changes filter requirement mid-run; affected evidence becomes stale, reapproval and repair/reverification follow. Final UI presents actual preview, known limitations, exact commit and export.

### 12.2 Independent test examples

- Creating a valid expense updates displayed totals; invalid amount is rejected; persistence survives restart.
- Category filter returns only matching records, and frontend renders the correct empty/error state.
- Frontend and backend conform to the approved API schema. Mobile viewport works and primary actions are keyboard-accessible.
- A negative test intentionally fails on broken totals; platform does not accept task as verified.
- User changes criterion after candidate verification; original proof is marked stale and final delivery blocked until new current proof exists.

Keep these demonstration tests in fixtures or protected external verification harness. For final live evaluation use a different brief selected by the owner, plus tests established independently before running agents. Do not memorize demo task graph or implement a one-off canned workflow.

## 13. Release acceptance checklist (all mandatory unless otherwise marked)

- [ ] Fresh installation from README and lockfile works in supported local environment.
- [ ] Live runtime successfully exercised with documented authentication, version, containment, cancellation capability and cost/usage handling.
- [ ] Five distinct specialist role identities, actual task-scoped sessions; Captain proposes dynamic structured plans.
- [ ] Human plan approval, revision approval and final delivery approval enforced server-side.
- [ ] At least two independent tasks execute in isolated workspaces with actual changes, concurrency bounded.
- [ ] Dependency scheduling, shared contracts, Git conflict handling, original branch preservation and repair loop demonstrated.
- [ ] Model cannot self-verify, spoof evidence or bypass failed mandatory checks; all current required criteria trace to proof or documented owner manual verification.
- [ ] Final combined candidate independently tested; exact SHA and evidence linked; rejected/failed/stale work cannot silently deliver.
- [ ] Animated town represents real persisted activity; character inspector and accessible controls work.
- [ ] User can send scoped instructions, propose requirement revision, inspect impact, pause/resume/stop with truthful state.
- [ ] Event reconnect, duplicate commands and restart reconciliation tested.
- [ ] Secure preview/export and project history accessible; no external deployment without permission.
- [ ] Mandatory negative/security tests pass; documented residual limitations; no critical/high unresolved findings in supported mode.
- [ ] Offline and live modes clearly labeled; no fabricated evidence or hidden skips.
- [ ] Live unfamiliar project evaluation and independent final checks recorded; final owner approval.

## 14. Nonfunctional targets and operational quality

- MVP reference: one owner, one active project, 5 role agents, two parallel workers, 20 tasks per run. Local developer machine with measured specs (record Phase 0, not an invented baseline).
- Responsiveness targets on reference environment (excluding provider/model delay): cached snapshot/task query p95 <= 300 ms on 20-task fixture; event-to-UI update p95 <= 500 ms; town targets smooth 30+ FPS on reference machine; reconnect under 5 seconds for bounded history of 1,000 events on local network. Report actual methodology and measured results; adjust targets by owner-approved ADR if necessary.
- No unbounded memory growth with long event streams: paginate logs, cap individual event sizes and output, retain durable evidence per documented policy. Backup SQLite safely and test restore; crash/restart must not incorrectly mark active work successful.
- Accessible labels, status text not color alone, keyboard interaction and reduced motion. UI visuals are not a substitute for functionality.
- Maintainability: typed interfaces, small modules, schema migrations, unit tests for critical transitions, pinned toolchain, minimal dependencies, ADRs, README and role prompt versions. Document unsupported capabilities and environment constraints.

## 15. Evaluation and research potential

The proposed differentiator is a testable product hypothesis: visual, traceable supervision helps an owner understand and correct autonomous development without accepting unverified work. Do not claim that multi-agent teams are always superior to single agents. Compare using same initial repo, requirements, independent tests, model/runtime and comparable budget. Log randomness and actual configurations; repeated model runs may differ. Small pilot results are exploratory, not general benchmarks.

| Metric | Definition |
|---|---|
| Verified requirement coverage | Current passing/owner-verified required criteria / all current required criteria; stale excluded from numerator |
| False completion acceptance | Known failed or unsupported completion claims accepted as verified / injected false claims; target 0 in fixtures |
| Final project correctness | Independent acceptance tests passing on final exact SHA / required independent tests |
| Repair effectiveness | Initially failed tasks successfully repaired / initially failed tasks (report denominator and retry counts) |
| Time to verified delivery | Elapsed time from plan approval to verified final candidate (report failed/timeout runs separately) |
| Human intervention | Number and type of approvals, clarifications, steering actions and escalations |
| Cost/usage | Actual provider-reported input/output/cost where available; unknown explicitly reported; attempts and wall time always tracked |
| Traceability/UX | Time and accuracy to identify blocker, responsible agent and proof in task-board vs town+proof interface (small user study later) |

Initial baseline: one coding agent given same brief and tests under comparable limits, versus orchestrated team. Report wins and losses, not only best run. Phase 7 records at least two unfamiliar live cases; a broader benchmark and controlled human study are post-MVP. Potential paper: **Evidence-Backed Human Oversight of Multi-Agent Software Engineering in an Interactive Virtual Workspace**. No novelty or performance claim beyond measured data.

## 16. Implementation risks and decisions to verify first

| Risk / open question | Mitigation / decision owner |
|---|---|
| SDK vs app-server capabilities, auth and supported OS | Phase 0 technical spike, pin version; choose minimal documented interface; owner approves live access. |
| Host isolation with Git worktrees and provider credentials | Prove real OS/runtime boundaries; use separate isolated checkouts/container when needed; no unsafe fallback. |
| Agents produce inconsistent plans or low-quality code | Structured schema, explicit contracts, independent checks, bounded repair, human review. |
| UI delays core functionality | Headless gates before town; add visual layer only after verified pipeline. |
| Cost/latency and concurrency | Budget reservation, hard attempt/time caps, scoped contexts, explicit usage uncertainty. |
| Novelty overlaps competitors | Compare actual functionality in Phase 0; emphasize proof graph and measurable supervision; no unsupported exclusivity claim. |
| Naming and IP | Working name only; check existing uses before public release; original assets or licensed components. |
| Existing AgentVerse code reuse | Not audited; keep old repo unchanged; reuse only separately reviewed, suitable and licensed components. |
| Scope of final application generation | Small web apps only; unsupported stack or dangerous deployment blocked; explicit owner approval for expansion. |

## 17. First Codex handoff prompt (copy after adding this as PRD.md)

```text
Read PRD.md completely. This is a new repository for AgentVerse Studio, the interactive virtual AI software engineering company. The earlier AgentVerse civilization-simulator PRD is obsolete for this repository.

Start with Phase 0 only. Inspect the repository and my actual local environment, then propose a specific Phase 0 plan covering the official Codex runtime adapter, SDK vs app-server feasibility, authentication and billing, real workspace isolation, competitor comparison, dependency/toolchain choices, CI, and verification. State what you need me to authorize for a live spike. Do not implement product features or run paid/live agents before my approval.

After approval, implement only Phase 0. Keep the target fixture completely separate from the platform repository. Use documented runtime APIs, real terminal checks, independently verified Git changes, and explicit mock/live labeling. Never fabricate tests or claim an unverified sandbox. Follow the PRD's mandatory phase-closeout format; report actual commands, exit codes, evidence, blockers, decisions and next-step plan. Stop after each phase and wait for my approval. Do not push, deploy or modify unrelated repositories. Correctness, security, traceability and a clean architecture take priority over speed.
```

---

## Final short description

**AgentVerse Studio is an interactive AI engineering town. Give the boss a software project, watch specialized agents plan, code, integrate and test it, interact with them as they work, and review a real application backed by verifiable code and test evidence.**
