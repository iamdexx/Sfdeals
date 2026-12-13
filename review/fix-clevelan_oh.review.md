# Review: fix-clevelan_oh

Spec: docs/drafts/fix-clevelan_oh.md (commit 525dc7dcc2b428f7c121ba51b340168fbc8e6376)

Decision: **thumbs up**

Build notes:
- Remove the token-required county layer (Deaven decision) and log it in docs/sources-dropped.md. City layers only.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
