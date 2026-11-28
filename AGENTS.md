# Engineering rules

Use the PRD with its subsequent owner decisions. The current product direction is a single-developer, local engineering workbench with a $0 paid-API budget (ADR 0004). The owner authorized the public local coding model and its CPU runner. Keep local-inference evidence separate from MOCK and from the unrun Codex Gate 0B. Stop after each phase for owner approval.

Use a separate disposable target, verifier-owned checks, exact Git revisions and evidence from executed checks. Label deterministic fixture activity MOCK, unexecuted checks NOT RUN and unavailable prerequisites BLOCKED. Report failed mandatory checks. A completion message cannot grant verified status.

Keep runtime sessions, credentials, target copies and raw logs outside source control. Commit sanitized evidence only. Do not push, deploy, publish or start subsequent phases without authorization. Keep tests cumulative and publish the PRD closeout fields at each checkpoint.
