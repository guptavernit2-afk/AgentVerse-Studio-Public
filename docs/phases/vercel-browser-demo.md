# Public browser demo

The public demo replays the verified Seed Tray Planner build and runs the app's original calculation in the visitor's browser. Choose **Approve sample plan**, **Replay build** and **Review the repair** to inspect the run. The **Calculator** link opens the working app at any point. [Open AgentVerse Studio](https://agentverse-studio-demo.vercel.app)

| PRD field | Release checkpoint |
| --- | --- |
| PHASE | Publish the signed-out interactive demo on Vercel Hobby. |
| RESULT | PASS. The production alias served HTTP 200 without credentials. |
| SCOPE | A recorded plan, first attempt and repair, the exact downloadable tested diff, station directory and a live browser calculator. The full local builder is linked from the site. |
| FILES | The standalone static site is in `browser-demo/`. Its assets include the released operation module, the approved cases, sanitized observations and the original Harbor District artwork. |
| DECISIONS | Use the existing Hobby workspace, a default Vercel production domain and browser-local interactions. The deployment was made from a Git archive containing only the demo directory. |
| VERIFICATION | Fresh Edge contexts at widths of 1440 and 390 CSS pixels completed the replay, inspected the repair, downloaded its full diff, selected a station and restarted the replay. All nine calculator cases passed per width on both local and production URLs. The production page had zero page errors at either width. |
| LIVE RUNTIME | The original two build attempts used LOCAL_QWEN. The website displays that recording. Calculator submissions execute the released operation module directly. No paid APIs or model calls are involved in serving the demo. |
| NEGATIVE TESTS | Zero, blank and fractional counts returned the recorded invalid-input message. The public download matched patch SHA-256 `ee5a3ac66789fa0085d3a5738a85ddd07923fd856ee2547be9b37937b8ed78f0`. |
| KNOWN LIMITATIONS | The browser test used Edge with desktop and mobile viewports. Physical-device and Safari testing were NOT RUN. New idea generation runs in the separately downloadable local workbench. The cumulative workbench gate was NOT RUN again during this static-only publication. |
| CHECKPOINT | Demo source `4712fe3c7ee05ff72000d028b6fd5c036db5bcae`. Vercel deployment `dpl_7h3V5sXhvLyUDM5B7Js3WnJWrmv6`. Replayed app `825a3b38ea1f760360f40750983e37bfca352a27`. |
| NEXT | Public link returned to the owner for review. |
