# Spec: Atlanta hot leads, part A DeKalb County code cases (main scope), part B Alpharetta and suffix aliases (optional)

Status: **resubmission for Code Engineer review** (replaces e3eb0adb, thumbs down cdcd3adc) · Author: Data Analyst · Revised 2026-12-14 about 8:10 AM CT · Draft only, no code, nothing on main.
Target config: `sfdeals/metro/configs/atlanta_ga.json` (key `atlanta_ga` unchanged). Checked against `main` at `668d57cc`.

## LEGAL CALLS FOR DEAVEN (facts only, no legal advice)

1. **LEGAL CALL FOR DEAVEN: the DeKalb code-enforcement layer has no published terms/license.** Layer: `https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0` (ArcGIS item `4d783275483d4d4c89bbd84570cb6b89`, https://www.arcgis.com/home/item.html?id=4d783275483d4d4c89bbd84570cb6b89, owner DeKalbGISAdmin, public).
   - `licenseInfo` is empty; `accessInformation` is empty. `dcgis.dekalbcountyga.gov/robots.txt` and `/terms` both return 404 (I checked both; Code Engineer found the same).
   - Not in the open-data hub: a catalog search of `dekalbinsights-dekalbgis.opendata.arcgis.com` for "code enforcement" found only the DeKalb County Permit Tracker (CC-BY-4.0) and Tax Parcels 2025 (custom disclaimer). I did not find the code-cases layer in the hub, so I cannot tie it to the hub's CC BY 4.0.
   - The county website footer links a Privacy Statement (https://dekalbcountyga.gov/privacy-statement) and the county publishes a "Terms of Use" PDF for its MyAccount portal (https://myaccount.dekalbcountyga.gov/Dekalb-terms-of-use.pdf); I found nothing that covers GIS data.
   - The legal question is whether production use of an unlicensed official county layer is acceptable (this one is official but unlicensed). **Part A cannot ship until that call is made.**
2. **DeKalb parcels: no legal call needed.** Use the county's open-data parcel layer instead of the one behind `dcgis`: `https://services2.arcgis.com/IxVN2oUE9EYLSnPE/arcgis/rest/services/TaxParcelsOD/FeatureServer/0`, item "Tax Parcels Current" `e383e80264c24402b5d5711b671acb56` (https://www.arcgis.com/home/item.html?id=e383e80264c24402b5d5711b671acb56), owner DeKalbGISAdmin, license text **CC0**. It has the same owner, mailing and situs fields (section A.3).
3. **Alpharetta (optional part B): a license exists only at item level; no Terms of Use page.** The publisher's item for this exact endpoint, "Code Enforcement" `bdf41b531e304b968a61fb82b5c5647c` (https://www.arcgis.com/home/item.html?id=bdf41b531e304b968a61fb82b5c5647c, owner alphagis.admin, "cases that are in progress, updated nightly", modified 2025-07-01), carries **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/; attribution required). The city website has a Privacy Policy (https://www.alpharetta.ga.us/154/Privacy-Policy) but I found no website or GIS terms page. Code Engineer found only a "for City business functions, not guaranteed accurate" disclaimer on the city's PDF maps, which is a disclaimer, not a license. Deaven may want to confirm that an item-level CC BY 4.0 is enough; my earlier note that the layer had "no item license" was wrong (I had looked at the service, not the AGOL item).

## 0. Priority and summary

- **Priority (PM, CEO Advisor, 2026-12-14): right after the heartbeat, ahead of the remaining SoCal launch sources.** Reason: `atlanta_ga` is an existing market that publishes 0 hot leads out of 45,991 scored, which hurts conversion now; SoCal sources are new coverage. This is an existing-market fix, not one of the 16 launch sources. Implementation waits for Deaven's call on legal item 1.
- **Part A (main): DeKalb code cases, config only, no engine change.** Simulated on live data: **1,385 hot DeKalb parcels** (0 today). Alpharetta stays tag-only as on main.
- **Parcel filter: full R3 (`CLASSDSCRP = 'R3'`).** Absentee-only keeps 584 of those 1,385 (section A.4).
- **Part B (optional, separate): Alpharetta at weight 15 (+39 hot) and a street-suffix alias table (+77 DeKalb, +3 Alpharetta).** The aliases are an engine change; they are **opt-in for `atlanta_ga` only** and part A does not depend on them.
- No UI work in this spec. No `ui` keys, no display-name change, no lookup change (section A.7).

## 1. Method and hosts

- Live pulls 2026-12-14 (7:00 to 8:05 AM CT) into scratch copies of `main` using the repo's own `python -m sfdeals.run atlanta_ga all` and scorer. Nothing in `repo-readonly` or `main` was changed. Baseline reproduced the live numbers: 48,460 parcels, 101 signals, 45,991 scored, 0 hot.
- robots.txt read **before** the first request to each host:

| Host | robots.txt | Used for |
|---|---|---|
| `dcgis.dekalbcountyga.gov` | 404 (none); `/terms` also 404 | DeKalb code cases (and parcels in my first runs) |
| `services2.arcgis.com` | 403 "Invalid URL" at host root (API host, not a robots file) | DeKalb open-data parcels (CC0 layer) |
| `alphagis.alpharetta.ga.us` | 404 (none) | Alpharetta code cases (part B) |
| `services1.arcgis.com` | 403 "Invalid URL" at host root | Fulton parcels (already on main) |
| `www.arcgis.com` | 200, Sitemap line only, no Disallow | item metadata and license text |
| `dekalbcountyga.gov` | 200; Disallow lists Drupal system paths (/core/, /admin/, /comment/reply/ and similar), nothing covering the pages I read | county privacy statement and the MyAccount terms PDF link |
| `www.alpharetta.ga.us` | 200; no Disallow lines | privacy policy page |
| `dekalbinsights-dekalbgis.opendata.arcgis.com`, `open-alpharetta.opendata.arcgis.com` | 200; Crawl-delay 60; Disallow /sites/ /admin/ /sessions/ /groups/ /people/ /workspace/ | DeKalb data-hub catalog search; nothing under the disallowed paths |

- All calls anonymous, no sign-in, token, captcha or paid access.

## PART A. DeKalb County code cases (main scope)

### A.1 Source
- Endpoint: `https://dcgis.dekalbcountyga.gov/mapping/rest/services/Hansen/CodeEnforcementCasesInspections/FeatureServer/0` ("Code Cases", 2,000 rows per page, `OBJECTID` paging works). Official county service; item snippet: "…across unincorporated DeKalb County GA". Terms: see legal item 1.
- Size and freshness (2026-12-14): **34,735 cases** since 2011, **2,520 open**, newest added **2026-12-13**. Open cases still open by month added: 156 (June), 243, 252, 273, 378, 417 (November), 281 in 1-13 December, so intake is rising.
- With the 730-day window (`addedDateTime >= DATE '2024-12-14'`): **2,480 open = 1,810 case-stage + 670 court-stage** (confirmed live twice; matches Code Engineer's 1,810 / 670). The engine pull gets 1,810 and 669 rows (one has no street number).
- Fields: `applicationNumber` (case id), `locationLine1` (street, e.g. "450 S DESHON RD "), `addedDateTime` (organic dates, no bulk-load spike), `processState` (Inspection, Investigation, Court Inspection, Abatement, Court Review), `codeViolations_0__description` (first violation text; blank on about 23% of open cases, mostly new Investigation cases), `status` (Open, Closed, SOL). `applicationDateTime`, `statusDate`, `ResolvedDateTime` are empty on open cases, so `addedDateTime` is the only date. No parcel id: address-only (`addr_only`).
- Open case mix (2,519 rows with a street number): exterior nuisance (debris, vegetation, inoperable or unlicensed vehicles, parking, trailers) about 48%; blank text 23%; other 13%; structure/housing (interior surfaces, plumbing and electrical, uninhabitable dwellings, accessory structures) 13%; business registration 2.5%. Stages: Inspection 1,348, Investigation 466, Court Inspection 617, Abatement 86, Court Review 2.
- Other candidates checked and rejected (City of Atlanta code enforcement 2021-2023, last edited 2024-04-22; Atlanta permits and 311 only for Main Street districts; Smyrna zones only; Cobb and Gwinnett case layers not found; Johns Creek stopped 2021; TRFund copy third-party and stale) are in appendix C.

### A.2 Weights and family
- `dekalb_code_case` weight **20** (any open case in Inspection or Investigation), hot, not tag-only. `dekalb_code_court` weight **30** (stage Abatement, Court Inspection or Court Review). Both address-only, both in the `enforcement` family (add the two names in `sfdeals/metro/families.py`; `tests/test_families.py` requires it). Family max applies, so a parcel with both scores 30, not 50.
- Why: benchmark on main puts nuisance/weeds/"code concern" at 15 and open housing/building cases at 25; DeKalb is about half nuisance and 13% structural. Weight 15 would drop investor-owned non-absentee parcels (entity rule: 15 - 15 = 0); 20 keeps them. Court or abatement stage is the escalation tier.
- Window `{since:730}`: removes old, never-closed Inspection records (oldest open case is 2012). 365 days would cut real long-running cases.
- Labels (exact text): `open code enforcement case (Unincorporated DeKalb County)` and `open code case in court or abatement (Unincorporated DeKalb County)`. County entry name: `Unincorporated DeKalb County`. No label contains "Atlanta".

### A.3 Parcel layer (CC0 open-data copy)
- `https://services2.arcgis.com/IxVN2oUE9EYLSnPE/arcgis/rest/services/TaxParcelsOD/FeatureServer/0`, **maxRecordCount 1,000** (so `"page": 1000`). Verified identical to the `dcgis` parcel layer on the numbers that matter: 246,597 parcels, **225,293 with `CLASSDSCRP = 'R3'`**, 225,125 of them with an owner name, 45,869 with `PSTLZIP5 <> ZIP`. Data last edited 2026-12-13 per the service's editing info. Fields as in the config below: owner, mailing address, situs number and street, ZIP, appraised value `TOTAPR1`.
- Not available in it: year built and living area (`RESYRBLT`, `RESFLRAREA` are empty for every R3 parcel), unit count, sale date or price. So the house test is street-number only (same as Fulton), buyers stay empty, and out-of-state owners work (mail state is present, +10).
- The open-data parcels have no per-parcel record link in the data. I verified **no** DeKalb per-parcel record URL; Code Engineer reports only the county property-search landing page exists. Per-county lookup is deferred until after the UI pause.

### A.4 Parcel filter: recommend **full R3**, measured

Measured runs of `python -m sfdeals.run atlanta_ga all` on main-at-668d57cc plus the DeKalb entries below, one machine, same day. "Baseline" is main as is.

| | Baseline (main) | **Full R3** (`CLASSDSCRP = 'R3'`) | Absentee-only (`CLASSDSCRP = 'R3' AND PSTLZIP5 <> ZIP`) |
|---|---|---|---|
| DeKalb parcels pulled | 0 | 225,272 | 45,867 |
| Hot leads (DeKalb) | 0 | **1,385** (688 absentee) | **584** (573 absentee) |
| Heartbeat run time, Atlanta job (wall) | 21.7 s | 202 s and 285 s (two runs); Code Engineer's run 172 s | 55 s and 76 s |
| CPU time / peak memory | 7.4 s / 171 MB | 35 to 42 s / 722 MB | 12 to 14 s / 313 MB |
| `leads.json` (published) | 130 B | **1,640,911 B (1.64 MB)**, gzip 128,879 B | 704,086 B (0.70 MB), gzip 59,403 B |
| `buyers.json`, `coverage.json` | 3 B, 206 B | unchanged | unchanged |
| `sources.json` | 1,096 B | 1,842 B | 1,836 B |
| `parcels.json.gz` (local, gitignored, not published) | 2.31 MB | 9.80 MB (Code Engineer saw 9.8 MB) | 4.18 MB |
| `signals.json.gz` (gitignored) | 1.9 KB | 58.5 KB | 58.5 KB |

- **Why full R3:** absentee-only drops 801 of the 1,385 hot leads (58%). The `PSTLZIP5 <> ZIP` test misses same-ZIP absentee owners (104 of the 688 absentee hot parcels) and every owner-occupied parcel with a violation, and an address backfill cannot repair that: the situs string carries the city ("2925 Aspen Woods Entry Doraville, GA 30360") and an expression on `ADDRESS_NUMBER` plus `FULL_STREET_NAME` is rejected by the server (HTTP 400). Owner-occupied code-case parcels are treated as hot in every other market, so I keep them.
- **Budget:** each market is its own matrix job in `nightly.yml` with a 20-minute timeout, run in parallel, and the playbook limit is 15 minutes. R3 adds about 150 to 265 s to the Atlanta job only (variation is network speed; page size 1,000 vs 2,000 and host load both moved it). Other markets are not slowed. If a pull fails, the guard keeps the previous leads. `parcels.json.gz` and `signals.json.gz` are excluded from the data artifact and the commit (`nightly.yml` lines 112-113).
- **Repo growth:** +1.64 MB in the tracked `data/atlanta_ga/leads.json` per refresh. For scale: main tracks 63 `leads.json` files totalling 122.8 MB (largest: Philadelphia 6.1 MB, Minneapolis 6.1 MB, Louisville 5.2 MB), 131.9 MB under `data/` overall. Atlanta would be about 1.3% of that and sits at 1,385 of the 2,500 cap (55%), so the cap is not hit.

### A.5 Config entries (config only, no UI keys)
Append to `counties` in `atlanta_ga.json`:

```json
{
 "name": "Unincorporated DeKalb County",
 "parcels": {
  "url": "https://services2.arcgis.com/IxVN2oUE9EYLSnPE/arcgis/rest/services/TaxParcelsOD/FeatureServer/0",
  "page": 1000,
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
   "label": "open code enforcement case (Unincorporated DeKalb County)",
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
   "label": "open code case in court or abatement (Unincorporated DeKalb County)",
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

- This is exactly the entry I ran (the DeKalb parcel layer swapped to the CC0 copy; first runs used the `dcgis` parcels and gave identical counts). The date literal must be `DATE '...'`: a plain quoted date is rejected by both ArcGIS servers (HTTP 400).
- No `ui` keys change. Known follow-up for after the UI pause: the market-wide `ui.lookup` (Fulton qPublic link keyed on `{tag}`) will point DeKalb leads at the wrong record; per-county lookup needs an official DeKalb URL that I have not verified.

### A.6 Row schema
```json
{"sig":"dekalb_code_court","weight":30,"label":"open code case in court or abatement (Unincorporated DeKalb County)","tag":"","addr":"1539 CECILIA DR","case":"1314177","date":"2026-03-24","stage":"Abatement","what":"C-UNINHABITABLE DWELLINGS."}
```
Parcel row (real, trimmed): `{"tag":"06 249 03 002","addr":"2927 ASPEN WOODS ENTRY","zip":"30360","county":"Unincorporated DeKalb County","muni":"Doraville","owner":"CASON CHARNETTE","mail":"2927 ASPEN WOODS ENTRY","mail_state":"GA","landuse":"R3","units":1,"value":251500}`. Signals have no parcel id; `signals.keep` keeps rows whose address starts with a digit (`addr_only`). Case rows are not deduplicated; scoring counts one signal per name per parcel and the card lists every case.

### A.7 Verified hot counts and reconciliation with Code Engineer's dry run
| Source | Result |
|---|---|
| My run, full R3, DeKalb entries above, Fulton Alpharetta left tag-only (as on main) | **1,385 hot**, all DeKalb; 688 absentee |
| Code Engineer's dry run, DeKalb 20/30 plus Alpharetta at 15, no aliases | 1,424 hot = 1,160 case-only + 223 court-only + 2 both + 39 Alpharetta; 694 absentee; 0 across a county line |
| Reconciliation | 1,160 + 223 + 2 = **1,385 DeKalb**, identical to mine. 1,424 - 1,385 = 39 Alpharetta, identical to my Alpharetta-alone number (39 at weight 15, 730-day window, no aliases). Absentee: my 688 DeKalb + 6 Alpharetta = 694. |
| Differences | Run time: 172 s (Code Engineer) vs 202 to 285 s (mine); same data, different network and machine. Parcels file 9.8 MB in both. R3 row count: layer 225,293; the engine keeps 225,272 (21 rows lack a usable tag or duplicate one). My earlier spec said 1,462 hot DeKalb: that number included the optional alias table (+77); without aliases it is 1,385. |

Quality notes (on the 1,385): 393 parcels (28%) have an entity-style owner (scored with the -15 rule); median appraisal 238,400 (minimum 60,000, the market floor); case-date median age 99 days, 93% of case rows within a year; 225 parcels are at Abatement/Court stage. I have **no outcome data**, so precision is argued from case type, not measured; recommended first check is a hand review of 50 hot leads.

### A.8 Tests (Code Engineer; keep from the first version, DeKalb items first)
1. `tests/test_atlanta.py`: DeKalb county present, named exactly `Unincorporated DeKalb County`, parcels url `TaxParcelsOD`, `where` `CLASSDSCRP = 'R3'`, `page` 1000; both signals `addr_only`, not tag-only, weights 20 and 30; every label contains "Unincorporated DeKalb County" and none contains "Atlanta".
2. `tests/test_families.py` passes with the two names in the enforcement family; a parcel with a case and a court case scores 30, not 50.
3. Signal row from a sample: `locationLine1` "450 S DESHON RD " gives `addr` "450 S DESHON RD"; a row with no street number is dropped.
4. Hot-rule test: an owner-occupied R3 parcel with a case is hot; an LLC owner with no mail difference at weight 20 stays (score 5), at weight 15 would be dropped (documents the entity rule).
5. Row guard: expect about 2,400 to 2,600 signal rows combined (2,480 live with the window); no `allow_empty`.
6. Live acceptance after merge: `python -m sfdeals.run atlanta_ga all` prints a hot count of about 1,385 (range 1,300 to 1,500 as cases open and close), no guard trip, run under 8 minutes, Fulton parcels near 48,460, DeKalb near 225,272, `leads.json` near 1.6 MB.

### A.9 Risks
1. Legal item 1 is open. 2. Nuisance cases dominate (about half), real violations but a weaker distress proxy than structural ones; the 20/30 split hedges. 3. DeKalb covers unincorporated DeKalb only and must never be described as City of Atlanta; the labels and county name enforce that. 4. The City of Atlanta gap remains; a current code-enforcement export would need an open-records request, which is Deaven's call. 5. About half of DeKalb hot leads are owner-occupied; they rank below absentee ones (20-30 versus 40-60).

## PART B (optional, separate): Alpharetta complaints and street-suffix aliases

Part A does not need anything in this part. Ship it later, or never.

### B.1 Alpharetta open code complaints
- Endpoint `https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0`; 150 rows, **open cases only** (Complaints 103, Trees 40, Business License 5, Signs 2). License: legal item 3. Complaint age: median 417 days, 55 of 103 older than a year.
- Case mix of the 101 complaints with a street number: 37 short-term-rental or cease-and-desist (a July 2026 sweep), 32 stop-work or unpermitted construction, 13 commercial/parking/signs, 10 untyped resident requests, 6 real property-condition cases, 3 trees. Weak distress signal on owner-occupied homes (median appraisal of the hot ones about 692,000). Alpharetta is a suburb of 67,275 people (Census, July 2024).
- Recommendation if shipped: `alpharetta_code_case` weight **15**, not tag-only, window 730 days, label unchanged ("...(City of Alpharetta)"). Block (replaces today's signal):

```json
{
 "name": "alpharetta_code_case",
 "weight": 15,
 "addr_only": true,
 "label": "open code enforcement complaint (City of Alpharetta)",
 "url": "https://alphagis.alpharetta.ga.us/arcgis/rest/services/OpenData/OpenData_PCE_Full/FeatureServer/0",
 "where": "STATUS_CODE = 'OPEN' AND CASE_TYPE_DESC = 'Code Enforcement-Complaints' AND DATE_ENTERED >= DATE '{since:730}'",
 "order": "CA_OBJECT_ID",
 "map": {"addr": "Location", "case": "CASE_NUMBER", "date": "DATE_ENTERED", "what": "CASE_NAME"}
}
```
- Live rows in the window: 74 on my check (cutoff 2024-12-14), 73 on Code Engineer's (a case or the cutoff day differed). The `where` needs `DATE '...'`.
- **Hot counts (engine simulation, Fulton parcels as pulled):** weight 20, no alias, no window: **62** (confirms Code Engineer's ~62). Weight 15: 55 no window; **39 with the 730-day window (= Code Engineer's 39)**; 42 with window plus aliases. Weight 15 drops 7 owner-occupied LLC/trust parcels through the entity rule.
- If part A ships, Alpharetta is under 3% of the Atlanta hot list; leaving it tag-only costs nothing material.

### B.2 Street-suffix aliases: opt-in for atlanta_ga only
- Effect on address matching, measured: Alpharetta 66 of 101 rows (65.3%) to 74 (73.3%); DeKalb: 1,524 of 2,519 rows (60.5%) match an R3 parcel without aliases, and 98 of the 995 misses are suffix-spelling mismatches. Extra hot: **+77 DeKalb** (1,385 to 1,462), +3 Alpharetta at the recommended weight and window.
- Why they are needed: Fulton and DeKalb spell suffixes differently from the case layers (TRACE/TRC/TRCE, XING/CROSSING, PT/POINT, PKWY/PKY, BND/BEND, CV/COVE, GLN/GLEN, RDG/RIDGE, MNR/MANOR, N/NORTH after the house number). Fulton itself mixes forms (POINT 87 and PT 44), so the match must try equivalent spellings, not rewrite one way.
- **Must not change the other 57 markets.** Make it a config flag read by the matcher, for example `"suffix_aliases": true` at the top level of `atlanta_ga.json`; absent or false means `akey()` behaves exactly as today. Required tests: (a) `akey` output for a sample of addresses is byte-identical with the flag off, for at least five existing markets' configs; (b) with the flag on, `12578 HUNTINGTON TRACE` equals `12578 HUNTINGTON TRC`, `12920 MERIDIAN XING` equals `12920 MERIDIAN CROSSING`, `12150 BROOKMILL PT` equals `12150 BROOKMILL POINT`, `1867 N CREEK CIR` equals `1867 NORTH CREEK CIR`, `616 GRANITE TRCE` equals `616 GRANITE TRACE`; (c) `510 KIMBALL CREST DR` must not match `510 KIMBALL CREST CT`.
- Two implementation facts: canonicalise only inside the match key (never rewrite the parcel `addr`, which feeds the absentee compare); and for Fulton the address backfill must also query the equivalent spellings, because matching alone gained nothing (66 to 66) there. DeKalb needs no backfill change (full R3 pull).

## Appendix C. Candidates checked for the free Atlanta-area source

| Candidate | Endpoint | Records / newest | Verdict |
|---|---|---|---|
| **DeKalb County Code Cases** | `dcgis.dekalbcountyga.gov/.../Hansen/CodeEnforcementCasesInspections/FeatureServer/0` | 34,735 total, 2,520 open, newest 2026-12-13 | **Recommended** (legal item 1) |
| DeKalb Code Inspections (layer 1), Service Requests 311 (1,435 rows), Building Permit Applications (96,765; has contractor contact fields, do not extract) | same host | | Not needed; permits are a later option |
| City of Atlanta Code Enforcement 2021-2023 | `services5.arcgis.com/5RxyIIJ9boPdptdo/.../Code_Enforcement_Data_2021_2023/FeatureServer/0` | 20,781, last edited 2024-04-22 | Stale |
| City of Atlanta `CodeEnforcement_OZ`, `AMS_BuildingPermits`, Main Street 311 | same org | 2021-2023 Opportunity Zones / Main Street districts only | Too narrow |
| TRFund "Atlanta Code Violations" | arcgis.com, nonprofit account | modified 2024-06 | Third-party, stale |
| Smyrna `OpenGovREST` | services2.arcgis.com/hE9igMm8RoNeQRbh | zones only | No cases |
| Cobb, Gwinnett | ArcGIS Online search | none found | Not found (does not prove none exists) |
| Johns Creek | already in docs/sources-atlanta_ga.md | stopped Jan 2021 | Stale |
| Excluded by instruction | in-rem list; Fulton tax-sale sites | | Not used |

## Appendix D. How the review and PM changes were handled
| Item | Handling |
|---|---|
| Review 1 / PM 1: strip UI | Old section 3.5 deleted; no `ui` keys, no display name, no lookup change. Only a one-line deferred follow-up in A.5. |
| Review 2 / PM 2: terms | URLs in the legal section above; DeKalb code cases flagged LEGAL CALL FOR DEAVEN; DeKalb parcels switched to the CC0 layer; Alpharetta has an item-level CC BY 4.0, noted for Deaven. |
| Review 3 / PM 3: priority | Section 0: right after the heartbeat, ahead of remaining SoCal launch sources, existing-market fix; implementation waits for the legal call. |
| Review 4 / PM 4: Alpharetta optional | Moved to separate part B; aliases are opt-in via a config flag, so part A is config only. |
| Review 5 / PM 5: filter, time, size | Section A.4: full R3 chosen, measured against main, with absentee-only as the alternative. |
| Steering facts (Code Engineer) | Reconciled in A.7; 73 vs 74 noted in B.1; per-parcel DeKalb link not verified (A.3, A.5); label exact; aliases opt-in. |

## Reproduce
Scripts and raw dumps: `/workspace/sf-deals/data-analyst/atl/` (`mkcfg.py`, `timed.py`, `run_both.sh`, run logs `run-base.log`, `run2-r3.log`, `run2-abs.log`, and the earlier simulation scripts); scratch repo copies `sim-base`, `sim-r3`, `sim-abs`, `atl-sim`, `atl-sim2`. Nothing there is pushed. A copy of this file: `/workspace/sf-deals/data-analyst/spec-atlanta-hot-leads.md`.
