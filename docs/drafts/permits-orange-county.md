# Draft 2: Building permits scraper, Orange County

Status: **superseded by main — for record** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (fetches run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/orangeco_ca.json`


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> For this draft: add `"optional": true`; no units field in OC parcels, so no `units_max`.


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record.** Code Engineer review `review/permits-orange-county.review.md`: thumbs up.
> - **Already on main:** Anaheim Accela expired residential permits as `permit_expired` (`anaheim_permits`, weight 20, tag_only + optional) (commit `05b0084`), with CC BY attribution in the sources string.
> - **Still new / not built:** the optional `permit_expired_after_case` (`REF:INV`) variant, which the review said to skip for now. No public permit feed for Santa Ana or unincorporated OC was found.
> The 11:25 UTC reconciliation notes below are kept for history.

## 0. Coverage

- **Anaheim** publishes its full Accela building-permit history as an open ArcGIS layer. Verified and specified below.
- **County of Orange (unincorporated)**: `ocgis.com/arcpub/rest/services` folders were listed (`OC_Dev_Services` holds only inspector areas); no permit layer found. **Unverified / not available.**
- **Santa Ana**: `gis.santa-ana.org/server/rest/services/Public` lists no permit layer (only permit-parking streets). **Not available.**
- Irvine, Huntington Beach, Garden Grove, Fullerton, Costa Mesa: not found in ArcGIS Online or Socrata searches this run. **Unverified.**

Same distress reading as the LA draft: only **expired** residential permits score.

## 1. Source

| Item | Value | Verified |
|---|---|---|
| Layer | Anaheim **Accela Building Permits**, ArcGIS item `bc02b0c8c493471484c2fb93a0e71950` (owner AnaheimGIS) | Yes |
| Endpoint | `https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/Accela_Building_Permits/FeatureServer/0` | Yes: 193,232 rows; `dataLastEditDate` 1796958046476 (2026-12-11); maxRecordCount 2000 |
| Status counts | Finaled 153,209 · **Expired 22,479** · Void 9,805 · Issued 3,294 · Case Closed 2,018 · Plan Review 1,125 · ... | live `groupBy` |
| Proposed filter count | **822** rows (expired, residential, last 3 years, solar/EV/tract/new construction excluded) | live `returnCountOnly` |

Request (real):
```
GET .../Accela_Building_Permits/FeatureServer/0/query?where=casestatus='Expired' AND comres IN ('Residential - Single Family','Residential - Multi-Family') AND applicationreceived >= CURRENT_DATE - 1095 AND typeofwork NOT IN (...)&outFields=casenumber,casestatus,address,description,applicationreceived,permitissued,parcel,comres,typeofwork,jobvaluation&orderByFields=applicationreceived DESC&resultRecordCount=1&returnGeometry=false&f=json
```
Response (real, trimmed):
```json
{"casenumber":"BLD2026-03232","casestatus":"Expired","address":"1102 S Torry Pl Anaheim, Ca 92806",
 "description":"Electrical: 200 Amp Main Panel Upgrade Ref:inv2025-00407","applicationreceived":1783987200000,
 "permitissued":1783987200000,"parcel":"25320301","comres":"Residential - Single Family","typeofwork":"Trade Only","jobvaluation":null}
```
`Ref:inv2025-00407` links the permit to a code investigation: the city required the permit and it then expired. Those are the strongest rows.

## 2. Access terms

- Item license (verified, `licenseInfo`): CC BY-style text: "You are free to: Share — copy and redistribute the material in any medium or format; Adapt — remix, transform, and build upon the material for any purpose, even commercially." Attribution to the City of Anaheim in `ui.sources`.
- Anonymous public layer, no key. No published rate limit.
- **Do not extract `contractorsname` / `contractorsphone`.** They are on the layer but are not owner data, and storing phone numbers we would never call adds TCPA/data-handling risk for nothing.

## 3. Fields: source → SF Deals

| Source field | SF Deals field | Notes |
|---|---|---|
| `parcel` (`25320301`) | `tag` | `tag_fmt: dash332` → `253-203-01`, same as the existing Anaheim code entry |
| `address` | `addr` | strip `Anaheim, Ca 92806` with the existing Anaheim `addr_strip` |
| `casenumber` | `case` | |
| `typeofwork` | `kind` | |
| `casestatus` | `status` | |
| `applicationreceived` | `since` | ms epoch |
| `description` | `what` | |
| `jobvaluation` | `valuation` | often empty |

## 4. Parsing logic

1. Pagination: `stl.arcgis` offset paging, `page` 2000, `order` `OBJECTID`.
2. Window: `applicationreceived >= CURRENT_DATE - 1095` (relative clause; accepted live).
3. Filter (validated live, 822 rows):
```
casestatus='Expired' AND comres IN ('Residential - Single Family','Residential - Multi-Family') AND applicationreceived >= CURRENT_DATE - 1095 AND typeofwork NOT IN ('Photovoltaic System','Phototvoltaic with Micro-Inverters','Photovoltaic with Micro-Inverters','EV Charger Level 2','Tract Housing','New Residential Construction')
```
   (The misspelling `Phototvoltaic` is the source's own value; keep it.)
4. Parcel match: APN → `dash332` tag; address fallback via `addr_only: true`.
5. Dedupe: one `permit_expired` per parcel in scoring; all rows shown on the card.
6. Signal and weight: `permit_expired`, **20**, same label as LA. Optional refinement for Code Engineer: a second entry with `UPPER(description) LIKE '%REF:INV%'` at weight 25 under a different name (`permit_expired_after_case`), because a city-ordered permit that lapsed is a stronger sign.

## 5. Row schema

| Field | Type | Example |
|---|---|---|
| `sig` | str | `permit_expired` |
| `weight` | int | 20 |
| `label` | str | `building permit expired or being revoked (work abandoned)` |
| `tag` | str | `253-203-01` |
| `addr` | str | `1102 S TORRY PL` |
| `case` | str | `BLD2026-03232` |
| `kind` | str | `Trade Only` |
| `status` | str | `Expired` |
| `since` | int | 1783987200000 |
| `what` | str | `Electrical: 200 Amp Main Panel Upgrade Ref:inv2025-00407` |
| `valuation` | str/null | null |

```json
{"sig":"permit_expired","weight":20,"label":"building permit expired or being revoked (work abandoned)","tag":"253-203-01","addr":"1102 S TORRY PL","case":"BLD2026-03232","kind":"Trade Only","status":"Expired","since":1783987200000,"what":"Electrical: 200 Amp Main Panel Upgrade Ref:inv2025-00407","valuation":null}
```

## 6. Metro config entry (exact repo format)

```json
{
 "name": "permit_expired",
 "source": "anaheim_permits",
 "weight": 20,
 "label": "building permit expired or being revoked (work abandoned)",
 "url": "https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/Accela_Building_Permits/FeatureServer/0",
 "where": "casestatus='Expired' AND comres IN ('Residential - Single Family','Residential - Multi-Family') AND applicationreceived >= CURRENT_DATE - 1095 AND typeofwork NOT IN ('Photovoltaic System','Phototvoltaic with Micro-Inverters','Photovoltaic with Micro-Inverters','EV Charger Level 2','Tract Housing','New Residential Construction')",
 "order": "OBJECTID",
 "page": 2000,
 "addr_strip": "[\\s,]+Anaheim,?\\s*Ca\\b.*$",
 "tag_fmt": "dash332",
 "addr_only": true,
 "map": {"tag": "parcel", "addr": "address", "case": "casenumber", "kind": "typeofwork", "status": "casestatus", "since": "applicationreceived", "what": "description", "valuation": "jobvaluation"}
}
```
UI: add `"permit expired"` to `ui.sigs`; extend `ui.prefc` and `ui.sources` ("City of Anaheim Accela building permits").

**metros.py vs configs:** see README; the JSON entry is the whole change.

## 7. Test plan and acceptance criteria

- Unit: `signals.row()` on the sample → `tag == "253-203-01"`, `addr == "1102 S TORRY PL"`.
- Unit: rows with no `parcel` and no leading digit in the address are dropped.
- Live: `python -m sfdeals.run orangeco_ca signals parcels score` → `anaheim_permits` 500-1,500 rows, no guard trip, ≥ 90% tag match to the OC legal-lot parcel layer.
- Acceptance: existing Anaheim/Irvine/tax-notice source counts unchanged; hot count does not fall.

## Alignment with Code Engineer patterns (from the LAHD eviction review)

- APN: carried (`parcel`) → tag join.
- Relative window: already relative (`CURRENT_DATE - 1095`), verified.
- Units 1–4: OC parcel layer has no units field; `comres` limits to residential.
- Hot by itself: yes (official permit record).

## 8. Open questions and risks

1. Anaheim only. Santa Ana and unincorporated OC have no public permit layer found; a CPRA request for a periodic export is the human path (Deaven decides).
2. Some "Expired" permits are paperwork lapses after finished work; the `REF:INV` split above reduces noise.
3. `jobvaluation` is mostly empty, so no valuation threshold is possible.
