# 0005 · Local single-module repo repairs

The workbench accepts an explicitly selected clean, owner-controlled Git repo on a named branch, one dependency-free JavaScript module with a named export, a committed Node test and a committed JSON case suite. Both checks must reproduce a failure at the baseline. Inputs and outputs of the named function must be JSON data. Git metadata on the enrollment machine and the owner's state directory are trusted. The workbench rejects linked paths, submodules, unsupported config and file names, hidden index entries, and overlapping platform, state or target roots. It supports small Git trees with portable names and an optional root `.gitignore`. Enrollment stores the scope, branch, base SHA and hashes in SQLite.

One local Qwen process receives the issue, source, and up to two failed examples as text. The model has no shell, tools or file handles supplied by the workbench. The trusted llama.cpp executable itself runs as the local user, loads digest-checked local weights in offline CPU mode, and has a 180-second call limit. Each run has at most two generation turns, 384 generated tokens per turn, bounded subprocess output, and an eight-minute supervisor deadline. Every accepted proposal is scoped to the named source path and committed in a separate Git clone with independent objects and no remote.

The supervisor reads the three selected Git blobs by SHA. The first non-root Docker container runs the actual repository test from a private tmpfs. A second container receives only the source, export and argument lists. The host compares the returned values with the frozen expectations. Optional verifier-owned cases are copied into the enrollment event and hashed in the proofs. Both containers use a cached digest, a read-only root, no network, no bind mounts, no capabilities, resource limits, and an in-container deadline. Only the native-test container gets a private writable working directory. Candidate output cannot declare a successful check. Checks certify only their named cases.

SQLite schema version 1 uses WAL. Each state change and its event commit together. Late or duplicate transitions fail. A review reopens the journal, checks artifact digests and reconstructs the Git diff. A separate CLI process can request cancellation. Reconciliation checks the supervisor PID, leaves an uncertain dead supervisor in `NEEDS_ATTENTION` and never redispatches it. PID reuse can conservatively delay reconciliation. A machine or supervisor crash may leave private artifacts requiring inspection. Back up the entire state directory, including Git objects and SQLite files, with the supervisor stopped. Raw prompts, transcripts, test output and SQLite stay in the private directory.

## Run and review

Prepare the pinned local model, llama.cpp and cached Docker image from ADR 0004. Use Node 26.13.1. Choose an existing private state directory outside the platform and target repos. Supply paths relative to the target for the one source, test and case suite. The test must run with only these three files present. A case file has an `export` name and a `cases` array of objects containing a unique `name`, positional `args` and an `expected` JSON value.

```powershell
node scripts/studio.ts run --state $state --repo $repo --file src/unit.mjs --test test/unit.test.mjs --cases test/unit.cases.json --bug "Describe the observed regression"
node scripts/studio.ts review --state $state --id $id
node scripts/studio.ts export --state $state --id $id --out $newPatchFile
```

Use `--additional-cases <local-json-file>` on a new run to pin additional verifier-owned examples without editing repo tests. `cancel`, `recover` and `reject` take the same state and ID as `review`. Export creates a new patch file. The original repo receives no merge or commit. The candidate, its baseline and all attempted revisions are retained in the state directory.

On a fresh checkout with the offline prerequisites from the README, run `node scripts/verify.mjs 1-offline` for cumulative offline gates. For the full gate set `STUDIO_PHASE1_STATE` and `STUDIO_PHASE1_RUN` to a real completed local run and execute `node scripts/verify.mjs 1`. This adds the Docker MOCK control, isolation and cancellation inspection, verifies the real model transcript against the candidate blob, and replays both real revisions independently. It does not launch new inference.
