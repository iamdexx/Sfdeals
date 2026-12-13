# Review: fix-tucson_az

Spec: docs/drafts/fix-tucson_az.md (commit 5bbe382f1e1b7d1a12dc205d2b3d5bef338aa94f)

Decision: **thumbs up**

Build notes:
- Config: parcel swap to the public replacement; keep failing city layers nonblocking during the outage.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
