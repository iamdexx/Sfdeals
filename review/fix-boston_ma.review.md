# Review: fix-boston_ma

Spec: docs/drafts/fix-boston_ma.md (commit 525dc7dcc2b428f7c121ba51b340168fbc8e6376)

Decision: **thumbs up**

Build notes:
- Replace retired 311 layer with CSV. Use only the /dataset/.../download path; robots.txt disallows /api/ and /datastore/, so never call them in code.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
