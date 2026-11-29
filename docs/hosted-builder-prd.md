# AgentVerse hosted builder · implementation brief

Build a public workbench where a visitor pastes a public GitHub repository URL and describes a change. Pin the repository commit, inspect its page and local assets, and have a planning agent propose the target file and concrete browser checks. Show the plan and wait for explicit approval before editing.

A coding agent changes a disposable copy. An independent browser runner checks the baseline and the candidate against the approved examples. Give actual failures to the repair agent, keep the strongest tested candidate and stop after a bounded number of attempts. Deliver a viewable diff, a downloadable patch and an isolated working preview when verification passes. Leave the submitted GitHub repo untouched.

Ship a focused first release for small standalone HTML/CSS/JavaScript apps and starter repos. Default to open-weight CPU inference within Vercel Hobby quotas. Offer an optional visitor-supplied OpenAI key, explain provider billing, hold it in page memory, and transmit it only for the chosen provider request through the server. Never include the key in a plan, prompt, URL, log, worker filesystem or generated app.

**Acceptance:** a signed-out visitor completes the entire flow on the production URL against an actual public commit. Altered or expired approvals fail, model or test failures remain visible, and only independently passing output gets the tested preview.

## Operating the release

The web project lives in `browser-demo`. Run `npm ci`, `npm run build` and `node --test server/controls.test.mjs` from that directory with Node 24. Vercel serves `dist` and the three functions in `api`. The production home page is built from `builder.html`. The original recorded example is built from `index.html` and opens at `/replay.html`.

The public flashcard at `/flashcard.html` comes from applying `assets/flashcard.patch` to an empty file. When exporting the web project on Windows, preserve the repository's LF line endings. From the repository root, `git -c core.autocrlf=false archive -o release.zip HEAD browser-demo` includes the folder under its original path. After building, PowerShell's `Get-FileHash browser-demo/dist/flashcard.html` should report SHA-256 `d8dbfad67c42ca77e13250da0edb7b4fa017ef52ac80f73c405cabc20ab9823b` for this release.

To provision a separate instance, run `worker-image.sh` inside a fresh Linux x86-64 Vercel sandbox, snapshot the successful installation and set `AGENTVERSE_WORKER_SNAPSHOT` to its snapshot ID. Set `AGENTVERSE_PLAN_SECRET` to a new cryptographically random secret in the Vercel project. The production functions use project OIDC to start disposable offline workers. The optional OpenAI route uses a key provided by the visitor for that request. The project requires no shared OpenAI credential.

Approval and preview tickets expire after 30 minutes. Each build can run one initial edit and one repair. Tests can fill fields, click elements and compare visible text or input values. The preview bundles the HTML and local scripts and styles. Network resources, external packages, framework builds, databases, private repositories and multi-file edits are outside this hosted release. Vercel's included capacity bounds availability on Hobby. [Sandbox quotas](https://vercel.com/docs/sandbox/pricing)
