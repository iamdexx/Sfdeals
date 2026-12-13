# Review: fix-riversid_ca

Spec: docs/drafts/fix-riversid_ca.md (commit de3a1be355adaa0592de7c8462ff27d3d8042790, revised)

Decision: **thumbs up** for the park/blocked state only (supersedes the earlier thumbs down). No bypass of Cloudflare, which is what we wanted.

Build notes:
- Implement: config `blocked` flag, skip fetching a blocked market and keep prior files, status.py `blocked` status/reason/since, and prepare-data.mjs/types so a blocked market has fresh:false, listed:0 and is excluded from pulse sums (this reuses the existing "not available yet" empty state).
- EXCLUDE UI work: the new page.tsx "No fresh data" text, index.html and metro-template.js changes. UI is paused; resubmit that part when UI reopens.
- Contacting the county stays Deaven's call; if no, drop the market.
- Tests for status.py blocked and prepare-data exclusion.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
