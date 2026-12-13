# Review: fix-riversid_ca

Spec: docs/drafts/fix-riversid_ca.md (commit 5bbe382f1e1b7d1a12dc205d2b3d5bef338aa94f)

Decision: **thumbs down**

Required changes / reason:
- No implementation. Host sits behind a Cloudflare managed challenge. We do not bypass bot checks (criterion 2). Keep layers nonblocking. Escalated to Deaven: he needs to decide whether to contact the county for permission or drop Riverside. Resubmit if a permitted public endpoint is found.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
