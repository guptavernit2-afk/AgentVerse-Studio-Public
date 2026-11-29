# AgentVerse Studio

**[Open the live builder](https://agentverse-studio-demo.vercel.app/)** · [Try the geography flashcard it built](https://agentverse-studio-demo.vercel.app/flashcard.html) · [Run the local workbench](#start-the-workbench)

Give AgentVerse a public GitHub repository and describe a change. You approve the plan. The agents edit a disposable copy, test it in a browser and give you a working preview and a patch when the checks pass.

![Live AgentVerse repository builder with a GitHub URL, an example change request and the Generate plan button](docs/phases/evidence/hosted-builder/live-builder.png)

## Project repositories

Use **[AgentVerse-Studio-Public](https://github.com/guptavernit2-afk/AgentVerse-Studio-Public)** for the current source, releases and issues. It is the maintained public home of AgentVerse Studio.

The original private development repository (`Agentverse-studio`) is archived. The separate [Agentverse-lab simulator](https://github.com/guptavernit2-afk/Agentverse-lab) is also archived and its code is available to browse.

## Try your first build

1. Open the live builder and select **Use example repo**. It fills in a real GitHub repo and asks for a paragraph to say “Welcome aboard, crew!”. You can also paste your own repo and describe one visible change.
2. Select **Generate plan**. Check the commit, target file and expected result. **Edit request** takes you back to your brief if a check would pass for the wrong behavior.
3. Select **Approve plan & build**. AgentVerse checks the original page, makes an edit and tests it in Chromium. If a check fails, the agent gets one repair attempt.
4. Open **Build review**. Try the passing preview, then open **File diff** and select **Download patch**. If a check still fails, the review shows what the browser observed.

To use the patch, open a clean checkout at the commit shown in the plan. Save the downloaded patch there, check it, then apply it and review the changed files.

```sh
git apply --check agentverse.patch
git apply agentverse.patch
git status --short
```

## What fits the hosted builder?

| | Hosted edition |
| --- | --- |
| Starting repo | A public GitHub repo with a small standalone HTML page and local CSS or classic JavaScript. A new repo with a committed README, license or Git ignore file also works. Set **HTML entry page** for a nested page. |
| Change size | One target file per build. Give one concrete interaction and the text or field value you expect. Framework builds, private repos and backend services are outside this release. |
| Cost and sign-in | The default Qwen worker uses Vercel Hobby capacity. You can build without an account or API key while quota is available. Optional OpenAI usage is billed to the key you enter under **Entry page and model settings**. |
| What you keep | A patch against the pinned Git commit. Download it before closing the tab. Approval and preview tickets last 30 minutes. You decide whether to apply, commit or push the result. |

For example, the agents turned a README-and-license starter into a geography flashcard by adding 35 lines to `index.html`. Click **Flip card** to see **Tokyo**, then click again to return to the question. [Working example](https://agentverse-studio-demo.vercel.app/flashcard.html) · [Exact patch](browser-demo/assets/flashcard.patch)

## How a hosted build works

```mermaid
flowchart LR
    repo["Public GitHub commit + request"] --> plan["Planning agent proposes a file and browser checks"]
    plan --> review{"Approve plan?"}
    review -->|Edit request| plan
    review -->|Approve| edit["Check original and edit a disposable copy"]
    edit --> test{"Chromium checks pass?"}
    test -->|Yes| preview["Try preview and download patch"]
    test -->|First failure| repair["Repair using observed failures"]
    repair --> test
    test -->|Attempts exhausted| report["Review checks and retained diff"]
```

The public site runs fresh builds. You can also [walk through an earlier Seed Tray Planner build](https://agentverse-studio-demo.vercel.app/replay.html). For setup, limits and trial evidence, see the [hosted product brief](docs/hosted-builder-prd.md) and [hosted verification report](docs/phases/hosted-builder-release.md).

## Local workbench

AgentVerse Studio is a local coding workbench for one developer. Bring a small bug or a form app idea, approve the plan, then review the exact Git commit that passed its checks. A passing form can open in preview and download as a runnable ZIP. Planning and repairs run on your CPU with a **$0 paid-API budget**.

[Try a finished app](#run-a-finished-app) · [Start the workbench](#start-the-workbench) · [Follow a build](#plan-build-and-review-a-form) · [See the architecture](#architecture) · [Read the verification results](#verification)

**Trying the local edition?** Download the [Shelf Finder ZIP](https://raw.githubusercontent.com/guptavernit2-afk/AgentVerse-Studio-Public/local-preview-2/examples/shelf-finder.zip), extract it, and run `node server.mjs` from that folder with Node **26.13.1**. Then open [Shelf Finder on your computer](http://127.0.0.1:3000). The example needs no API key, model download or dependency installation. [Public local release and both example downloads](https://github.com/guptavernit2-afk/AgentVerse-Studio-Public/releases/tag/local-preview-2)

## Local workbench workflows

| Workflow | Starting point | What you get |
| --- | --- | --- |
| **Run a finished app** | Node and one of the bundled ZIPs | A local web app you can run independently of AgentVerse, with no model download or package install. |
| **Build a form app** | A fresh Git repository and concrete examples | An approved plan, a tested diff, a disposable preview and a runnable ZIP when all approved checks pass. |
| **Repair existing code** | A clean, dependency-free JavaScript repository with protected regression cases | Scoped worker changes, per-task outcomes, a combined diff and an owner-reviewed delivery flow. [Supported intake contract](docs/adr/0010-project-intake.md) |
| **Explore a mission** | A running workbench | Harbor District and its archived mission. The sample mission walk-through is available without starting inference. [Town guide](docs/adr/0009-town.md) |

The desktop workbench runs on loopback for one developer. Its live build workflow was exercised on Windows x64. Linux x64 passed the cumulative offline suite. [Local release scope and limits](docs/phases/final-closeout.md)

## Run a finished app

| Example | Try this | Files |
| --- | --- | --- |
| **Shelf Finder** | Save **Atlas** at **B2**, then find **atlas** with the shelf field empty. The answer should be **B2**. Change it to **C4**, restart the app and check that it remembers the change. | [Runnable ZIP](examples/shelf-finder.zip) · [Tested diff](docs/phases/evidence/phase8d/shelf-finder.patch) |
| **Seed Tray Planner** | Enter **25** seedlings and **12** cells per tray. **Calculate** should return **3**. A zero cell count should return **Invalid counts**. | [Runnable ZIP](examples/seed-trays.zip) · [Tested diff](docs/phases/evidence/phase8d/seed-trays.patch) |

Install Node **26.13.1** and use a browser. Extract a ZIP into a fresh folder, open a terminal in that folder, and run `node server.mjs`. The Windows PowerShell commands below start Shelf Finder from a checkout of this repository.

~~~powershell
$app = Join-Path $env:USERPROFILE "shelf-finder"
New-Item -ItemType Directory -Path $app -ErrorAction Stop
tar.exe -xf .\examples\shelf-finder.zip -C $app
if ($LASTEXITCODE -ne 0) { throw "Could not extract Shelf Finder" }
Set-Location $app
node server.mjs
~~~

Open [the app on port 3000](http://127.0.0.1:3000). Press **Ctrl+C** to stop it. Start it again from the same directory with `node server.mjs`. If port 3000 is in use, set `$env:PORT = "3001"` and open [port 3001](http://127.0.0.1:3001). Use different ports if you run both apps together.

Shelf Finder stores its records in `form.sqlite` in the directory you run it from. Seed Tray Planner is stateless. Each ZIP includes `AGENTVERSE-README.txt` and a delivery manifest. [Archive hashes and download results](docs/phases/evidence/final/downloads.json)

## Start the workbench

### Requirements

| Task | What you need |
| --- | --- |
| Run either bundled app | Node **26.13.1** and a browser |
| Open Harbor District | Windows x64 for the verified desktop setup, Git, Node **26.13.1**, pnpm **11.25.0** and a browser |
| Plan a new app | The above plus **Qwen2.5-Coder-1.5B-Instruct Q4_K_M** and **llama.cpp b12811** Windows x64 CPU runner |
| Build or preview a form | Microsoft Edge for browser verification and Docker Desktop with the Linux engine and pinned verifier image |
| Reproduce cumulative offline checks | Git, pinned Node and pnpm, Gitleaks **8.30.0**, prepared dependency cache and a clean checkout |

### Open Harbor District

To get the published local workbench, clone the `local-preview-2` tag. If you already have a checkout, start in the directory containing this README and `package.json`.

~~~powershell
git clone --branch local-preview-2 --depth 1 https://github.com/guptavernit2-afk/AgentVerse-Studio-Public.git
cd AgentVerse-Studio-Public
~~~

~~~powershell
git --version
node --version
npm install --global pnpm@11.25.0
pnpm --version
pnpm install --frozen-lockfile --ignore-scripts
pnpm start
~~~

Open the address printed in the terminal. The default is [127.0.0.1:4175](http://127.0.0.1:4175). Use `pnpm start --port 0` to pick an available port and **Ctrl+C** to stop. The server resumes the last active project in its state directory or opens the archive. Starting the workbench and reopening a passing review require no inference.

### Prepare the local model and verifier

1. Download the pinned weights (about 1.12 GB) and CPU runner. Verify the downloads against the published SHA-256 values and keep the runner's DLLs next to `llama-completion.exe`. [Download links and checksums](docs/adr/0004-local-engineering.md)
2. Place the files under the paths below or set the variables to their actual absolute paths. Set them in the same shell that starts the workbench.
3. Start Docker Desktop in Linux container mode and cache the exact image. Install Microsoft Edge before using **Build**.

~~~powershell
$env:STUDIO_LOCAL_MODEL = (Resolve-Path ".tools/local-coder/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf").Path
$env:STUDIO_LLAMA_BIN = (Resolve-Path ".tools/local-coder/llama-b12811/llama-completion.exe").Path
docker pull node:26.13.1-bookworm@sha256:893ea48106e988a5f91e69629d6472600daa9d0494adf7db87eb0b886ce82255
pnpm start
~~~

Initial tools, packages, model and image need downloads. Inference then uses the local model and CPU, and the verifier uses the cached image. The workbench requires no paid API keys.

## Plan, build and review a form

1. **Inspect a fresh repository.** Create one beside AgentVerse with `git init ..\my-form`. In Harbor District choose **New project**, enter the full path and select **Inspect repository**. An empty Git repository is enough. A README, license and `.gitignore` are also allowed.
2. **Give Captain a specific task.** Choose **Buildable form app**. Under **Talk to Captain**, name 1–4 text fields, 1–3 button actions, the storage rule and 2–10 ordered examples with exact visible results. Cover every action and include an invalid input, update or missing record when it matters.
3. **Approve the exact revision.** Select **Ask Captain for a plan** and inspect its fields, actions, expected results and files. To change the brief, choose **Edit plan**, then **Request revised plan**. Choose **Approve idea plan** when the plan is right.
4. **Build once and let the repairs finish.** **Build** uses a disposable repository and runs at most three rounds. Repairs receive actual verifier feedback. A repair replaces the retained candidate only if it preserves previous passes and adds a success.
5. **Inspect the outcome.** When you reopen a passing project, its plan decision, check count and candidate commit appear above the district map. Select **Review build** to open the review panel. Inspect **Tested diff** or **Build attempts**, then choose **Start tested preview** and open the generated link. If the build stops short, open **Retained diff** to see the strongest tested candidate and the remaining failures.
6. **Keep a passing app.** Choose **Download tested app (.zip)**. The workbench rechecks approval and evidence for the displayed commit. Extract the ZIP and read `AGENTVERSE-README.txt`. Run the extracted app to keep data between sessions.

> **Example brief.** Shelf Finder has two fields, Item and Shelf, and two buttons, Save and Find. Save Atlas at B2 and show Saved. Find atlas with a blank shelf and show B2. Save Atlas with a blank shelf and show Missing details. Find Atlas again and show B2. The data must survive restart.

The example above is a short brief you can adapt. The actual approved plans and their full ordered examples are preserved in the release evidence. [Approved briefs and observations](docs/phases/evidence/phase8d/apps.json) · [Form build contract](docs/adr/0016-approved-form-build.md)

## Architecture

### Components and boundaries

~~~mermaid
flowchart TD
    subgraph host["Local workstation"]
        ui["Browser · React and PixiJS"]
        ui <-->|"HTTP and WebSocket"| town["Node.js Town server"]
        town --> coordinator["Plan and build coordinator"]
        town --> delivery["Diff, preview and ZIP"]
        source["Target repo"] -->|"Snapshot"| coordinator
        coordinator <-->|"Prompts and source"| model["CPU llama.cpp and Qwen"]
        coordinator --> candidate["Disposable Git checkout"]
        candidate --> checks["API and Playwright checks"]
        checks --> state[("Private approvals and evidence")]
        state --> delivery
        candidate -->|"Tested commit"| delivery
    end
    checks -->|"Verify"| app["Isolated Docker app · Node.js and SQLite"]
    delivery -->|"Preview on separate loopback origin"| app
~~~

| Layer | Responsibilities | Entry points |
| --- | --- | --- |
| Browser | Renders the town, project form, approval controls, attempt history and review. | [Town UI](web/town.tsx) · [Project intake](web/project.tsx) · [Idea review](web/idea.tsx) |
| Local server | Serves the UI, checks the local session and request origin, and broadcasts state updates. | [Startup](scripts/town.ts) · [Town server](src/town-server.ts) |
| Planning and state | Inspects repositories and stores idea revisions, approval and receipts in private state. | [Workspace rules](src/workspace.ts) · [Project state](src/projects.ts) · [Idea store](src/idea-store.ts) |
| Build and repair | Pins the approved plan and baseline, prepares the scaffold, applies scoped model output and retains the strongest candidate. | [CPU model adapter](src/local-process.ts) · [Form build](src/form-build.ts) · [Retention rules](src/form-retention.ts) |
| Verification | Materializes exact Git blobs, verifies API responses, exercises the rendered page, and checks persistence for forms that save data. | [Form checks](src/form-check.ts) · [Container and preview adapter](src/http-app.ts) |
| Delivery | Revalidates the matching receipt, opens a disposable preview and builds the ZIP from the verified Git revision. | [ZIP helper](src/delivery-zip.ts) · [Download UI](web/download.ts) |

The model receives scoped text and emits source or advice. The workbench owns Git operations, test execution and the verdict. The form worker supplies the app's operation function and HTML. The workbench supplies the HTTP server, browser script, stylesheet and optional SQLite storage. [Source and verifier boundaries](docs/adr/0016-approved-form-build.md)

### Build and repair flow

~~~mermaid
flowchart TD
    intake["Inspect fresh repository"] --> plan["Captain proposes plan and checks"]
    plan --> approval{"Approve this revision?"}
    approval -->|"Revise"| plan
    approval -->|"Reject"| stop["Stop for review"]
    approval -->|"Approve"| base["Confirm unchanged baseline and missing page"]
    base --> candidate["Generate or repair candidate"]
    candidate --> checks["Run syntax, startup, API and browser checks"]
    checks --> passed{"All examples pass?"}
    passed -->|"Yes"| proof["Save passing receipt and show the tested diff"]
    passed -->|"No"| retain["Keep the first result or a repair that improves without losing passes"]
    retain --> budget{"Try another round?"}
    budget -->|"Yes"| candidate
    budget -->|"No"| partial["Show retained diff and failures"]
    proof --> preview["Start a separate local preview"]
    proof --> zip["Download a ZIP of the tested revision"]
~~~

The verifier runs the approved HTTP examples and opens a second, fresh instance for the browser walkthrough. For persistent forms the API run restarts the app between actions. The browser walkthrough stops at its first failure. If a repair fails to advance, the next round starts from the retained commit. [Retention rules and tie handling](docs/adr/0017-retain-tested-form.md)

### Download flow

~~~mermaid
sequenceDiagram
    actor Owner
    participant UI as Workbench review
    participant Server as Town server
    participant Proof as Approval and evidence store
    participant Git as Candidate Git repository
    Owner->>UI: Download tested app
    UI->>Server: Request the displayed plan and candidate
    Server->>Proof: Recheck approval, receipt and verifier evidence
    Server->>Git: Validate the matching commit and scoped files
    alt Evidence and revision match
        Git-->>Server: Archive the exact Git blobs
        Server-->>UI: ZIP with manifest and launch instructions
        UI-->>Owner: Save the runnable app
    else Stale, incomplete or changed evidence
        Server-->>UI: Reject the download
    end
~~~

The form ZIP contains `server.mjs`, `server/operation.mjs`, three files under `client/` and any recognized license from the target. `AGENTVERSE-DELIVERY.json` records the base and candidate commits, plan digest, suite hash, tested patch hash and check counts. The browser downloads source files and the two delivery documents. Running the extracted app creates its own data. [Example archive contents and SHA-256 values](docs/phases/evidence/final/downloads.json)

## Storage, isolation and troubleshooting

| Setting or file | Where it applies |
| --- | --- |
| `STUDIO_PROJECT_STATE` | Workbench state directory. Windows defaults to `%LOCALAPPDATA%\AgentVerseStudio\projects`. With no `LOCALAPPDATA`, the fallback is `~/.local/share/AgentVerseStudio/projects`. Use a separate absolute path for a fresh workbench session. |
| `STUDIO_LOCAL_MODEL` and `STUDIO_LLAMA_BIN` | Model and runner paths inherited by the workbench on startup. |
| `PORT` | Standalone app port. Default `3000`. The workbench uses the separate `--port` flag. |
| `STUDIO_DATA` and `form.sqlite` | For a persistent standalone app, point `STUDIO_DATA` to an existing writable directory to place its SQLite file there. Otherwise it lives in the app's working directory. Stop the app before copying its data for backup. |

The verifier runs candidate apps as a non-root user with the container network disabled, a read-only app mount and temporary writable data. It copies only the scoped app files from Git. Preview uses its own loopback origin, temporary data and a five-minute idle timeout. An extracted ZIP runs under your own account, so review a generated app's diff before starting it. Keep private workbench state, model prompts and target copies outside source control. [Isolation decision](docs/adr/0003-isolation.md) · [Mission backup and recovery](docs/adr/0012-local-app-and-recovery.md)

| Symptom | What to check |
| --- | --- |
| The desired project did not reopen | Confirm `STUDIO_PROJECT_STATE` and reopen the intended target. One workbench server displays one active project. |
| Captain reports a missing runner or digest mismatch | Check the variables, extracted DLLs and pinned weight checksum, then restart the workbench. |
| Build or preview cannot start | Check `docker info`, the pinned digest in `docker image ls --digests` and the Edge installation. |
| The **Build** control is unavailable | Confirm that the chosen plan is a **Buildable form app** and approve the current revision. If the target changed since intake, inspect it again. |
| A build stopped with a retained diff | Review the specific failure and the unexecuted cases before deciding whether to revise the scope or try again. |
| A preview has expired | Reopen the passing review and start it again. Use the downloaded app for data you want to keep. |
| Shelf Finder cannot find an older record | Use the same working directory and `STUDIO_DATA` setting as before. Confirm that the expected `form.sqlite` file is there. |

## Verification

| Check | Observed result |
| --- | --- |
| Frozen workbench implementation | **65/65 on Windows x64** and **65/65 on Linux x64** in the cumulative offline gate. Deterministic worker exercises are marked **MOCK**. |
| Extracted Shelf Finder | **28/28 API and Edge observations** across approved and independent examples. A separate native first run verified SQLite persistence after restart. |
| Extracted Seed Tray Planner | **24/24 API and Edge observations** across approved and independent examples. |
| Export boundaries | Stale revisions, altered evidence and both incomplete builds were refused. |
| Earlier blind ideas | Radio Cue Clock and Print Ticket Desk **failed acceptance** after repairs. Their retained diffs and observations are available. |
| Local release scope | The ZIP checks replayed existing **LOCAL_QWEN** output. Fresh model generation on that frozen local release and Codex Gate 0B were **NOT RUN**. The hosted edition has its own verification report above. |

[Release closeout and exact revisions](docs/phases/final-closeout.md) · [Blind results and retained diffs](docs/phases/8f-closeout.md) · [GitHub Actions workflow](.github/workflows/offline.yml)

From a development checkout with dependencies installed, run `pnpm lint`, `pnpm typecheck` and `pnpm build` for quick code checks. To repeat the standalone example on Windows, run `node docs/phases/evidence/final/smoke-example.mjs`. The cumulative gate command is `node scripts/verify.mjs 8d-offline` in a clean checkout with the prepared cache. [Full setup and gate commands](docs/verification.md)

## Repository guide

| Path | What belongs here |
| --- | --- |
| [`browser-demo/`](browser-demo/) | Live site, approval and build functions, offline worker setup and browser verification |
| [`web/`](web/) | Harbor District, intake, review and download controls |
| [`src/`](src/) | Runtime, Git isolation, planners, build and verification logic |
| [`checks/`](checks/) | Protected checks, app scaffolds and fixed fixture inputs |
| [`tests/`](tests/) | Regression tests and independent trial oracles |
| [`scripts/`](scripts/) | Workbench and CLI entry points, build tooling, gates and evidence replay |
| [`examples/`](examples/) | Runnable ZIPs from the verified local release |
| [`docs/`](docs/README.md) | Architecture decisions, operator instructions, phase history and sanitized evidence |
| [`.github/`](.github/) | Pull request and issue templates, plus the offline CI workflow |

[Contributing and reviewing changes](CONTRIBUTING.md) · [Original product specification](PRD.md) · [Current product direction](docs/adr/0004-local-engineering.md) · [Third-party asset notices](docs/licenses/phase7.md)
