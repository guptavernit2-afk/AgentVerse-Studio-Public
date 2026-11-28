# Local model trial · zero API spend

## Follow-up repair · 6/6 passed

On source `9dd6bd6`, `pnpm demo:local` used the same Qwen weights, CPU runner, decoding settings and network-disabled verifier. The repair prompt identified the previous whitespace bug and specified the order of normalization, filtering and deduplication. Qwen produced the replacement module in one attempt (3.813 seconds of inference, $0 in API charges). The baseline passed 1/6 and the generated candidate `5dcdd5d54b768a613b9649a8d9e2e6ac4b5ed8c1` passed 6/6. The six-case fixture retained its original SHA-256 `c1e70b8b9895b885cb8d672b931ebbfd43fb9f290cd3f7eddd12793630a120e1`. The exported module matched both the extracted model response and the tree verified by the host. [Model patch](evidence/label-fix/labels.patch) · [Per-case evidence](evidence/label-fix/qwen.json)

Fresh Windows and Linux checkouts each passed all 11 workbench regressions and rejected their deliberately modified suite. [Windows report](evidence/label-fix/windows.json) · [Linux report](evidence/label-fix/linux.json)

## Original trial · 2/6 passed

**Engineering result:** a real local model proposed and revised a one-file change. The independent verifier rejected both candidates. A reference implementation passed the unchanged acceptance suite. The original target remained clean.

| Field | Observed outcome |
| --- | --- |
| Scope | Phase 0 alternative feasibility experiment for a single developer. CPU inference, disposable Git target, independent tests and a bounded feedback attempt. |
| Runtime and cost | Qwen2.5-Coder-1.5B-Instruct Q4_K_M, llama.cpp CPU build b12811, no provider account, zero paid calls and $0 in API charges. Cached FLAN-T5-base was also exercised with Transformers on CPU. |
| Task | Normalize issue labels by trimming, lowercasing, dropping blanks and deduplicating in input order without mutating the input. Six acceptance cases committed in `e9426b2` before inference. |
| Source and command | `ef2b76340e33c9a4f6a5a653067c2d6313678b05`. Pinned Node ran `node scripts/local-repair.ts qwen --feedback` and `node scripts/local-repair.ts flan`. Both commands exited 1, as required for an unverified result. |
| Independent verification | Broken source 1/6, reference control 6/6. Qwen's first candidate `939e0d11d219277c46e1173d2cad01e0e36f1a91` passed 1/6. Its second candidate `71c9dd544fd90beaaa9da064fc68df3725a33295` passed 2/6. Both returned normally from Node. The host compared actual values and input arrays to the protected expectations. FLAN produced no valid JavaScript module. |
| Observed defect | Qwen used trimming only when deciding whether a string was empty. Spaces survived in the returned labels. After one actual counterexample, it removed exact duplicates but labels such as `" frontend "` and `"frontend"` remained different. |
| Timing | On the final measured run, Qwen inference totaled 7.816 seconds over two calls. FLAN inference took 12.440 seconds. Verification and model-integrity checks are excluded. |
| Regression | Fresh Windows and network-disabled Linux checkouts each passed frozen install, lint, strict typecheck, build and 11 tests (4 unit, 1 integration, 6 security), zero failures/skips. Both tampered-suite controls produced the intended gate exit 1. |
| Safety and limitations | The generated module ran in a non-root, network-disabled, read-only container with no host mounts. The protected checks and expected results stayed on the host. This covers one small repair and a constrained harness. Neither model independently edits the host or controls a general shell. The Codex live Gate 0B remains NOT RUN. |
| Decision | Use the local worker as a patch proposer. Keep an independent pass requirement and developer diff review. Preserve incorrect attempts for debugging. A new phase requires owner approval. |

The [final Qwen run](evidence/local-model/local-qwen.json) includes every candidate, Git diff, feedback example and check result. See the [FLAN comparison](evidence/local-model/local-flan.json), [Windows regressions](evidence/local-model/windows.json), [Linux regressions](evidence/local-model/linux.json) and [evidence hashes](evidence/local-model/SHA256SUMS). The [ADR and reproduction instructions](../adr/0004-local-engineering.md) identify the model and runtime downloads.

The first runner configuration suppressed generated stdout and correctly yielded no candidate. A separate one-word diagnostic isolated the output-capture issue. After that correction the single-turn trial reached 1/6. A trial of the feedback path exposed another adapter issue: prose surrounding a single fenced module reached the verifier as source. Dedicated tests now ensure the adapter extracts exactly one code block and rejects ambiguous output. Earlier reports are preserved as `local-qwen-initial.json`, `local-qwen-single.json` and `local-qwen-before-extraction.json`. The same acceptance file was used throughout.
