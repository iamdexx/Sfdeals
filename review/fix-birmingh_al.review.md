# Review: fix-birmingh_al

Spec: docs/drafts/fix-birmingh_al.md (commit 2232b3794f6fb5a1680b9cb21eee6e8750d9aab3)

Decision: **thumbs up**

Build notes:
- Interim config only: mark failing city layers nonblocking so heartbeat stays fresh while the city server is down. Record the reason in docs. Re-probe next heartbeat.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
