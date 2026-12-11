# Review: docs/drafts/liens-orange-county.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up, but ship tag_only true (orangeco_ca tax-map delinquent flag).
Build notes:
1. Free ArcGIS layer, no key. License and terms are unverified, same as the existing OC pilot layers already on main; no CAPTCHA surface is touched. Do NOT automate taxbill.octreasurer.gov (CAPTCHA/session gate).
2. The 10-APN manual currency check in the draft needs a human. Until Deaven or someone confirms 8 of 10, keep tag_only true and weight 30 only if tag_only is honored by the scorer (it is on main as of a45c985). Do not make it hot by itself.
3. Do not double count with oc_tax_notice (45) without checking the combined score does not push previously cold parcels to hot unintentionally; hot count must not rise unexpectedly in the regression run.
4. Tests: 56-pilot-parcel regression from the draft, where-clause smoke test, no existing OC counts change.
5. Recorder/grantor-grantee automation stays walled (paid/terms); not part of this build.
6. No UI work.
