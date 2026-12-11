# Review: docs/drafts/liens-la-county.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up for the LAHD foreclosure registry (losangel_ca, Socrata 5nzp-isg9) only. The other lien rows are correctly marked unavailable (no free recorder or fee-lien feed).
Build notes:
1. Signal foreclosure_registry, weight 30 per spec; keep optional true. Ship tag_only true if any doubt about registry currency (about 10-week lag, some already sold).
2. Parcel join by apn to AIN. Do not store lender contact or any owner data beyond the public parcel-level fact; card copy must not name individuals.
3. Terms: no dataset license, same data.lacity.org terms as the shipped blight_311 and eviction_notice (robots Crawl-delay 1, no /resource/ disallow). Pace 1 s, no app token or account. Deaven FYI only.
4. Calendar-year dataset: handle the 2027 id rollover with a catalog lookup and a test.
5. Add foreclosure_registry to score.KEEP only after confirming it does not change existing LA hot counts.
6. Tests per the draft's section 7, plus a rollover test.
7. THUMBS DOWN on the UI part: do not touch ui.sigs, ui.prefc or ui.sources until the UI pause is lifted (UI is paused by Deaven).
