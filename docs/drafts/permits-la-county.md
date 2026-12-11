# Draft 2: Building permits scraper, Los Angeles County (City of LA + unincorporated county)

Status: **superseded by main — for record** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (fetches run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/losangel_ca.json`


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> For this draft: LADBS `where` can use `status_date > '{since:730}'`; EPIC-LA can keep `CURRENT_DATE - 1095` or use `APPLY_DATE >= DATE '{since:1095}'`; add `"units_max": 4` and `"optional": true` (EPIC-LA showed intermittent 400s). Not tag-only.


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record.** Code Engineer review `review/permits-la-county.review.md`: thumbs up for the EPIC-LA part only; LADBS `permit_expired` already live.
> - **Already on main:** LADBS `pi9x-tg5x` expired house permits as `permit_expired` (weight 10, tag_only + optional, `status_date > '{since:730}'`), plus LADBS `fire_damage` (25) and `demolition` (10, tag_only) (commit `0a3cb85`); EPIC-LA unincorporated-county expired permits as `permit_expired` (`epicla_permits`, weight 20, tag_only + optional, `units_max: 4`, `APPLY_DATE >= '{since:1095}'`) (commit `3ec1df4`).
> - **Still new / not built:** nothing from this draft. Differences vs the draft: main ships LADBS at weight 10 tag_only rather than 20 hot-capable, and does not include `Intent to Revoke` / `No Progress` statuses or `Apartment` permits.
> The 11:25 UTC reconciliation notes below are kept for history.

## 0. What a permit means for SF Deals

Most permits mean an owner is *investing*, which is the opposite of distress. The distress reading is narrower: **a permit that expired or is being revoked** (work started or planned, then abandoned: money, contractor or health trouble, or unpermitted work flagged by the city and never cleared). That is the only permit signal proposed for scoring. "Recent big remodel = already flipped, suppress" is useful too but needs a negative-weight signal, which the scorer does not support safely (see §8), so it is deferred.

## 1. Sources

| Source | Endpoint | Verified this run |
|---|---|---|
| **LADBS Building Permits Issued from 2020 to Present (N)**, Socrata id `pi9x-tg5x` (City of LA) | `https://data.lacity.org/resource/pi9x-tg5x.json` | Yes. 427,370 rows, max `issue_date` 2026-12-05, `refresh_time` 2026-12-05; metadata `rowsUpdatedAt` 2026-12-07. `status_desc` values include `Permit Expired` 6,233, `Intent to Revoke` 52, `No Progress` 5. Expired / revoke / no-progress since 2024-12-01: 1-2 family 2,386, apartment 856. |
| Related LADBS sets (not used) | `gwh9-jnip` (submitted 2020-present), `dyxf-7hc4` (issued 2010-2019), `e67z-kt2n` (before 2010), `2w4b-a48u` (inspections) | Catalog listing only |
| **LA County Permitting (EPIC-LA Case History)**, ArcGIS item `b2a835d49c194029a525fb60cf24aa59` (unincorporated county + contract cities on EPIC-LA) | `https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/EPIC-LA_Case_History_view/FeatureServer/0` | Yes, with a caveat. 938,094 rows (PermitManagement 629,901, PlanManagement 308,193); `dataLastEditDate` 1796900903507 (2026-12-10). `STATUS='Expired'` 18,834 permit rows. **From ~11:17 UTC every filtered query (even `STATUS='Expired'`) returned HTTP 400 "Unable to perform query" while `1=1` still worked; the same filters had worked about 10 minutes earlier (`APPLY_DATE >= CURRENT_DATE - 730 AND STATUS='Expired'` → 409). At 11:21 UTC the full proposed `where` (§6) worked again and returned 664 rows.** Treat as intermittent; see §8. |

LADBS sample request and real response (trimmed):
```
GET https://data.lacity.org/resource/pi9x-tg5x.json?$where=status_desc='Permit Expired' AND permit_sub_type='1 or 2 Family Dwelling'&$order=status_date DESC&$limit=1
```
```json
[{"permit_nbr":"20014-20000-01829","primary_address":"461 N FLORES ST","zip_code":"90048","apn":"5514003045",
  "permit_type":"Bldg-Addition","permit_sub_type":"1 or 2 Family Dwelling","status_desc":"Permit Expired",
  "status_date":"2026-12-03T00:00:00.000","issue_date":"2022-11-22T00:00:00.000","valuation":"40000",
  "work_desc":"CONVERT (E) 22'-10\" X 18' GARAGE TO ACCESSORY DWELLING UNIT ..."}]
```
EPIC-LA sample (real, trimmed):
```json
{"CASENUMBER":"UNC-BLDR230424003686","WORKCLASS_NAME":"Addition/Alteration","STATUS":"Expired","APPLY_DATE":1682323200000,
 "ISSUANCE_DATE":null,"EXPIRE_DATE":70458796800000,"MAIN_ADDRESS":" 243 W Woodbury Road, Altadena CA 91001","MAIN_AIN":"5827019033",
 "DESCRIPTION":"EXISTING 249 SF COVERED CARPORT AND 310 SF COVERED PATIO TO BE PERMITTED","PERMIT_VALUATION":18000,"DISASTER_TYPE":null}
```
Note `EXPIRE_DATE` = 70458796800000 (year ~4202): **`EXPIRE_DATE` is unreliable; window on `APPLY_DATE`.**

Both `apn` (LADBS) and `MAIN_AIN` (EPIC-LA) are 10-digit strings in the same format as the county parcel layer's `AIN` (checked: parcel layer field `AIN`, string, length 10). Direct tag match, no address matching needed.

## 2. Access terms

- LADBS `pi9x-tg5x`: license **Creative Commons Attribution 4.0 International (`CC_40_BY`)**, attribution "TSB" (from `/api/views/pi9x-tg5x.json`). Attribution needed in `ui.sources`. Same Socrata throttling and the same Tyler-terms conflict as the 311 draft (attorney/Deaven question).
- EPIC-LA: item license text (verified): "for informational purposes ... The County of Los Angeles reserves the right to change, restrict or discontinue access at any time. All users ... deriving from any LA County REST URLs, agree to the ... Terms of Use ... on the County of LA Enterprise GIS (eGIS) Hub (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use)" plus https://pw.lacounty.gov/general/privacy-and-terms-of-use.html. **The eGIS terms page renders client-side and its text could not be fetched this run: unverified whether it restricts automated or commercial use.** The repo already pulls other layers from this same LA County ArcGIS org (`RmCCgQtiZLDCtblq`: tax roll, tax-sale lists).
- No rate limit published for either. No key or account needed.

## 3. Fields: source → SF Deals

| LADBS field | EPIC-LA field | SF Deals field |
|---|---|---|
| `apn` | `MAIN_AIN` | `tag` |
| `primary_address` | `MAIN_ADDRESS` (strip `, City CA ZIP` with `addr_strip` `",.*$"`) | `addr` |
| `zip_code` | — | `zip` |
| `permit_nbr` | `CASENUMBER` | `case` |
| `permit_type` | `WORKCLASS_NAME` | `kind` |
| `status_desc` | `STATUS` | `status` |
| `status_date` | `APPLY_DATE` | `since` |
| `valuation` | `PERMIT_VALUATION` | `valuation` |
| `work_desc` | `DESCRIPTION` | `what` |

Not extracted: anything about contractors or applicants.

## 4. Parsing logic

1. Pagination: LADBS through the existing `socrata()` reader (`$order=permit_nbr`); EPIC-LA through `stl.arcgis` (`page` 2000, `order` `OBJECTID`).
2. Date window: LADBS `status_date` is a `calendar_date` column, so the relative SoQL form works: `date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), status_date) <= 730` (full proposed `where` verified live: **3,078** rows). EPIC-LA: `APPLY_DATE >= CURRENT_DATE - 1095` (relative form worked earlier this run with 730).
3. Filters: LADBS `status_desc IN ('Permit Expired','Intent to Revoke','No Progress') AND permit_sub_type IN ('1 or 2 Family Dwelling','Apartment')`. EPIC-LA `MODULENAME='PermitManagement' AND STATUS='Expired'` with residential work classes. Commercial parcels drop out anyway because the LA parcel layer's `res_where` is `UseType = 'Residential'` and LA parcels are fetched by id only for signal parcels (`where: "1=0"`).
4. Exclude noise: expired solar/EV/re-roof permits are mostly paperwork lapses. LADBS: `permit_type IN ('Bldg-Alter/Repair','Bldg-Addition','Bldg-New','Bldg-Demolition')`. EPIC-LA: `WORKCLASS_NAME IN ('Addition/Alteration','Repair/Replacement','New','Rebuild Project','Demolition','Complex')`.
5. Dedupe: many permits per AIN → one `permit_expired` per parcel in scoring.
6. Signal and weight: `permit_expired`, weight **20**, label `"building permit expired or being revoked (work abandoned)"`. Precedent: `vacant_viol` 20, `abatement` 20; below an open code case (25).
7. Fire areas: EPIC-LA carries `DISASTER_TYPE` (`Eaton Fire (01-2025)` 7,100 rows, `Palisades Fire (01-2025)` 452) and `REBUILD_PROGRESS`. An *expired* rebuild permit in a burn area is a strong motivated-seller sign; it is caught by the same filter. Burned lots whose owners never applied are **not** in EPIC-LA at all; that needs the county damage-inspection layer, **not located this run**.

## 5. Row schema

| Field | Type | Example |
|---|---|---|
| `sig` | str | `permit_expired` |
| `weight` | int | 20 |
| `label` | str | `building permit expired or being revoked (work abandoned)` |
| `tag` | str | `5514003045` |
| `addr` | str | `461 N FLORES ST` |
| `zip` | str | `90048` |
| `case` | str | `20014-20000-01829` |
| `kind` | str | `Bldg-Addition` |
| `status` | str | `Permit Expired` |
| `since` | str / int | `2026-12-03T00:00:00.000` (LADBS) or ms epoch (EPIC-LA) |
| `valuation` | str / float | `40000` |
| `what` | str | `CONVERT (E) ... GARAGE TO ACCESSORY DWELLING UNIT ...` |

```json
{"sig":"permit_expired","weight":20,"label":"building permit expired or being revoked (work abandoned)","tag":"5514003045","addr":"461 N FLORES ST","zip":"90048","case":"20014-20000-01829","kind":"Bldg-Addition","status":"Permit Expired","since":"2026-12-03T00:00:00.000","valuation":"40000","what":"CONVERT (E) 22'-10\" X 18' GARAGE TO ACCESSORY DWELLING UNIT ..."}
```

## 6. Metro config entry (exact repo format)

Append to `counties[0].signals` in `losangel_ca.json`:
```json
{
 "name": "permit_expired",
 "source": "ladbs_permits",
 "kind": "socrata",
 "weight": 20,
 "label": "building permit expired or being revoked (work abandoned)",
 "url": "https://data.lacity.org/resource/pi9x-tg5x.json",
 "where": "status_desc IN ('Permit Expired','Intent to Revoke','No Progress') AND permit_sub_type IN ('1 or 2 Family Dwelling','Apartment') AND permit_type IN ('Bldg-Alter/Repair','Bldg-Addition','Bldg-New','Bldg-Demolition') AND date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), status_date) <= 730",
 "order": "permit_nbr",
 "map": {"tag": "apn", "addr": "primary_address", "zip": "zip_code", "case": "permit_nbr", "kind": "permit_type", "status": "status_desc", "since": "status_date", "valuation": "valuation", "what": "work_desc"}
},
{
 "name": "permit_expired",
 "source": "epicla_permits",
 "weight": 20,
 "label": "building permit expired or being revoked (work abandoned)",
 "url": "https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/EPIC-LA_Case_History_view/FeatureServer/0",
 "where": "MODULENAME = 'PermitManagement' AND STATUS = 'Expired' AND APPLY_DATE >= CURRENT_DATE - 1095 AND WORKCLASS_NAME IN ('Addition/Alteration','Repair/Replacement','New','Rebuild Project','Demolition','Complex')",
 "order": "OBJECTID",
 "page": 2000,
 "addr_strip": ",.*$",
 "map": {"tag": "MAIN_AIN", "addr": "MAIN_ADDRESS", "case": "CASENUMBER", "kind": "WORKCLASS_NAME", "status": "STATUS", "since": "APPLY_DATE", "valuation": "PERMIT_VALUATION", "what": "DESCRIPTION"}
}
```
Note: the LADBS entry has no `join` because `primary_address` is already one field; `signals.source_rows` builds `cols` from `map` values, which is correct here.
UI: add `"permit expired"` to `ui.sigs`; extend `ui.prefc` and `ui.sources` ("LADBS building permits (data.lacity.org, CC BY 4.0, attribution TSB); LA County Public Works EPIC-LA permit history").

**metros.py vs configs:** no per-metro entries in `metros.py`; it loads `configs/*.json`. See the README.

## 7. Test plan and acceptance criteria

- Unit: `signals.row()` on both samples → tags `5514003045` and `5827019033`; EPIC address `243 W WOODBURY RD` (leading space and city stripped, `norm_addr` suffix).
- Unit: the LADBS `$where` and the EPIC `where` strings are stored verbatim and round-trip through `urlencode`.
- Live: `python -m sfdeals.run losangel_ca signals parcels score`. `ladbs_permits` ≈ 3,000 rows (3,078 at check time), `epicla_permits` ≈ 664 rows (count at 11:21 UTC; if the EPIC 400 recurs, the guard must trip that source only and keep previous leads, which is existing behaviour).
- Acceptance: ≥ 95% of permit rows match a parcel by AIN; parcel backfill by id adds < 10k parcels; hot count does not fall.

## 8. Open questions and risks

1. **EPIC-LA intermittent HTTP 400** on filtered queries (observed ~11:17-11:20 UTC this run; recovered by 11:21). Code Engineer should retry once in the review window; if it persists, ship LADBS only and set `allow_empty` false so the guard catches it.
2. eGIS terms text unverified (renders client-side). Attorney/Deaven question if commercial reuse matters.
3. Negative signal "recently remodelled, likely flipped" is not supported: in `score.run` a negative-weight signal still makes `s` non-empty, so `hot` would be True for an absentee + remodel parcel (20 − x > 0). Needs a scorer change (e.g. a `suppress` rule type) before it can ship.
4. APN: both sources carry the AIN (`apn`, `MAIN_AIN`), so these can be **tag-joined** and `addr` could be dropped from `map` if Code Engineer prefers tag-only rows. Units 1–4 (pattern 3) is recommended once the per-signal units filter exists; LADBS `permit_sub_type` already limits to 1-2 family + apartment. This signal can stand alone as hot (not tag-only): a lapsed city-tracked permit is an official record, not an allegation.
5. Expired permit ≠ distress in every case (owners let paperwork lapse). Label says "work abandoned"; consider "permit expired" only if Code Engineer prefers less inference.
