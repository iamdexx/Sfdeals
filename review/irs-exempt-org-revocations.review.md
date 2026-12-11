# Review: specs/irs-exempt-org-revocations.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up (tag_only).
- Free federal bulk files, no account; irs.gov robots.txt does not block /pub/; public domain (17 USC 105).
Build notes:
1. Scope to SoCal metros whose parcel layer carries owner names only (name the metros in the config; skip losangel_ca, sanberna_ca, sandiego_ca per spec). Verify per metro which have owner names before wiring.
2. Join: exact normalized owner-name match AND city+ZIP (or mail address via norm_addr). No fuzzy matching.
3. Weight 15, tag_only true until a hit list is eyeballed. Exempt parcels carrying exempt_revoked from the GOVBANK drop in score.run, without loosening the filter for others.
4. Skip rows whose names look like individuals; no personal data added.
5. Refresh: monthly, re-download only when Last-Modified changes (If-Modified-Since), checked inside the nightly heartbeat. 148 MB unzipped: stream and filter to CA and the 24-month window, keep the cache small.
6. Tests: name normalizer, revocation-date window, reinstatement filter, GOVBANK exemption, no regression on existing markets' hot counts.
7. No UI work.
