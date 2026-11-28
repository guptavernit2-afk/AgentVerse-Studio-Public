# Retain passing behavior during form repairs

Each Build gets three rounds. Workers edit a separate checkout. The first tested revision becomes the starting point for repairs. A later revision replaces it only if the verifier observes an additional success and all previously passing checks still pass. The comparison tracks syntax, startup and the identity of each approved example in each lane. A browser example the verifier could no longer reach also loses its prior pass. An equal result keeps the earlier revision.

The runner checks backend syntax before starting the application. It keeps an exact Git ref and the verifier observations for every tested round. After a rejected repair, workers start the next round at the retained commit and receive its source, remaining failures and the checks the discarded repair lost. The backend worker can submit a replacement function body after a structured repair fails to advance.

A partial candidate has its own receipt and reviewable diff. Reopening the approved plan restores it. A new Build starts in a fresh clone and can replace that saved partial result only by preserving its passing checks and adding coverage. The existing passing-build receipt still requires the entire approved API and browser walkthrough. Preview uses that receipt.
