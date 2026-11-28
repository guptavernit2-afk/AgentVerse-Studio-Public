# Local full-stack preview and recovery

**Decision.** Support small, preconfigured Node HTTP applications that use SQLite through Node's built-in driver. A committed `studio-app.json` enrolls a bounded file list, connector and ordered declarative HTTP checks. The Captain assigns backend and frontend work separately. The connector receives the two tested Git handoffs. The verifier starts the exact integrated source in the pinned cached image and tests the resulting HTTP service.

## Opening the lending desk

Open Mission control, select **Preview and export**, then **Start isolated preview** and follow **Open candidate preview**. Set **As of**, check out a tool with an earlier due date and select **Overdue only**. Try checking out the same tool again, return it, then refresh the page. App state persists through a server restart in one preview. Starting a new preview creates an empty register. To run your reviewed export independently, extract the ZIP in a new folder with Node 26.13.1, run `node server.mjs` there and open `http://127.0.0.1:3000`. This standalone version writes its private SQLite database to `desk-data` in that folder.

## Boundaries

The app runs as a non-root container user. It receives a read-only copy of the enrolled Git blobs and an 8 MiB temporary data volume. Its browser origin is separate from the management origin. It has no published container port, outbound network, management cookie or model credentials. The local HTTP bridge admits bounded GET and same-origin JSON POST requests. Stop the preview to discard its data. Idle previews stop after five minutes and the container supervisor has a thirty-minute lifetime. The frozen practice test terminates its host and checks the owned container actually disappeared. A hard-killed Windows host may leave a temporary directory of staged source files until OS cleanup.

The reference environment is Windows with Edge, Docker Desktop's Linux engine, CPU llama.cpp and local Qwen weights. Linux runs the portable offline regression lane. Target repositories must have an enrolled test contract. Arbitrary package installation, development servers and databases are outside this release.

## Backup and recovery

Stop the workbench and workers before copying their private state. Run these commands with the pinned Node executable, giving each destination a new path outside the source. Backups contain raw prompts, repository copies and proof. Keep them private.

```text
node scripts/state-backup.ts backup <private-state> <new-backup>
node scripts/state-backup.ts restore <backup> <new-state>
```

Set `STUDIO_PROJECT_STATE` to the restored directory and run `pnpm town`. Keep the original enrolled repository at its recorded path and revision. The snapshot takes SQLite write reservations, refuses outstanding worker or integration leases, checks database integrity and references, and validates an inventory of every file before publishing the restored directory. A failed recovery leaves the prior state available. The inventory detects damage. It has no external signature.

After a crash, inspect the last mission and reconcile unknown attempts before retrying. Each task revision allows three reservations. The mission also enforces its overall budget. Check the exact SHA, verifier identity, test results and Guardian review before delivery. A verifier implementation change makes old proof ineligible. Run proof checks, request a new Guardian review, and check delivery again using the same candidate. Download the new ZIP only after reviewing that delivery.
