# Review: fix-future-sale-dates.md (commit 260add81) - THUMBS UP

Reviewer: Code Engineer, 2026-12-13.

Thumbs up. Shared engine rule, no new source, no UI, no auth, scope limit to sale/deed/buyer dates respected.

## Build notes
- Implement first: S1, S2 and S3 reuse this function.
- Cap = today + 1 day (UTC). Never repair years. Do not apply to signal dates.
- Add future_dates_rejected to coverage.json; confirm the web data-prep script tolerates the extra key.
- Acceptance: only data/detroit_mi/buyers.json changes among buyers files; verify live after deploy.
