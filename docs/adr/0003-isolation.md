# 0003 · Separate offline fixtures and qualify live execution independently

Accepted for the known MOCK fixture. The original and worker are external sibling repos. The clone copies Git objects without hardlinks and drops its remote. A separate verifier directory receives the exact single permitted blob from a specified Git commit and a digest-checked acceptance suite. A fresh Node process executes them. Unknown file modes, trees and program bytes are rejected before execution. Protected checks, platform files and Git metadata remain separate from the target. Native Windows canonical path and hardlink checks are covered by harmless local fixtures. General hostile repository execution is outside the supported mode.

For a future empty target repo, record the original branch as unborn. Create a base commit only inside the managed copy. A target with existing history retains its recorded baseline. Phase 1 must exercise both enrollment paths.

Intended Gate 0B boundary; actual behaviour still requires observation:

```text
Owner -> local control plane -> trusted Codex transport -> approved provider endpoint
                 |                     |
                 |                     +-> restricted command process -> attempt checkout
                 |                         no credentials, platform reads or target egress
                 +-> independent verifier -> read-only immutable candidate + approved suite
                 +-> sanitized evidence outside target -> owner
```

A container holding the provider credential and target commands under the same effective permissions does not satisfy this design. Verify from the runtime's actual tool process using harmless control files, cross-session reads/writes and an observed network control, then test interruption and orphan cleanup. Native Windows, WSL and Linux containers each require their own qualification. A passing offline CI container establishes test portability only. If the split cannot be enforced, mark that live mode unsupported. [Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox)
