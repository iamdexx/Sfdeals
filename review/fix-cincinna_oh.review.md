# Review: fix-cincinna_oh

Spec: docs/drafts/fix-cincinna_oh.md (commit 5bbe382f1e1b7d1a12dc205d2b3d5bef338aa94f)

Decision: **thumbs up**

Build notes:
- Re-point to the public Socrata endpoints (no app token required; respect Crawl-delay 1 and keep queries unauthenticated). Add a test for the new mapping.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
