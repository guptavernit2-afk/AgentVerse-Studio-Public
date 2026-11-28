# Contributing to AgentVerse Studio

Review the [user guide and architecture](README.md), [current scope](docs/adr/0004-local-engineering.md) and [engineering rules](AGENTS.md) before changing the workbench. Each phase ends at an owner review checkpoint.

## Prepare a change

1. Start a focused branch from the revision you are changing. Keep the exact base commit in the PR or review notes.
2. Reproduce a bug with a protected check or record a small acceptance example before editing. For anything that runs generated code, use a disposable target outside the platform checkout.
3. Keep the work focused. Record substantial architecture decisions under [`docs/adr/`](docs/adr/). Update the [user guide](README.md) when commands, controls or supported behavior change.
4. When changing UI behavior, exercise the normal browser controls and attach a sanitized screenshot or recording when it helps the reviewer understand the change.

## Verify and record evidence

From a checkout with the pinned dependencies installed, run `pnpm lint`, `pnpm typecheck`, `pnpm build` and the focused tests for your change. Run the cumulative offline gate in a clean clone with the prepared cache. GitHub Actions runs this gate on Windows and Linux. [Gate setup](docs/verification.md) · [CI workflow](.github/workflows/offline.yml)

```text
node scripts/verify.mjs 8d-offline
```

Record the exact tested Git SHA, executed commands, and observed results. Label deterministic fixtures **MOCK**, real local inference **LOCAL_QWEN**, absent checks **NOT RUN** and unavailable prerequisites **BLOCKED**. Include mandatory failures with their impact. [Example release closeout](docs/phases/final-closeout.md)

Keep credentials, private prompts, database state, disposable checkout contents and raw logs out of commits and issue bodies. Keep only the sanitized excerpts and artifacts someone else needs to review or reproduce the result. Get owner authorization before pushing, publishing, deploying or beginning another phase.

## Review on GitHub

Use the repository's bug report or proposal template to capture a reproducible problem and the desired behavior. Use the pull request template to connect the change to the tested revision and evidence. Document any remaining gaps in the PR description so the reviewer can decide what to approve.
