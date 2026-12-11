# Spec: IRS automatic revocation of tax exemption (church / nonprofit owners)

- **Source slug:** `irs-exempt-org-revocations`
- **Markets:** all markets whose parcel layer publishes owner names (not LA, SB, SD; see audit §1)
- **Audit row:** #8, church/nonprofit tax-exemption expirations ("IRS EO BMF and revocation lists are free bulk files, name and address only, with no APN").
- **Drafted:** 2026-12-11 by Sourcing Agent. Public bulk files only, no account.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| Auto-revocation list (primary) | `https://apps.irs.gov/pub/epostcard/data-download-revocation.zip` | 200 (47.7 MB zip → 148.6 MB pipe-delimited txt, `Last-Modified: Tue, 08 Dec 2026 10:24:22 GMT`) | 2026-12-11 ~11:14 UTC |
| EO Business Master File, per state (secondary, for EIN→address and current status) | `https://www.irs.gov/pub/irs-soi/eo_<st>.csv` e.g. `eo_ca.csv` | 200 (`Last-Modified: Mon, 07 Dec 2026 05:12:07 GMT`, 205,183 CA rows) | 2026-12-11 |
| Doc page | `https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads` | 200 | 2026-12-11 |
| BMF doc page | `https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf` | 200 | 2026-12-11 |

## 2. Format and pagination
No pagination: full-file download.
- Revocation txt: pipe-delimited, no header, first 2 lines blank, latin-1 safe. 1,249,225 rows. Columns (by position):
  `EIN | Legal Name | DBA | Street | City | State | ZIP | Country | Subsection | Revocation Date (DD-MON-YYYY) | Revocation Posting Date | Reinstatement Date`
- BMF csv: header row `EIN,NAME,ICO,STREET,CITY,STATE,ZIP,GROUP,SUBSECTION,...,STATUS,...,NTEE_CD,SORT_NAME`.
- Download once a month, unzip, filter to revocation date ≥ today−24 months and Reinstatement Date empty. Revocations dated 2025+: 100,945 nationally; CA 10,973; TX 8,963; NY 5,064; PA 3,167.

## 3. Field mapping to parcel / APN
**No APN. No parcel id of any kind.** Join is two-key, both must agree:
1. **Owner name:** normalized `Legal Name` (and `DBA`) vs parcel `owner` — upper-case, strip punctuation, collapse `INCORPORATED→INC`, `CORPORATION→CORP`, drop `THE`. Exact match after normalization only; no fuzzy matching (false matches between similarly named churches are likely).
2. **Location:** parcel situs city or owner mailing address = revocation `City` + 5-digit `ZIP`, or revocation `Street` = parcel `mail` (via `norm_addr`).

Output `tag` = the matched parcel's tag. Expect a small hit count per metro.

**Blocker in current code:** `sfdeals/util.py` `GOVBANK` regex includes `CHURCH` and `SCHOOL`, and `score.run()` drops every parcel whose owner matches `GOVBANK` before scoring. So a revoked **church** can never reach the lead list today; only owners like `... FOUNDATION INC` / `... MINISTRIES` (which hit `ENTITY`, −15) can. Code Engineer must exempt parcels carrying this signal from the GOVBANK drop, or this source yields ~0 church leads. Also note: churches are not required to file Form 990, so most church owners never appear on the auto-revocation list — the list is mostly small charities, foundations and associations.

## 4. Update cadence
IRS doc page: "The data set files are updated monthly." Observed Last-Modified 2026-12-08 (revocation) and 2026-12-07 (BMF). Pull monthly; a run-every-2-hours heartbeat should cache the file and re-download only when `Last-Modified` changes (`If-Modified-Since`).

## 5. Terms of use / license
U.S. federal government work, not subject to copyright (17 U.S.C. §105; `https://www.usa.gov/government-works`: works of the U.S. government are "not subject to copyright protection in the United States"). The IRS publishes these files specifically for public download.
**Redistribution concern:** none for the data. Caution on use: a revocation is a federal tax-status fact, not evidence the organization owes property tax or intends to sell; label it accordingly. Organization names are not personal names; skip any row whose name looks like an individual (rare, e.g. sole trusts).

## 6. Rate limits
Static files on irs.gov / apps.irs.gov; no documented limit. One 48 MB download + up to ~56 state CSVs per month. Observed: 3 downloads today, all 200.

## 7. Sample record (live file, 2026-12-08 release)
```
992479042|LIBERATE OUR ELDERS SUPPORT SERVICES||2357 E 20TH ST|OAKLAND|CA|94601-1108|US|03|15-SEP-2026|08-DEC-2026|
```
(EIN, legal name, DBA blank, street, city, state, ZIP, country, subsection 501(c)(3), revoked 2026-09-15, posted 2026-12-08, not reinstated.)

## 8. Distress signal and score weight
Signal `exempt_revoked`, label "nonprofit owner lost federal tax exemption (IRS auto-revocation, last 2 years)". **Weight 15.**
Why: an organization that stopped filing for 3 straight years is usually defunct or winding down, so its property may be idle or headed for sale — but the signal is indirect (federal income-tax status, not property-tax or condition), so it sits with the soft tier (`quitclaim` 15, `life_estate` 15, `nuisance` 15) rather than with tax-delinquency (30–45). It also becomes a real lever if the county later drops the property-tax exemption, which would show up separately as tax delinquency.
Recommend `tag_only: true` until the GOVBANK exemption above is in place and a hit list has been eyeballed.
