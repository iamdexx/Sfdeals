# Review: docs/drafts/permits-orange-county.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up (orangeco_ca, City of Anaheim Accela permits, expired/revoked).
Build notes:
1. Weight 20 per spec, but tag_only true and optional true until a hit list is checked; skip the permit_expired_after_case variant for now.
2. License is CC BY-style: add the attribution in the sources string only, no UI work.
3. Relative window via {since:N}. Parcel join by APN tag with the Anaheim addr_strip.
4. Tests: sample row to tag 253-203-01, no regression on anaheim_code.
