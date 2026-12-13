# Review: fix-newyork_ny

Spec: docs/drafts/fix-newyork_ny.md (commit 525dc7dcc2b428f7c121ba51b340168fbc8e6376)

Decision: **thumbs up**

Build notes:
- Config: swap to nysgeohub replacement host. Confirm public, no key, and that existing leads and counties still build.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
