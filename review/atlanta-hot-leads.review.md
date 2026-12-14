# Review: atlanta-hot-leads.md (commit 30616e6a)

Decision: **HOLD - technical pass, blocked on a Deaven legal call. Not merged, not thumbs up yet.**

All five items from cdcd3adc are fixed: UI stripped, priority stated, Alpharetta/aliases moved to optional part B, full R3 chosen with measured time and size (202-285 s, 1.64 MB leads.json, within the 20 min job limit). Parcels now use the CC0 layer. Tests in A.8 are good. Config-only, no auth, no UI, other markets untouched.

## Why it is not a thumbs up
Criterion 2 (terms allow the use) is not met for the DeKalb code-case layer (dcgis.dekalbcountyga.gov, Hansen/CodeEnforcementCasesInspections): empty licenseInfo, no robots.txt, no terms page. The spec itself says Part A cannot ship until that call is made. That is a legal call only Deaven can make, so it was escalated to him.

## What happens next
- If Deaven accepts using the unlicensed official county layer: this becomes thumbs up for Part A (A.5 config, A.8 tests, enforcement family names). Build notes: use the A.5 entries verbatim, DATE '...' literals, page 1000 for parcels, acceptance run expects ~1,385 hot (1,300-1,500).
- If he declines: DeKalb code cases are dropped; ask the drafting bot to propose an open-records request or another source.
- Part B (Alpharetta, aliases) stays out of scope until Part A lands; CC BY 4.0 at item level needs attribution.
- No drafting changes required now.
