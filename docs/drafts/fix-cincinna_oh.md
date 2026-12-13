# Fix spec: Cincinnati (`cincinna_oh`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only.** Stale since 2026-12-09 8:04 PM CT. Leads kept: 29,741 (3,167 hot).

## Failing layers
| Layer | URL | Live result (2026-12-13) |
|---|---|---|
| `condemned` | `https://cagisonline.hamilton-co.org/arcgis/rest/services/Cincinnati/CodeEnforcement/MapServer/0/query`, where `NOTATION = 'CONDEMNATION' AND DATA_STATUS <> 'DUPLICAT'` | 400 "Unable to complete operation." Layer `?f=json` returns `{"code":500,"message":"json"}` |
| `vacant_order` | same layer 0, where `NOTATION <> 'CONDEMNATION' AND DATA_STATUS <> 'DUPLICAT'` | same |
| `vacant_license` | `.../Cincinnati/VacantBuildingLicenses/MapServer/0/query`, where `SUB_TYPE LIKE 'R%'` | count works (43); a page query fails 400 "Failed to execute query." |

## Evidence: the city changed the services
- `CodeEnforcement/MapServer?f=json` now lists only layer **1** "Hazardous Building Code Enforcement Cases" and layer **2** "Lead Abatement". **Layer 0 is gone.** Layer 1, already used by `demolish`, still works (205 rows) but has no `NOTATION` or `PARCEL` field.
- `VacantBuildingLicenses/MapServer/0` fields are now OBJECTID, NUMBER_KEY, COMP_TYPE, SUB_TYPE, STATUS_CLASS, DATA_STATUS, INSP_AREA, ENTERED_DATE, X/Y_COORD, STREET_NO, STREET_DIRECTION, STREET_NAME, ADDRESS, COMMUNITY_CODE, COMMUNITY, ESRI_OID. **`PARCEL` was dropped**, and the config maps `tag: PARCEL`, so every page query fails.
- Layer 0 still answered at 8:52 AM CT Dec 12 (`last_nonzero_rows` 384 / 636). It was removed after that.

## Replacement (public, verified)
City of Cincinnati open data, Socrata `cncm-znd6` "Code Enforcement": `https://data.cincinnati-oh.gov/resource/cncm-znd6.json`. It was updated 2026-12-11, and robots.txt is `Crawl-delay: 1` with no disallow.
- Columns include `number_key`, `sub_type_desc`, `data_status`, `full_address`, `entered_date`, `comp_type_desc`, `status_class`. There is no parcel id, so the signal is `addr_only`.
- Live group-by on `sub_type_desc` (example values): "Vacant Building - Priority Barricade" 19,157; "VACANT RES BLDG-BARRC PRIORITY" 9,184; "Level - Hazard/Collapse" 272; "HAZARD ABATE RESIDENTIAL" 212; "RES COLLAPSE HAZARD" 125; condemnation requests appear as "Building, condemn request com".
- `data_status` values include CLOSED, CLOS-NO, ABAT-OWN, FINISHED, REISSUE, COMPLNCE, CLOS-DUP, DUPLICAT, ASSESSED, VOID.
- Vacant registrations are in a separate dataset, `w3jp-dfxy` "Vacant & Foreclosed Property Registration" (updated 2026-12-12).

## Change needed (config)
1. `vacant_license`: drop `tag: PARCEL` from `map`, set `addr_only: true`, and keep `addr: ADDRESS`. Same URL. The parcel backfill by situs address on main handles the join.
2. `condemned` and `vacant_order`: re-point to Socrata `cncm-znd6` (`kind: socrata`, `addr_only: true`, `map.addr: full_address`, `case: number_key`, `status: data_status`, `opened: entered_date`). Filter on `sub_type_desc` values for condemn/collapse/vacant-barricade, exclude closed statuses, and use a `{since:730}` window on `entered_date`.
   - **The exact value lists need a Data Analyst (Competitive Intelligence) sign-off**, because the old `NOTATION` split does not exist in this dataset.
3. Until step 2 ships, mark `condemned` and `vacant_order` `optional: true` so the market publishes on the other 5 layers.
