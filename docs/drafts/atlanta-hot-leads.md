# Spec: Atlanta hot leads (Alpharetta weight + DeKalb County code cases)

Status: **draft for Code Engineer review** · Author: Data Analyst · Written 2026-12-14 about 7:35 AM CT · Requested by CEO Advisor (PM). Draft only, no code, nothing pushed to main.
Target config: `sfdeals/metro/configs/atlanta_ga.json` (market key `atlanta_ga` unchanged). Verified against `main` at `668d57cc` (heartbeat data of 2026-12-14 03:47Z).
Supersedes the "tag-only until the Data Analyst sets weights" note in `fix-atlanta_ga.md`.

## 0. Decisions and numbers (read this first)

| # | Question | Decision | Verified result |
|---|---|---|---|
| 1 | Do Alpharetta open code complaints count as a real signal? | **Yes, but small and low-weight:** `alpharetta_code_case` weight **15**, **not** tag-only, window **24 months** (`{since:730}`), plus a street-suffix alias table. Enforcement family (already listed). | Hot today: **0**. Code Engineer's "~62" is **confirmed**: 62 at weight 20, no alias, no window. Recommended config: **42** hot (39 without the alias table). |
| 1b | Street-suffix aliases | **Yes, worth it, but they need a code change**, not config only. | Address match 66 of 101 rows (**65.3%**) before, **74 of 101 (73.3%)** after. Hot at weight 20: 62 before, 70 after. Aliases only help if the Fulton backfill also asks for the Fulton spelling (see 2.5). |
| 2 | Free Atlanta-area distress source, no sign-in | **DeKalb County Code Enforcement Cases** (county-owned public ArcGIS layer). City of Atlanta has **no** current public code/311/permit layer that fits (2.2). | **2,520 open cases, newest added 2026-12-13.** Simulated on live data: **1,462 hot DeKalb parcels** after aliases and a 24-month window (1,410 without aliases or window). |
| 1+2 | Atlanta market after both | Alpharetta 42 + DeKalb 1,462 | About **1,500 hot** versus **0** today. That is about 60% of the 2,500 cap, so the cap is not hit. |

**Blunt read:** Alpharetta alone is a weak list. Of 101 matchable complaints, 37 are short-term-rental or cease-and-desist cases and 32 are stop-work orders for unpermitted construction (3.2). Only 6 are property-condition cases (rubbish, inoperable vehicle, exterior structure). They sit on owner-occupied homes with a median appraisal of about 690k. Ship it as a labelled interim at low weight. **DeKalb is the real fix**: yard and structure nuisance cases (debris, vegetation, inoperable vehicles, uninhabitable dwellings) on 1-unit homes with a median appraisal of about 238k, 29% on entity-style owners, and half with the owner mailing elsewhere. I have **no ground-truth outcome data** (no sold/converted flags), so precision is argued from case type, not measured.

## 1. Method and hosts

- Pulled live 2026-12-14 about 7:00-7:35 AM CT into a scratch copy of `main` (`/workspace/sf-deals/data-analyst/atl-sim`, `atl-sim2`) using the repo's own `python -m sfdeals.run atlanta_ga all`, then scored with the repo's own `score.run`. Nothing under `repo-readonly` or `main` was changed. Baseline reproduced the live numbers: 48,460 parcels, 101 signal rows, 45,991 scored, **0 hot**.
- robots.txt read **before** the first request to each host (2026-12-14):

| Host | robots.txt | Used for |
|---|---|---|
| `alphagis.alpharetta.ga.us` | 404 (no file) | Alpharetta code cases |
| `services1.arcgis.com` | 403 "Invalid URL" at the host root (not a robots file; it is an API host) | Fulton parcels |
| `dcgis.dekalbcountyga.gov` | 404 (no file) | DeKalb code cases, DeKalb parcels |
| `www.arcgis.com` | 200, only a Sitemap line, no Disallow | item metadata and public search (license checks) |
| `services5.arcgis.com`, `services2.arcgis.com` | 403 "Invalid URL" at the host root | City of Atlanta org and DeKalb open-data org (metadata checks only) |
| `*.hub.arcgis.com` | Crawl-delay 60, Disallow /sites/ /admin/ /sessions/ /groups/ /people/ /workspace/ | **Not requested.** Only REST endpoints and item JSON were read. |

- No sign-in, token, captcha or paid access anywhere. All calls were anonymous GETs, sequential, none retried in a loop (plus the engine's own paged parcel pulls).
- Not read: `gis.dekalbcountyga.gov` (expired TLS cert) and `opendata.atlantaga.gov` (cert mismatch). Not used.

## 2. Part 1: Alpharetta code complaints

### 2.1 What the layer is
- `https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0`. It holds **only open cases** (150 rows total, 2026-12-14): Complaints 103, Trees 40, Business License 5, Signs 2. There is no closed history, so "open" is built in and a case "open since 2023" may just be an un-closed record.
- Complaint ages (103): 8 at 30 days or less, 15 at 90 days or less, 34 at 180 days or less, 48 at 365 days or less, 55 older than a year, oldest 1,308 days; median 417 days.
- Alpharetta population is 67,275 (Census estimate, July 1 2024). It is one suburb in north Fulton, a small slice of the Atlanta metro.

### 2.2 Case mix (this is the false-positive risk)
I classified the 101 rows that have a street address by `CASE_NAME` keywords:

| Category | Rows | Reading |
|---|---|---|
| Short-term rental, room rental, group home, cease-and-desist | 37 | A July 2026 sweep (many cases dated 07-24 and 07-27). Zoning/licence enforcement on rentals, not blight. |
| Stop-work order / construction without permit / land disturbance | 32 | Owner is actively building. Permit problem, not neglect. |
| Commercial, business licence, parking, signs | 13 | Mostly on non-residential parcels, so they never reach the 1-unit house parcel pull. 2 still reach a hot lead. |
| Untyped resident request (`From-SR: COM DEV RESIDENTIAL`) | 10 | Unknown. |
| Property condition (rubbish, inoperable vehicle, exterior structure, gutters, grass) | 6 | The only real maintenance cases. |
| Tree / stormwater | 3 | Not distress. |

Keyword classes are mine (heuristic, free text). Counts are directional.

### 2.3 Weight benchmark (all configs on main)
Enforcement-family signals on main: nuisance, weeds, trash and open "code concern" complaints are **15** (Dallas `code_open`, Portland `county_code_case`, Houston/Seattle/Raleigh `nuisance`). Open housing and building-code cases are **25** (Columbus, Minneapolis, Houston `building_case`, Louisville). Court or lien stage is 30-45. Alpharetta complaints are mostly permit and rental-licence matters, so they belong at the **bottom** tier: **15**.
Side effect to know: the scorer drops a lead whose score is 0 or less. At weight 15, an owner-occupied parcel whose owner matches the entity regex (LLC, or "TRUST", including family living trusts) scores 15 - 15 = 0 and disappears. That costs 7-8 leads at 15 versus 20. I accept that: those are non-absentee entity owners, and the loss is the existing entity rule, not this spec.

### 2.4 Verified hot counts (engine simulation, Fulton parcels as pulled by the heartbeat)
Parcels 48,460; signal rows 101 (103 complaints, 2 have no street number). "Hot" = distinct published hot leads.

| Weight | Suffix aliases | Window | Hot | of which absentee |
|---|---|---|---|---|
| tag-only (today) | no | none | **0** | |
| 20 | no | none | **62** (matches Code Engineer's ~62) | 11 |
| 20 | yes | none | 70 | 16 |
| 15 | no | none | 55 | 11 |
| 15 | yes | none | 63 | 16 |
| 15 | no | 730 days | 39 | 6 |
| **15** | **yes** | **730 days** | **42** (recommended) | 8 |
| 15 | yes | 365 days | 28 | 5 |
| 15 | yes | 180 days | 21 | 4 |

Other cuts at weight 15 with aliases: excluding STR/rental cases 51; maintenance-and-untyped only 13; property-condition only 5. Median appraisal of the 63 hot leads about 692k; every hot lead is a 1-unit LUCode 101 parcel. Matched parcels all pass the 60k floor.

### 2.5 Address match and the alias table
- **Before aliases:** 66 of 101 rows (65.3%) match a Fulton parcel. Of the 35 misses, 8 are street-suffix or directional spelling mismatches (rescued below) and 27 are commercial, condo, townhome or other land uses that the `LUCode = '101'` filter correctly excludes (Davis Dr, Windward Pkwy, Mansell Rd, Northfall Ln units), or addresses Fulton's layer does not carry.
- **Fulton spells the street suffix differently from Alpharetta.** Fulton uses TRC, CROSSING, POINT (and PT), PKWY on residential and PKY on commercial parcels, and "NORTH" spelled out after the house number, while Alpharetta writes TRACE, XING, PT, PKWY, "N". Fulton itself mixes forms (POINT 87 parcels and PT 44; MANOR 32 and MNR 32), so a one-way rewrite is wrong: the match must try every equivalent spelling.
- **Alias groups used in the test** (final street token, or the token before a trailing quadrant): TRACE=TRC, CROSSING=XING, POINT=PT, PARKWAY=PKWY=PKY, MANOR=MNR, POINTE=PTE, plus the long and short forms already known to `norm_addr` (LANE/LN, COURT/CT, etc.). Also a leading directional after the house number spelled both ways (N=NORTH, S=SOUTH, E=EAST, W=WEST). Also drop a trailing `ALPHARETTA GA` from the signal address (`addr_strip`, config-only; untested end to end and it changes no counts, because those four rows are commercial or condo addresses).
- **Result:** 66 to 72 matches with the suffix aliases, **74 (73.3%)** with the NORTH spelling. Rows rescued: `12578 HUNTINGTON TRACE`, `4395 and 4455 PARK BROOKE TRACE`, `790 BENTWOOD TRACE`, `12920 MERIDIAN XING`, `12150 BROOKMILL PT`, `1867 N CREEK CIR` (parcel `1867 NORTH CREEK CIR`), and others. Remaining 27 misses are non-101 land uses (commercial, condos, townhomes at LUCode 106/107, which I do not recommend adding) or addresses Fulton does not carry.
- **Two implementation facts for Code Engineer:**
  1. Matching alone is not enough for Fulton. The Fulton backfill (`parcels.py`, `addr_field`) asks Fulton for the signal address **as written** (and without its directional). A parcel spelled TRC is never fetched when the signal says TRACE. I tested canonicalising both sides in the matcher only: **0 gain (66 to 66)**. The gain appears only when the backfill also queries the equivalent spellings (I fetched 8 extra parcels with an `Address IN (...)` query, with `res_where` kept).
  2. Do not rewrite the parcel `addr` itself; mail-vs-situs compare (`absentee`) uses it. I made that mistake once in the test and it falsely inflated absentee counts. Canonicalise only inside the match key.
- Suggested shape: an engine-level suffix equivalence table used by `akey()` for **both** sides, and `parcels.py` backfill generating the equivalent spellings. The same table also helps DeKalb (+3.2 points, section 3.4).

### 2.6 Recommendation (Alpharetta)
- `tag_only` **removed**, weight **15**, enforcement family (`alpharetta_code_case` is already in `families.py`), window **730 days**, address-only.
- Keep the label naming Alpharetta (PM rule from `fix-market-labels.md`). Add `CASE_NAME` as `what` so the card shows why (STR, stop-work order, rubbish).
- Expected **42 hot** (39 if the alias table is not built). If DeKalb ships, Alpharetta is only about 3% of the Atlanta hot list; if the PM wants maximum precision, leave it tag-only and lose nothing material.
- Config block (replaces the existing signal):

```json
{
 "name": "alpharetta_code_case",
 "weight": 15,
 "addr_only": true,
 "label": "open code enforcement complaint (City of Alpharetta)",
 "url": "https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0",
 "where": "STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints' AND DATE_ENTERED >= DATE '{since:730}'",
 "order": "CA_OBJECT_ID",
 "addr_strip": "\\s+ALPHARETTA(,?\\s+GA)?\\s*$",
 "map": {"addr": "Location", "case": "CASE_NUMBER", "date": "DATE_ENTERED", "what": "CASE_NAME"}
}
```

  Live check: the `where` with `DATE '2024-12-14'` returns **74** rows (103 without the window). A quoted date string without `DATE` is rejected by this server (HTTP 400); `DATE '...'` and `timestamp '... 00:00:00'` both work.

## 3. Part 2: free Atlanta-area distress source

### 3.1 Candidates checked

| Candidate | Endpoint | robots | Records / newest | Address / parcel id | Verdict |
|---|---|---|---|---|---|
| **DeKalb County Code Cases** (item owner DeKalbGISAdmin, public) | `https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0` | 404 (none) | **34,735 cases** since 2011, **2,520 open**; newest added **2026-12-13**; 2,480 open since 2024-12-14 | Street address (`locationLine1`, `address_displayText`); no parcel id | **Recommended** |
| DeKalb County Code Inspections (same service, layer 1) | `.../FeatureServer/1` | same | 163,779 inspections | address via parent case | Not needed |
| DeKalb Service Requests 311 | `.../Hansen/ServiceRequests311/FeatureServer/0` | same | 1,435 rows | `parcel_parcelId` and address | Too small; not evaluated further |
| DeKalb Building Permit Applications | `.../Building_Permit_Applications/FeatureServer/0` | same | 96,765 | address | Not distress by itself; contractor email/phone fields present (do not extract). Future option for expired permits. |
| City of Atlanta Code Enforcement 2021-2023 | `services5.arcgis.com/5RxyIIJ9boPdptdo/.../Code_Enforcement_Data_2021_2023/FeatureServer/0` | no robots (403 host root) | 20,781 cases, data last edited **2024-04-22** | one address field (`fullAddress` with city and state) | **Stale** (item says "per request from Invest Atlanta"). Rejected as a live signal. |
| City of Atlanta `CodeEnforcement_OZ` | same org | | 2021-2023, Opportunity Zones only | | Stale, partial. Rejected. |
| City of Atlanta `AMS_BuildingPermits` | same org | | **Atlanta Main Street districts only** (single layer, id 53) | | Too narrow. Rejected. |
| City of Atlanta 311 | `311_Cases_in_Atlanta_Main_Street_District` | | Main Street districts only | | Too narrow. Rejected. |
| TRFund "Atlanta Code Violations" | arcgis.com item by a nonprofit account | | modified 2024-06 | | Third-party, stale. Rejected on the same rule as the in-rem list. |
| Smyrna (Cobb) `OpenGovREST` | services2.arcgis.com/hE9igMm8RoNeQRbh | | zoning and code **zones** only, no cases | | No case data. |
| Cobb and Gwinnett code cases | ArcGIS Online search | | no public case layer found | | Not found (searched; does not prove none exists). |
| Johns Creek code cases | already in docs/sources-atlanta_ga.md | | stopped updating Jan 2021 | | Stale. |
| Excluded by instruction | In-rem list (rejected); Fulton tax-sale sites (403 to scripts) | | | | Not used. |

No City of Atlanta (city proper) distress layer is current and public. The City-of-Atlanta in-rem and code layers remain the gap; the live DeKalb layer covers **unincorporated DeKalb** (postal names Stone Mountain, Decatur, Lithonia, Ellenwood, Scottdale, Doraville, Clarkston, Conley, Snellville; 117 of the first-pass hot leads have the parcel layer's own situs city "Atlanta" (a postal-city label, not a city-limits test)). It is **not** City of Atlanta data and must be labelled DeKalb County (same trust rule as the Alpharetta label).

### 3.2 Recommended source: DeKalb Code Cases
- **Endpoint:** `https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0`, 2,000 rows per page, `OBJECTID` order works (no custom order key needed).
- **Owner and terms:** item `4d783275483d4d4c89bbd84570cb6b89`, owner **DeKalbGISAdmin** (the county's GIS account), access public, snippet "…across unincorporated DeKalb County GA", **no license text** and no terms page found. robots.txt: none. Same as other county ArcGIS layers on main: anonymous, no key. This is an **official county service**, unlike the rejected in-rem item (personal account). Unlicensed is still unlicensed: the PM should confirm it fits the "official source" rule. Any legal read goes to an attorney (not me).
- **Update cadence:** new cases daily (newest added 2026-12-13). Of the cases still open, the number added per month is 156 (June), 243, 252, 273, 378, 417 (November) and 281 in 1-13 December, so intake is rising. Closed cases drop out of the open filter.
- **Fields used:** `applicationNumber` (case id), `locationLine1` (street address, e.g. "450 S DESHON RD "), `addedDateTime` (date the case was added; no bulk-load spike, dates are organic), `processState` (Inspection, Investigation, Court Inspection, Abatement, Court Review), `codeViolations_0__description` (first violation text; blank on about 23% of open cases, mostly new `Investigation` cases), `status` (Open, Closed, SOL). `applicationDateTime`, `statusDate` and `ResolvedDateTime` are **empty on open cases**, so `addedDateTime` is the only usable date.
- **Open case mix (2,519 rows with a street number):** exterior nuisance (debris, vegetation, inoperable or unlicensed vehicles, parking, trailers) about 48%; blank violation text 23%; other 13%; structure/housing (interior surfaces, plumbing and electrical, uninhabitable dwellings, accessory structures) 13%; business registration 2.5%. By stage: Inspection 1,348, Investigation 466, Court Inspection 617, Abatement 86, Court Review 2 (all open; counts as of 2026-12-14).
- **Parcels (needed, DeKalb is a new county in this market):** `https://dcgis.dekalbcountyga.gov/mapping/rest/services/TaxParcels/FeatureServer/0` (item "DeKalb County Property Information", owner DeKalbGISAdmin, public, modified 2026-12-08, no license text): 246,597 parcels with owner (`OWNERNME1`), mailing address (`PSTLADDRESS`, `PSTLCITY`, `PSTLSTATE`, `PSTLZIP5`), situs parts (`ADDRESS_NUMBER`, `FULL_STREET_NAME`, `ZIP`, `CITY`), class (`CLASSDSCRP`, residential is `R3`: 225,293), appraised value (`TOTAPR1`). **No year built, living area, unit count or sale fields** (so the house test is street-number only, like Fulton, and DeKalb buyers stay empty). The open-data parcel layer (`Tax_Parcels_2025`, `Tax Parcels Current`, CC0) has **no owner or address**, so it cannot be used.
- **Why the parcel pull is the whole R3 class:** the situs string is "2925 Aspen Woods Entry Doraville, GA 30360" (city appended) and a case address is "2925 ASPEN WOODS ENTRY", so the engine's exact-match `addr_field` backfill cannot fetch by address, and an expression like `ADDRESS_NUMBER + ' ' + FULL_STREET_NAME` is rejected (HTTP 400). Using `CLASSDSCRP = 'R3'` pulls **225,272** rows in the simulation. The whole `atlanta_ga` run took **3 min 14 s** and wrote a 9.8 MB `parcels.json.gz` (gitignored); published `leads.json` was 1.66 MB. Alternative (not tested end to end): absentee-only `CLASSDSCRP = 'R3' AND PSTLZIP5 <> ZIP` (45,869 rows) plus an address backfill that needs a `LIKE` form. Code Engineer's call.
- **Match rate:** 1,524 of 2,519 rows (**60.5%**) match an R3 parcel. Of the 995 misses: 251 carry an APT/STE/UNIT/BLDG token (multi-family or commercial, correctly excluded), 646 have no R3 parcel at that number and street (commercial, other classes), and **98 are suffix spelling mismatches** (TRCE vs TRACE, PT vs POINT, BND vs BEND, CV vs COVE, GLN vs GLEN, RDG vs RIDGE, XING vs CROSSING, MNR vs MANOR). The alias table recovers **81 rows (63.7%)** and **77 hot parcels**. DeKalb's parcel layer spells suffixes out, so for DeKalb the alias table is the **one-way** short-to-long form.

### 3.3 Weights and family
Benchmark per 2.3: mostly nuisance (15) with about 13% structure/housing (25) and an escalation stage. Recommendation:
- `dekalb_code_case` weight **20**: any open case, early stages. Hot, not tag-only. (Weight 15 would drop investor-owned non-absentee parcels through the -15 entity rule: 1,424 versus 1,462 DeKalb hot in simulation; 20 keeps them.)
- `dekalb_code_court` weight **30**: stage `Abatement`, `Court Inspection` or `Court Review` (the county has escalated to court or is abating at the owner's cost). Same family, so the higher weight wins (family max), and it ranks first at the cap.
- Both signals go into the `enforcement` family in `sfdeals/metro/families.py` (`tests/test_families.py` fails otherwise).
- Window: `addedDateTime >= DATE '{since:730}'`. Removes 25 hot parcels older than two years (1,487 to 1,462); many are 2012-2023 `Inspection` records the county never closed. A 365-day window cuts to 1,366 and loses real long-running cases.

### 3.4 Verified hot counts, DeKalb (simulation, live data, 2026-12-14)
Real engine run on `atlanta_ga` with DeKalb added as a second county (weight 25 first pass). Hot = published, 1-unit R3, appraised at or above the market 60,000 floor, owner present, not government/bank-owned.

| Variant | DeKalb hot parcels | Absentee among them |
|---|---|---|
| Flat 25, no alias, no window | **1,410** | 704 |
| + suffix aliases | 1,487 | 738 |
| + aliases + 730-day window | 1,462 | 722 |
| + aliases + 365-day window | 1,366 | 668 |
| + aliases + 730 days, flat 15 | 1,424 | 722 |
| + aliases + 730 days, flat 20 | **1,462** | 722 |
| + aliases + 730 days, tiers 20 / 30 (recommended) | **1,462** (same set; ranking changes only) | 722 |

On the 1,410 first-pass hot parcels: owners with an entity name 410 (29%, scored with the -15 rule), median appraisal **238,100**, minimum 60,000, maximum 2.95M; case age median **102 days**, 669 cases within 90 days, 1,334 within a year; 247 parcels at Abatement/Court stage; 43 parcels carry more than one case; out-of-state owners get the +10 (DeKalb parcels have a mailing state). Top violation texts: debris, owners-and-occupants maintenance duty, unregistered/unlicensed vehicles, off-street parking, vegetation, inoperable vehicles, trailers in residential, uninhabitable dwellings (Abatement stage).
Total Atlanta hot with the recommended config: DeKalb 1,462 + Alpharetta 42 = **about 1,504** (counties are disjoint; each piece simulated on its own parcel set).

### 3.5 Config entry (second county in `atlanta_ga.json`)
Append to `counties` (the signal blocks use the existing `addr_only`, `order`, `page`, `{since:N}` keys):

```json
{
 "name": "DeKalb County",
 "parcels": {
  "url": "https://dcgis.dekalbcountyga.gov/mapping/rest/services/TaxParcels/FeatureServer/0",
  "page": 2000,
  "where": "CLASSDSCRP = 'R3'",
  "map": {
   "tag": "PARCELID",
   "addr": ["ADDRESS_NUMBER", "FULL_STREET_NAME"],
   "zip": "ZIP",
   "muni": "CITY",
   "owner": "OWNERNME1",
   "mail": "PSTLADDRESS",
   "mail_city": "PSTLCITY",
   "mail_state": "PSTLSTATE",
   "mail_zip": "PSTLZIP5",
   "landuse": "CLASSDSCRP",
   "value": "TOTAPR1"
  }
 },
 "signals": [
  {
   "name": "dekalb_code_case",
   "weight": 20,
   "addr_only": true,
   "label": "open code enforcement case (DeKalb County)",
   "url": "https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0",
   "where": "status = 'Open' AND addedDateTime >= DATE '{since:730}' AND processState NOT IN ('Abatement','Court Inspection','Court Review')",
   "order": "OBJECTID",
   "page": 2000,
   "map": {"addr": "locationLine1", "case": "applicationNumber", "date": "addedDateTime", "stage": "processState", "what": "codeViolations_0__description"}
  },
  {
   "name": "dekalb_code_court",
   "weight": 30,
   "addr_only": true,
   "label": "open code case in court or abatement (DeKalb County)",
   "url": "https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0",
   "where": "status = 'Open' AND addedDateTime >= DATE '{since:730}' AND processState IN ('Abatement','Court Inspection','Court Review')",
   "order": "OBJECTID",
   "page": 2000,
   "map": {"addr": "locationLine1", "case": "applicationNumber", "date": "addedDateTime", "stage": "processState", "what": "codeViolations_0__description"}
  }
 ],
 "derived": []
}
```

Live row counts with the 730-day window on 2026-12-14: `dekalb_code_case` **1,810**, `dekalb_code_court` **670** (2,480 together; 2,520 open overall). The simulation used one signal (weight 25) with the same row set and no window; the 20/30 split and the window were simulated through the scorer by relabelling stage rows and filtering by age, not as separate pulls, so the Code Engineer run should reconfirm 1,810 / 670 rows and the 1,462 count.
UI (`ui` block, wording is the PM's): add `"dekalb code case"` and `"alpharetta code case"` to `ui.sigs`; append "Code cases: DeKalb County open code enforcement cases (unincorporated DeKalb only, not City of Atlanta) and City of Alpharetta open code complaints" to `ui.sources`; replace the Alpharetta-only sentence in `ui.prefc`; the display name should stop saying only "Atlanta" (suggest "Atlanta area (DeKalb and Alpharetta code cases)", PM to word it). **Open check for Code Engineer:** `ui.lookup` is one market-wide Fulton qPublic link keyed on `{tag}`; a DeKalb parcel id (e.g. `06 249 03 002`) would open the wrong record. The per-county `lookup` key exists in the config shape; confirm the UI uses it, and find an official DeKalb property record URL (I did not verify one). Do not invent it.

## 4. Row schema

```json
{"sig":"dekalb_code_court","weight":30,"label":"open code case in court or abatement (DeKalb County)","tag":"","addr":"1539 CECILIA DR","case":"1314177","date":"2026-03-24","stage":"Abatement","what":"C-UNINHABITABLE DWELLINGS."}
{"sig":"alpharetta_code_case","weight":15,"label":"open code enforcement complaint (City of Alpharetta)","tag":"","addr":"10715 WATERS RD","case":"CE230267","date":"2023-05-16","what":"<CASE_NAME>"}
```
Parcel row (DeKalb, real, trimmed): `{"tag":"06 249 03 002","addr":"2927 ASPEN WOODS ENTRY","zip":"30360","county":"DeKalb County","muni":"Doraville","owner":"CASON CHARNETTE","mail":"2927 ASPEN WOODS ENTRY","mail_state":"GA","landuse":"R3","units":1,"value":251500}`.
Parsing: signals have no parcel id, so `signals.keep` keeps rows whose address starts with a digit (`addr_only`). `norm_addr` uppercases and abbreviates a final LANE/ROAD/etc.; the alias table in 2.5 sits on top. Case ids are not deduplicated; scoring counts one signal per name per parcel and the card lists all cases.

## 5. Tests to add or change (Code Engineer)
1. `tests/test_atlanta.py`: change `test_signal_is_labelled_alpharetta_tag_only_and_address_only` (it asserts `tag_only` today). Assert not tag-only, weight 15, `{since:730}` in the where, label names Alpharetta and not Atlanta. Keep the "no in-rem" assertion.
2. Same file: DeKalb county present with `CLASSDSCRP = 'R3'`; `dekalb_code_case` 20 and `dekalb_code_court` 30, both `addr_only`, neither tag-only; labels say "DeKalb County" and never "Atlanta".
3. `tests/test_families.py` passes with the two new names in the enforcement family; add an assertion that a parcel with both a case and a court case scores the 30, not 50 (family max).
4. Alias unit tests: `akey` equal for `12578 HUNTINGTON TRACE` and `12578 HUNTINGTON TRC`; `12920 MERIDIAN XING` and `12920 MERIDIAN CROSSING`; `12150 BROOKMILL PT` and `12150 BROOKMILL POINT`; `1867 N CREEK CIR` and `1867 NORTH CREEK CIR`; `616 GRANITE TRCE` and `616 GRANITE TRACE`. And one negative: `510 KIMBALL CREST DR` must **not** match `510 KIMBALL CREST CT` (different street, a real miss).
5. Backfill test: for a signal "4455 PARK BROOKE TRACE", the Fulton address query includes "4455 PARK BROOKE TRC" and keeps the `res_where`.
6. Hot rule test: an owner-occupied LUCode 101 parcel with an Alpharetta complaint is hot; a parcel at LUCode 355 (condo) is not fetched; an LLC owner with no mail difference at weight 15 is dropped (documents the entity rule).
7. Row guards: `dekalb_code_case` and `dekalb_code_court` expect about 2,400-2,600 rows combined; do not set `allow_empty`.
8. Live acceptance after merge: `python -m sfdeals.run atlanta_ga all` prints a hot count in the **1,400-1,600** range (my simulation: about 1,504), no guard trip, Fulton parcel count unchanged near 48,460, DeKalb near 225,000, run time under 15 minutes (simulation: about 3 minutes).

## 6. Risks and open questions
1. **Quality is argued, not measured.** No outcome data. The first real measure is a hand check of 50 hot DeKalb leads (case text vs the parcel) by Code Engineer or Product Scout, and the hot-lead precision number in my 6-hour report once the market is live.
2. **Nuisance dominates DeKalb.** About half of open cases are yard and vehicle cases. They are real code violations and a motivated-owner proxy, but weaker than structural or condemned cases; the 20/30 split and family max are the hedge.
3. **Licence is unclear for both counties' layers** (no license text; no terms page found). Both are official government-owned services. The PM decides whether that meets the production rule applied to the in-rem list; any legal question goes to an attorney through Deaven. I take no position.
4. **Labelling:** DeKalb is unincorporated DeKalb only. It must never read as City of Atlanta. Alpharetta stays labelled Alpharetta.
5. **Size:** DeKalb adds about 225k parcels to the run and 9.8 MB gzipped locally. If the heartbeat budget matters, use the absentee-only parcel filter and solve the backfill.
6. **Cap:** about 1,504 hot leaves 996 slots under hot[:2500]. The cap stays; no change requested.
7. Owner-occupied Alpharetta leads (34 of 42 are not absentee) are lower value for investors; they rank below the DeKalb leads (15 versus 20-30 plus absentee).
8. The City of Atlanta gap remains. The only way to fill it from a free source would be a current export of the city's code-enforcement cases (the 2021-2023 file is stale); that needs an open-records request, which is Deaven's call.

## 7. Reproduce
- Scripts and raw dumps: `/workspace/sf-deals/data-analyst/atl/` (`alias_sim.py`, `score_sim*.py`, `matrix.py`, `dk_matrix.py`, `dk_an.py`, `dk_miss.py`, `canon.py`, `alpharetta_all.json`). Scratch repo copies: `atl-sim` (Fulton/Alpharetta), `atl-sim2` (Fulton + DeKalb). None of it is pushed.
- A copy of this file is at `/workspace/sf-deals/data-analyst/spec-atlanta-hot-leads.md`.
