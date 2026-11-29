# Hosted repository builder release

The public builder accepts a repository and request, pins the GitHub commit and waits for plan approval. The free model edits a disposable copy. Chromium runs the approved checks against the original page and each candidate. When they pass, the visitor can interact with the preview and take the patch back to their own checkout. [Open AgentVerse](https://agentverse-studio-demo.vercel.app/) · [Product brief](../hosted-builder-prd.md)

## Final public release

The final release is live on Vercel Hobby. A visitor can also try the exact flashcard produced from `Yang0218/hello-world` at `78fec883e60246d3abc3f450779c6c5e6249bb64`. Its public HTML matched the tested output byte for byte. A signed-out browser clicked **Flip card** three times and observed the answer, the question and the answer again. [Try the flashcard](https://agentverse-studio-demo.vercel.app/flashcard.html) · [Tested patch](../../browser-demo/assets/flashcard.patch)

| PRD field | Final checkpoint |
| --- | --- |
| PHASE / RESULT | Final hosted release. PASS for signed-out planning, approval, generation, preview and patch download. |
| SCOPE / FILES | One-file public-repo builder, plan validation, file-entry navigation, tested flashcard, user README and operator notes. |
| DECISIONS | Reject checks that assert different results after the same actions on the same output. **Edit request** lets the visitor revise the brief before spending a build attempt. |
| RELEASE | Source `63f7ed82dd9d20f7104f77a351c9642bdc4d4f45`, deployment `dpl_9pRFzP8C872HK3hKTmvTBiTArDoS`. All 33 tracked files in the hosted project matched their committed Git blobs before the final upload. |
| VERIFICATION | Nine hosted controls passed. Cumulative Windows and Linux gates each passed 66 tests with zero failures and zero skips. Mobile layout, source-file navigation, the recorded calculator and the public flashcard passed in Edge. [Sanitized results](evidence/hosted-builder/final-release.json) |
| LIVE RUNTIME | The free hosted Qwen worker changed a paragraph on the pinned Spoon-Knife commit. Chromium failed the original page and passed the first edit. Signed-out Edge saw “Welcome aboard, crew!” and downloaded a patch that Git successfully checked and applied. |
| NEGATIVE TESTS | The public API rejected absent and altered approvals and a malformed provider key. The first packaging trial changed line endings and failed the flashcard checksum. Re-exporting the exact Git blobs corrected it, and the final public checksum and interactions passed. |
| MOCK / NOT RUN | Contradictory-check and optional-provider transport controls used fixed inputs. A billed OpenAI request and Codex Gate 0B were NOT RUN. |
| LIMITS / CLOSEOUT | The hosted scope and Hobby quotas are described in the user guide. The production release and verification are complete. |

## Initial public visitor trials

| Repository | Approved change | Executed result |
| --- | --- | --- |
| `octocat/Spoon-Knife` at `d0dd1f61b33d64e29d8bc1372a94ef6a2fee76a9` | Change the existing paragraph to “Welcome aboard, crew!” | The original showed “Fork me? Fork you, @octocat!”. The first edit passed. Signed-out Edge displayed the new wording. Git applied the one-line patch to a fresh checkout. [Checks](evidence/hosted-builder/existing.json) · [Diff](evidence/hosted-builder/existing.patch) · [Preview](evidence/hosted-builder/existing.png) |
| `octocat/Hello-World` at `7fd1a60b01f91b314f59955a4e4d4e80d8edf11d` | Create an interactive counter in the README-only repository | The original had no counter. Chromium clicked **Add one** and observed **1** in the generated app on the first attempt. Signed-out Edge clicked twice and observed **1**, then **2**. Git applied the new-file patch to a fresh checkout. [Checks](evidence/hosted-builder/starter.json) · [Diff](evidence/hosted-builder/starter.patch) · [Preview](evidence/hosted-builder/starter.png) |

## Initial release checkpoint

The public **Use example repo** button runs the existing-page request above through the live planning and coding agents. Edge's **Download patch** action delivered `agentverse.patch` with SHA-256 `f8d1ebe01846afa61267427a2f5645f6666e6e34d4ac374ec8b4f9ba5f937190`, identical to the tested patch.

| PRD field | Result |
| --- | --- |
| PHASE | Deliver the owner-authorized public repo-to-preview builder on the existing Vercel Hobby project. |
| RESULT | Two public, signed-out repo workflows passed with real hosted Qwen inference. Both upstream repositories remain under their owners' control. |
| SCOPE | Public committed starter repos and small standalone HTML pages with local classic JavaScript and CSS. One target file and up to three approved browser checks per build. |
| FILES | `browser-demo` contains the builder UI, functions, model adapter, Chromium verifier and worker provisioning script. The product brief and user README describe the supported workflows. |
| DECISIONS | Keep Qwen as the free default, support OpenAI as an explicit visitor choice, bound each build to an edit plus one repair and return a signed, expiring preview. Keep the calculator replay accessible from the navigation. |
| LIVE RUNTIME | Qwen2.5-Coder-1.5B-Instruct Q4_K_M on a 4-vCPU sandbox, llama.cpp build 12811, Chromium 143.0.7499.0 and Node 24. The production sandbox denies outbound network traffic during generation and verification. |
| VERIFICATION | Clean installation and build from the implementation commit, eight hosted control tests and a successful cumulative Windows `8d-offline` gate at `d0a61ce1b841a635c783372f5f02bc210d075a97`. Public runs checked real GitHub reads, explicit approval, exact source commits, iframe content, patch application, mobile width and the recorded calculator. |
| NEGATIVE TESTS | The public API rejected missing approval, an altered token and a malformed provider key. Earlier trials exposed an SDK startup error, missing Chromium fonts, an opaque-iframe POST rejection and an incorrect action/output selector. Another sample wording exhausted its attempts. Failed candidates received no verified preview. |
| MOCK AND NOT RUN | The optional OpenAI success and provider-error responses used a MOCK transport. A billed OpenAI inference call and Codex Gate 0B were NOT RUN. Linux local-workbench cumulative tests were NOT RUN at this checkpoint. The hosted verifier itself ran on Linux. |
| KNOWN LIMITATIONS | The model can propose an unsuitable check or fail a request. Inspect the plan before approval. The result covers the approved checks. Private repos, multi-file framework builds, package installation and backend services are outside this release. Hobby availability is quota-limited. |
| RELEASE | Local source revision `effe02ed874ce65fc9e40eefc86e4db076b7b126` added the previously tested existing-repo request to **Use example repo**. Vercel deployment `dpl_ENrRc9mMvjfFhGj1MUSS4N7wZodp` served the public alias at this checkpoint. |
| NEXT | Owner review of the live site and tested diffs. |
