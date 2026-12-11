# Review: docs/drafts/311-orange-county.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up (orangeco_ca, Anaheim code-complaint log plus Irvine case layer).
Build notes:
1. Both entries: tag_only true, optional true, weight 10, relative window via {since:365}. Never hot by itself.
2. Only publish parcel-level facts; do not store complainant names or any contact fields.
3. Terms for Irvine are unverified; the existing irvine_code entry already uses the same service, so same risk profile. No key, no account.
4. Do not touch existing anaheim_code / irvine_code counts; add the live smoke test (returnCountOnly thresholds) and a row-count regression.
5. Other OC cities have no feed: leave as is (a Public Records Act request is a Deaven action, not ours).
6. No UI work.
