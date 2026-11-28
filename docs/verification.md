# Run the verification gates

Use `8d-offline` for the cumulative offline checks used by GitHub Actions. Use `0A` to run the foundation harness by itself. Both prepare the pinned dependencies from a cache and require a clean Git checkout. [CI workflow](../.github/workflows/offline.yml) · [Release replay and exact revisions](phases/final-closeout.md#reproduce-the-release-checks)

## Prepare the offline checks

Use Git, Node **26.13.1**, pnpm **11.25.0**, and Gitleaks **8.30.0**. Both native Windows x64 and Linux x64 have a lane. For Windows use a normal user account with permission to create a junction inside its own temp directory. The tests require a temp directory outside the platform checkout. Only trusted, fixed fixture bytes are executable in this harness.

From a development checkout, provision the public tools and cache once. The following PowerShell also works under PowerShell on Linux. Set your shell's Node executable to the pinned version first.

```powershell
$prep = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ("studio-prep-" + [guid]::NewGuid()))
npm install --prefix "$prep/manager" --ignore-scripts --no-audit --no-fund pnpm@11.25.0
$env:STUDIO_PNPM_CLI = "$prep/manager/node_modules/pnpm/bin/pnpm.mjs"
$env:STUDIO_PNPM_STORE = "$prep/store"
node scripts/prepare-scanner.mjs "$prep/scanner"
$env:STUDIO_GITLEAKS = if ($IsWindows) { "$prep/scanner/gitleaks.exe" } else { "$prep/scanner/gitleaks" }
Copy-Item -LiteralPath package.json,pnpm-lock.yaml,pnpm-workspace.yaml -Destination $prep
Push-Location $prep
node $env:STUDIO_PNPM_CLI install --frozen-lockfile --ignore-scripts --store-dir $env:STUDIO_PNPM_STORE
Pop-Location
$check = Join-Path $prep "fresh"
git clone --local --no-hardlinks . $check
Push-Location $check
node scripts/verify.mjs 8d-offline
Pop-Location
```

The gate starts with a clean committed checkout and no `node_modules`. It installs offline from the prepared store, runs lint, strict typecheck, unit/integration/security tests, builds the TypeScript, exercises the compiled adapter and scans the tracked tree and evidence. The cumulative result is in `.phase-output/gate-8d.json` and the foundation result is in `.phase-output/gate-0a.json` in the **fresh checkout**. The local fresh checkout uses the current branch tip. To reproduce an archived report, detach at its recorded implementation revision before starting the gate. Keep raw logs and working evidence outside commits.

pnpm 11 uses both its content-addressed package store and its registry metadata cache for offline policy checks. Prepare and run under the same cache configuration. The Linux foundation image transfers both into a network-disabled run. To replay that lane, build `scripts/ci/Dockerfile` with the repository root as context, create a local `git bundle create candidate.bundle main`, and run the image as `node` with `--network none --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp:rw,exec,mode=1777,size=768m`. Mount the bundle read-only at `/input.bundle` and an empty writable evidence directory at `/output`. The image command runs Gate 0A and its fault control. The Docker build context is allowlisted in `.dockerignore`.

Individual commands after dependency installation are `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm test:security` and `pnpm build`. The cumulative offline gate exercises deterministic workers as **MOCK** and covers workbench protections without starting the local model. For live browser and exported-app replays, see the [release closeout](phases/final-closeout.md).

Run `node scripts/check-gate-failure.mjs` with the same prepared environment to exercise the entire gate on an intentionally altered, disposable source commit. Its report records the failed child process and confirms subsequent build work did not run.

A separate optional offline command inspects the pinned Codex CLI protocol without opening an agent session. Supply an absolute path to the official 0.172.0 binary and optionally a JSON destination with an existing parent.

```text
node scripts/probe-schema.mjs <codex-binary> <output.json>
```

Read the [phase plan and evidence map](phases/0a-plan.md), [threat model](security/phase-0.md) and [runtime decision](adr/0002-runtime.md) before proposing live work.
