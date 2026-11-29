# Hosted builder feasibility, 29 November 2026

A disposable Vercel Hobby sandbox on Linux cloned a public repository without GitHub credentials, confirmed its commit and ran four assertions against one of its published example apps. This establishes repository access and execution. Planning, generation, repairs and serving the generated preview still need an end-to-end hosted trial.

| PRD field | Checkpoint |
| --- | --- |
| PHASE | Feasibility of a real public-repo builder alongside the existing Vercel demo. |
| RESULT | PASS for exact-revision checkout and four assertions on a previously built app. Hosted live-model build and preview NOT RUN. |
| SCOPE | One disposable sandbox, the project's public release and a known form app. No visitor-supplied programs were executed. |
| FILES | This sanitized checkpoint. The production application was not modified. |
| DECISIONS | Use the existing Hobby workspace, limit the sandbox to two minutes, allow outbound access to github.com only, and remove the temporary sandbox and orphan snapshots after the test. |
| VERIFICATION | Cloned public tag local-preview-2 at `b623561929fcefd4aa2fe7ae25fafad0ab18947a`. Verified the bundled Seed Tray Planner ZIP against SHA-256 `355ddaaa4c6ec67fe32c82c7cdb2bf2d5c372af93683b48acddf7173e08866c0`. Checked 25/12 and 36/12 both returned 3. |
| LIVE RUNTIME | Linux, Node 24.22.3. Vercel reported 3.051 active CPU seconds for the probe. No model inference or paid API calls. |
| NEGATIVE TESTS | Fractional seedlings and zero tray capacity both returned `Invalid counts`. In a separate Edge session, opening the demo index as a local file reproduced the blocked JavaScript module, stalled replay and empty output. Over HTTPS the public demo returned 200, loaded the plan and showed 3 trays. |
| KNOWN LIMITATIONS | The local form builder accepts fresh repos with limited starter files. Support for changing existing apps, hosted Qwen inference, plan approval, verifier-owned build checks, private job state, isolated previews and enforcing public usage limits require further work. Codex Gate 0B and the full cumulative suite were NOT RUN for this feasibility check. |
| CHECKPOINT | The existing [Vercel demo](https://agentverse-studio-demo.vercel.app) still replays a recorded build. Vercel documents five active CPU hours per month on Hobby and pauses sandbox creation at the included limit. [Vercel Sandbox pricing](https://vercel.com/docs/sandbox/pricing) |
| NEXT | Owner decision on the first supported repository type. Prove one fresh hosted plan, exact approval, generated diff, independent checks and a working preview before public launch. |
