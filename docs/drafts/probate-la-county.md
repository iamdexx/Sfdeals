# Spec: Probate / estate index — Los Angeles County

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **BLOCKED** as a court feed. Plus a structural problem: LA parcels carry no owner names, so even a free probate index could not be joined. Live signal today: obituaries (already built, see below). Draft 2026-12-11.

## 1. Source and query example

- LASC probate case summary uses the same paid name search as civil: https://www.lacourt.ca.gov/casesummary/v2web3/ — $4.75 per name search, credit card required. No list-by-date, no petition feed. Query example: manual only.
- Probate notices appear in newspapers of general circulation (legal notices). Aggregator `https://www.capublicnotice.com` (CNPA Services) lists them. Its User Agreement says "No part of this Website or any content on it may be used without the prior written authorization of CSI" and search is free. That wording does not allow reuse without written permission, so **not usable** without asking CSI.

## 2. Fields

Case number, decedent name, petitioner/representative, filing date, hearing date/dept, case type (decedent estate, trust). No APN or situs address in the index.

## 3. Parsing approach

None offered: paid/blocked. Name-only index; join would need owner names. LA parcel layer (`losangel_ca`) has `no_owner: true`; the obituary pipeline documents "0 owners we can match" for LA.

## 4. Sample record

None (paywalled, no lawful sample). Not invented.

## 5. Restrictions

Paid per search; family/guardianship/conservatorship files are not remotely accessible (CRC 2.503(c)); bulk indexes only by court distribution (2.503(g)). No account was created.

## 6. Coverage

`losangel_ca`. Related existing signal on branch `feat/obituary-signal`: `deceased` (weight 35) and `deceased_possible` (10) from Echovita obituaries; LA has 2,609 obituaries in the first 90-day window but 0 matchable owners. A free owner-name source would light it up; **that, not a probate index, is the missing piece.**

## 7. Signal and weight

`probate_open` (open decedent-estate petition on the owner) suggested 30. Not buildable now.

## 8. Row schema and config

`{sig:"probate_open", weight:30, tag:"", addr:<situs from petition if any>, case, date, decedent_name_hash}`. No config block: no source. Note for CE/Code Engineer: existing `derived` "ESTATE OF" rules in about 20 other configs work only where the parcel layer has owner names; LA and OC do not.

## Unverified

Whether LASC or CNPA would grant a data license (not asked); LA Assessor owner-name availability (not re-checked in this pass).
