# Harbor District UI review

Open Harbor District and choose **Review build** on a passing project. The desktop sidebar keeps Town, Missions, Evidence and Inbox in reach. On smaller screens those controls move above the map. The project summary shows the plan decision, observed acceptance count and candidate commit. The review opens alongside the map on desktop and uses the full screen on a phone.

![Harbor District with the passing Shelf Finder project](evidence/ui-review/harbor.png)

[Desktop build review](evidence/ui-review/review.png) · [Mobile build review](evidence/ui-review/mobile-review.png) · [Executed checks](evidence/ui-review/checks.json)

## Review the workflow locally

1. Start the workbench using the [local setup](../../README.md#start-the-workbench). A new state directory opens the archived mission. The owner review session uses a disposable copy of the previously verified Shelf Finder project.
2. In Shelf Finder, select **Review build**. Compare the candidate commit with the tested diff and expand **Build attempts**. Start the tested preview or open the existing preview link. **Download tested app (.zip)** exports that candidate.
3. Press **Escape** to close the panel and return keyboard focus to **Review build**. Open **New project** to inspect a local Git repository. A fresh repository offers the buildable form profile.
4. In a project with an incomplete repair, open the review to see the retained diff and failed counts. Preview and download require a passing build.

## PRD checkpoint

| Field | Outcome |
| --- | --- |
| PHASE | Owner-requested workbench UI refinement. |
| RESULT | PASS for desktop and narrow-screen review, project intake, the passing build download, and the isolated Shelf Finder preview. |
| SCOPE | Workbench navigation, project summary, intake controls, review panel and responsive layout. |
| FILES | Town layout and styles, idea review, project intake, user guide, screenshots and sanitized check results. |
| DECISIONS | Keep the interactive pixel map and bundled fonts. Reopen completed builds on the overview with an explicit review action. Keep pending ideas in the approval flow. |
| VERIFICATION | Clean Windows and Linux cumulative offline gates. Edge exercised six viewport widths from 320 to 1440 pixels, keyboard dismissal and focus return, zoom and reset, fresh Git intake, tested diff and history, ZIP download, and saving and finding a record in the isolated app preview. The existing mission browser exercise ran with the MOCK worker. [Observed results and revisions](evidence/ui-review/checks.json) |
| LIVE RUNTIME | Real local workbench, Edge, Docker and previously verified Shelf Finder candidate `e71bbbe2ce8ec5f48e2083e4bc9c7b9781169527`. Zero new inference calls and $0 paid APIs. |
| NEGATIVE TESTS | The copied Print Ticket Desk state exposed its incomplete retained result and withheld download. Both offline gates exercised their protected-suite fault control. |
| KNOWN LIMITATIONS | Mobile dimensions were exercised in desktop Edge. Physical phones and other browser engines were NOT RUN. An initial browser check timed out during an early click in the app preview. Repeating the flow after the popup load event passed. Historical blind-app acceptance failures remain in the [prior results](8f-closeout.md). |
| CHECKPOINT | Tested UI implementation `26e3f6421ccf01990410ecc4f714710fa962180b`. Review screenshots contain public sample data. |
| NEXT | Owner review of the local preview. Public deployment and Codex Gate 0B are NOT RUN. |
