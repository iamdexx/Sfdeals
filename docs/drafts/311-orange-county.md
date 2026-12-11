# Draft 1: 311 / complaint-heatmap scraper, Orange County

Status: **superseded by main — for record** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (fetches run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/orangeco_ca.json` (existing key `orangeco_ca`)


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> For this draft: put `"tag_only": true, "optional": true` on both `complaint_311` entries (the windows are already relative).


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record.** Code Engineer review `review/311-orange-county.review.md`: thumbs up.
> - **Already on main:** `complaint_311` from the Anaheim code-complaint log (`anaheim_complaints_12mo`) and the Irvine case layer (`irvine_complaints_12mo`), weight 10, tag_only + optional, last 12 months (commit `f38da7e`), as specified.
> - **Still new / not built:** nothing from this draft. Santa Ana and other OC cities still have no public feed; a Public Records Act request would be a Deaven action. Irvine terms unverified (same service as the existing `irvine_code`).
> The 11:25 UTC reconciliation notes below are kept for history.

## 0. Bottom line

**No Orange County city publishes a 311 service-request feed that I could verify.** Searched this run: ArcGIS Online item search for 311/service-request/code-enforcement layers in Santa Ana, Anaheim, Huntington Beach, Garden Grove, Fullerton, Costa Mesa, Orange, Westminster, Tustin, Irvine; the Socrata catalog (api.us.socrata.com) for the same cities; Santa Ana's public GIS server (`gis.santa-ana.org/server/rest/services/Public`, 70+ services, none for code cases or service requests); Anaheim's `gis.anaheim.net/map/rest/services/OpenData2` (no complaints layer). SeeClickFix's public API was tried but its location filter did not return OC results, so it is **unverified**, not ruled out.

What does exist, and is the closest public substitute: **Anaheim's full code-enforcement complaint log** (every complaint, closed ones included, back to 2004) and **Irvine's case layer**. The repo already uses both, but only for *open* cases (`casestatus IN ('Received','Review')` and Irvine's open statuses). This draft adds a separate, lower-weight `complaint_311` signal from *all complaints in the last 12 months, closed or open*, filtered to property-condition complaints. That is the "complaint heat" layer for OC. Santa Ana (OC's largest rental city) remains a gap.

## 1. Sources

| Source | Endpoint | Verified this run |
|---|---|---|
| Anaheim Code Enforcement Cases (ArcGIS item `a1f1c92ab12d496d8e76ebc0bf5af7c5`) | `https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/CodeEnforcementCasesPublic/FeatureServer/0` | Yes. Closed 170,167 (2004-03-17 to 2026-12-09), Received 2,499, Review 1,050 (to 2026-12-10). 9,061 complaints opened in the last 365 days; **2,866** after the property-condition filter below. maxRecordCount 2000. |
| Irvine Code Enforcement Cases | `https://gis.cityofirvine.org/arcgis/rest/services/Code_Enforcement_Cases/FeatureServer/0` | Yes. 1,754 cases opened in the last 365 days; 640 in topics `Property Maintenance & Public Nuisance` + `Building & Safety`. maxRecordCount 2000. |

Sample request (Anaheim, real):
```
GET .../CodeEnforcementCasesPublic/FeatureServer/0/query?where=opendate >= CURRENT_DATE - 365 AND (UPPER(description) LIKE '%UNPERMITTED%' OR ...)&outFields=casenumber,casestatus,address,description,opendate,parcel&orderByFields=opendate DESC&resultRecordCount=1&returnGeometry=false&f=json
```
Response (trimmed):
```json
{"casenumber":"COD2026-11649","casestatus":"Received","address":"922 N Monterey St\nAnaheim, Ca 92801","description":"Unpermitted Construction","opendate":1796860800000,"parcel":"07116214"}
```
Top Anaheim complaint descriptions, last 365 days (live `groupBy`): Quality Rental Housing 1,025 (+104 with a trailing dot), Business License Required 358, Scavenger 140, Substandard 81, Overgrown Vegetation 78 (+48, +25), Trash Cans In Public View 73 (+49), Refuse & Waste 66, Landscape Maintenance 59, Unpermitted Str 43, Building Permit Required 41, Illegal Dumping 29 (+24).

## 2. Access terms

- Anaheim: the code-case item carries no license text (checked `licenseInfo`, empty). Anaheim's sibling Building Permits item (`bc02b0c8c493471484c2fb93a0e71950`, same org) carries a CC BY-style license ("Share ... Adapt ... for any purpose, even commercially"). The layer is public, anonymous, and already in production use by the repo. Treat the code-case license as **unverified**; ask Anaheim's GIS team if it matters.
- Irvine: no license or terms found on the REST service; public, anonymous. **Unverified.**
- Neither publishes a rate limit. ArcGIS hosted layers throttle silently; the existing `stl.arcgis` pager and `source_check` guard apply.
- No key or account needed.

## 3. Fields: source → SF Deals

| Source field (Anaheim) | Source field (Irvine) | SF Deals field |
|---|---|---|
| `parcel` (`07116214`, `tag_fmt: dash332` → `071-162-14`) | — | `tag` |
| `address` (strip `\nAnaheim, Ca 92801` with the existing `addr_strip`) | `USER_FULL_ADDRESS` | `addr` |
| `casenumber` | `USER_Case_` | `case` |
| `description` | `USER_Topic` | `kind` |
| `casestatus` | `USER_Status` | `status` |
| `opendate` (ms epoch) | `USER_Date_opened` | `opened` |

Not extracted: Anaheim `ownername` (exists on the layer; the OC pilot already handles owners separately and the metro config is `no_owner`). Changing that is a separate decision.

## 4. Parsing logic

1. Pagination: existing `stl.arcgis` offset paging, `page` 2000, `order` `objectid` (Anaheim) / `OBJECTID` (Irvine).
2. Date window: ArcGIS accepts a relative clause, verified live: `opendate >= CURRENT_DATE - 365` returned 9,061. No literal date to go stale.
3. Filter (Anaheim), validated live (2,866 rows):
```
opendate >= CURRENT_DATE - 365 AND (UPPER(description) LIKE '%OVERGROWN%' OR UPPER(description) LIKE '%SUBSTANDARD%' OR UPPER(description) LIKE '%REFUSE%' OR UPPER(description) LIKE '%LANDSCAPE MAINT%' OR UPPER(description) LIKE '%TRASH%' OR UPPER(description) LIKE '%ILLEGAL DUMPING%' OR UPPER(description) LIKE '%UNPERMITTED%' OR UPPER(description) LIKE '%BUILDING PERMIT REQUIRED%' OR (UPPER(description) LIKE 'QUALITY RENTAL HOUSING%' AND UPPER(description) NOT LIKE '%MOTEL%'))
```
   Excluded on purpose: business licences, scavenging, garage sales, fireworks, animal permits, signs.
4. Parcel match: Anaheim rows carry an APN → direct tag match after `dash332`; rows without one fall back to address (`addr_only: true`, same as the existing Anaheim entry). Irvine has no APN → address only.
5. Dedupe: one signal name per parcel in `score.run`; open cases already score as `code` (25). A parcel with an open case and a complaint gets 25 + 10.
6. Signal and weight: `complaint_311`, weight **10** (lower than LA's 15 because this set includes closed, possibly unfounded complaints). "Quality Rental Housing" complaints mark a *rented* house, which overlaps the absentee flag; that is intended.
7. Heatmap (phase 2, code change): same `heat.json` grid proposal as the LA draft, using Anaheim and Irvine point geometry.

## 5. Row schema

| Field | Type | Example |
|---|---|---|
| `sig` | str | `complaint_311` |
| `weight` | int | 10 |
| `label` | str | `property complaint to the city in the last 12 months (Anaheim, Irvine)` |
| `tag` | str | `071-162-14` |
| `addr` | str | `922 N MONTEREY ST` |
| `case` | str | `COD2026-11649` |
| `kind` | str | `Unpermitted Construction` |
| `status` | str | `Received` |
| `opened` | int (ms epoch) | 1796860800000 |

```json
{"sig":"complaint_311","weight":10,"label":"property complaint to the city in the last 12 months (Anaheim, Irvine)","tag":"071-162-14","addr":"922 N MONTEREY ST","case":"COD2026-11649","kind":"Unpermitted Construction","status":"Received","opened":1796860800000}
```

## 6. Metro config entry (exact repo format)

Append to `counties[0].signals` in `orangeco_ca.json`:
```json
{
 "name": "complaint_311",
 "source": "anaheim_complaints_12mo",
 "weight": 10,
 "label": "property complaint to the city in the last 12 months (Anaheim, Irvine)",
 "url": "https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/CodeEnforcementCasesPublic/FeatureServer/0",
 "where": "opendate >= CURRENT_DATE - 365 AND (UPPER(description) LIKE '%OVERGROWN%' OR UPPER(description) LIKE '%SUBSTANDARD%' OR UPPER(description) LIKE '%REFUSE%' OR UPPER(description) LIKE '%LANDSCAPE MAINT%' OR UPPER(description) LIKE '%TRASH%' OR UPPER(description) LIKE '%ILLEGAL DUMPING%' OR UPPER(description) LIKE '%UNPERMITTED%' OR UPPER(description) LIKE '%BUILDING PERMIT REQUIRED%' OR (UPPER(description) LIKE 'QUALITY RENTAL HOUSING%' AND UPPER(description) NOT LIKE '%MOTEL%'))",
 "order": "objectid",
 "page": 2000,
 "addr_strip": "[\\s,]+Anaheim,?\\s*Ca\\b.*$",
 "tag_fmt": "dash332",
 "addr_only": true,
 "map": {"tag": "parcel", "addr": "address", "case": "casenumber", "kind": "description", "status": "casestatus", "opened": "opendate"}
},
{
 "name": "complaint_311",
 "source": "irvine_complaints_12mo",
 "weight": 10,
 "label": "property complaint to the city in the last 12 months (Anaheim, Irvine)",
 "addr_only": true,
 "url": "https://gis.cityofirvine.org/arcgis/rest/services/Code_Enforcement_Cases/FeatureServer/0",
 "where": "USER_Date_opened >= CURRENT_DATE - 365 AND USER_Topic IN ('Property Maintenance & Public Nuisance','Building & Safety')",
 "page": 2000,
 "map": {"tag": null, "addr": "USER_FULL_ADDRESS", "case": "USER_Case_", "kind": "USER_Topic", "status": "USER_Status", "opened": "USER_Date_opened"}
}
```
UI: add `"complaint"` to `ui.sigs`, extend `ui.prefc` and `ui.sources`.

**metros.py vs configs:** `metros.py` holds no metro entries; it globs `sfdeals/metro/configs/*.json`. The entry above is the whole change. There is no `docs/sources-orangeco_ca.md`; OC notes live in `docs/oc-pilot.md`. Note that the separate OC *pilot* (`sfdeals/pilot/`, `data/pilot/orange/`) is a different pipeline from the `orangeco_ca` metro; this draft only touches the metro.

## 7. Test plan and acceptance criteria

- Unit: `signals.row()` on the sample → `tag == "071-162-14"`, `addr == "922 N MONTEREY ST"` (newline and city stripped). Irvine row without APN is kept only when the address starts with a digit.
- Unit: the `where` string is accepted by ArcGIS (mock not needed; a live smoke test with `returnCountOnly=true` > 1,000 for Anaheim, > 200 for Irvine).
- Live: `python -m sfdeals.run orangeco_ca signals parcels score`: both sources > 0 rows, no guard trip, existing `anaheim_code` / `irvine_code` row counts unchanged, hot count does not fall.
- Acceptance: ≥ 80% of Anaheim complaint rows map to a parcel via APN.

## Alignment with Code Engineer patterns (from the LAHD eviction review)

- APN: Anaheim rows carry `parcel` (APN) → tag join; Irvine rows have **no APN** → address join.
- Relative window: already relative (`CURRENT_DATE - 365`, ArcGIS), verified.
- Units 1–4: the OC parcel layer maps no units field, so not applicable until one is found.
- **Recommend `tag_only` (never hot by itself; Code Engineer pattern 5)**: closed complaints are weak alone. Needs the scorer change; until then weight 10 alone makes a lead hot, so Code Engineer may hold this entry.

## 8. Open questions and risks

1. Santa Ana, Garden Grove, Huntington Beach, Costa Mesa, Fullerton: no public complaint feed found. Options: a California Public Records Act request for a periodic export (human step: Deaven sends it), or SeeClickFix if any of them use it (unverified).
2. Closed complaints include unfounded ones. Weight 10 and the label say "complaint", not "violation".
3. Anaheim code-case layer license unverified.
4. Overlap with existing open-case signals is intended (stacking), but Code Engineer may prefer `casestatus = 'Closed'` only in this entry to avoid listing the same case twice on the card.
