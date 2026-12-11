# Spec: California Census Day school enrollment (area-level decline modifier)

- **Source slug:** `ca-school-enrollment`
- **Markets:** all CA markets (`losangel_ca`, `orangeco_ca`, `sandiego_ca`, `sanberna_ca`, `riversid_ca`, `ventura_ca`, `imperial_ca`, `fresno_ca`, `sacramen_ca`, `sanjose_ca`, `sanfranc_ca`)
- **Audit row:** #15, school enrollment by zone ("Data is public but aggregate and not parcel-level. A weak signal.")
- **Drafted:** 2026-12-11 by Sourcing Agent. Public bulk file, no account.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| 2025-26 Census Day enrollment (newest) | `https://www3.cde.ca.gov/demo-downloads/census/cdenroll2526.txt` | 200 | 2026-12-11 ~11:24 UTC |
| 2024-25 (prior year, for the delta) | `https://www3.cde.ca.gov/demo-downloads/census/cdenroll2425.txt` | 200 (32 MB, 269,159 lines) | 2026-12-11 |
| File index page | `https://www.cde.ca.gov/ds/ad/filesenrcensus.asp` | 200 | 2026-12-11 |
| School directory (CDS code → address/ZIP) | `https://www.cde.ca.gov/schooldirectory/report?rid=dl1&tp=txt` (302 → `https://sd.cde.ca.gov/schooldirectory/report?rid=dl1&tp=txt`, 200, 8.8 MB tab-delimited with `CDSCode`, `Street`, `City`, `Zip`) | 302 → 200 | 2026-12-11 |

Note: a `HEAD` request to the `www3` file returned `303`; a plain `GET` returns 200 with the file. Use GET.

## 2. Format and pagination
Tab-delimited text, CRLF, header row, one file per school year; no pagination. Columns:
`AcademicYear AggregateLevel CountyCode DistrictCode SchoolCode CountyName DistrictName SchoolName Charter ReportingCategory TOTAL_ENR GR_TK GR_KN GR_01 ... GR_12`
- `AggregateLevel`: `T` state, `C` county, `D` district, `S` school.
- `ReportingCategory='TA'` = total all students (use only this row per school).

## 3. Field mapping to parcel / APN
**Not parcel-level.** No APN, no attendance-zone geometry statewide. Proposed join:
1. CDS code = `CountyCode`+`DistrictCode`+`SchoolCode` (2+5+7 digits, keep leading zeros) → school directory → school street ZIP.
2. Aggregate elementary schools (`GR_TK..GR_05` > 0, `Charter='N'`) by ZIP: `enr_2526`, `enr_2425`, `pct_change`.
3. Apply to every parcel whose situs ZIP (`zip`) matches.
Better join if Code Engineer wants it later: district boundaries (`DistrictCode`) from CDE/Census TIGER unified school districts, spatially joined to parcels — still not parcel-level.

## 4. Update cadence
Annual. Census Day is the first Wednesday in October; CDE posts the file the following spring (the 2025-26 file is already posted). One pull per year; cache the file.

## 5. Terms of use / license
CDE "Conditions of Use" (`https://www.cde.ca.gov/re/di/ws/conditionsofuse.asp`, dated October 9, 2003) is a privacy/disclaimer notice: "By visiting this Web site, you are accepting the policies and practices described in this notice." It covers personal information, indemnification, limitation of liability and disclaimer of endorsement; it does not state an open license or a redistribution restriction for the data files. The files are public records of a California state agency.
**Redistribution concern:** low, but there is no explicit license — publish only derived ZIP-level percentages, not the raw file, and attribute "California Department of Education, Census Day Enrollment". The files are already aggregated and suppress nothing personal at school level.

## 6. Rate limits
None documented. The site runs a bot-protection layer (the HTML index page loads a challenge script). Plain `curl` GETs of the data files worked today (4 requests, all 200). Download each year's file at most once and cache it.

## 7. Sample record (live 2025-26 file, school-level total row)
```
AcademicYear=2025-26  AggregateLevel=S  CountyCode=01  DistrictCode=61259  SchoolCode=0100792
CountyName=Alameda  DistrictName=Oakland Unified  SchoolName=Think College Now Elementary
Charter=N  ReportingCategory=TA  TOTAL_ENR=263  GR_TK=17 GR_KN=32 GR_01=46 GR_02=28 GR_03=36 GR_04=48 GR_05=56
```
No personal data in the file.

## 8. Distress signal and score weight
Tag `school_decline`, label "local elementary enrollment down 5%+ year over year (CDE)". **Weight 3, `tag_only: true`** (shown and ranked, never makes a lead hot).
Why: it is an area signal (families leaving a ZIP), not a fact about the house or owner. The only existing area/descriptive tags in the repo are the San Diego long-held `tag_only` tags at weights 5 and 3; this is weaker than owner tenure, so it takes the bottom of that range. Use it mainly for the UI (ZIP context) and tie-breaking.
