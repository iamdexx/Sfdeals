# Review: fix-ventura_ca

Spec: docs/drafts/fix-ventura_ca.md (commit 2232b3794f6fb5a1680b9cb21eee6e8750d9aab3)

Decision: **thumbs up**

Build notes:
- SoCal priority. Config keyset paging. Not reproducible from research box, so verify on the heartbeat runner and report the result; fall back to nonblocking if it still fails.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
