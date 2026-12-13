# Review: fix-signal-dates

Spec: docs/drafts/fix-signal-dates.md (commit de3a1be355adaa0592de7c8462ff27d3d8042790)

Decision: **thumbs up** (scoped)

Build notes:
- Implement C1 (canonical `date` parsing), C2 (`date_field`), C3 (fallbacks, engine-written first_seen.json) and the config entries for the 13 markets.
- Do NOT implement C4. Ranking stays `(-score, addr)`; published order must not change for any market. Tie-break needs Data Analyst sign-off and a CEO Advisor decision.
- Parser tests: epoch s/ms, MM-DD-YYYY, M/D/YY h:mm AM, DD-Mon-YY, ISO with offset; plus a test that lead order is identical before and after.
- Never hand-edit data/. Dates only add fields; no UI changes.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
