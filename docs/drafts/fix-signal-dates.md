# Fix spec: signal dates for the 25 undated markets (recency tie-break at the 2,500 cap)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence: `origin/main` at `33b916c` (engine unchanged since `8a2dda8` for these paths), published `data/<m>/leads.json`, the Data Analyst baseline (`lead-quality-baseline.csv`, `pct_dated` = 0), and live layer metadata (`?f=json`, one call per layer) plus one-row samples on 2026-12-13 about 4:55–5:10 AM CT.

**Classification: one shared code change plus per-market config entries.** The tie-break rule change itself goes to the Data Analyst (proposal) and CEO Advisor (decision), because it changes which leads publish.

## The 25 markets
The baseline has 27 markets at `pct_dated` = 0. Atlanta and Riverside publish 0 leads, which leaves these 25 of 56:
austin_tx, boston_ma, cincinna_oh, clt, grandrap_mi, jacksonv_fl, louisvil_ky, memphis_tn, minneapo_mn, newyork_ny, oklahoma_ok, omaha_ne, philadel_pa, phx, pittsbur_pa, portland_or, sacramen_ca, saltlake_ut, sananton_tx, sanfranc_ca, seattle_wa, tpa, tucson_az, ventura_ca, washingt_va.

## How the engine handles dates today (main)
1. `signals.row()` copies every `map` key except `tag`/`addr` raw onto the signal row. There is **no canonical date key and no parsing**. Configs use `date` (Sacramento), `opened` (Pittsburgh, Salt Lake, Boston) and `filed` (Cincinnati) for the same idea.
2. `score.derived()` emits only `{sig, weight, label, value}`. Its `since_field` check does `float(d)`, so it **assumes epoch ms** and drops the date afterwards.
3. `score.py` sorts `(-score, addr)` and publishes `hot[:2500]` plus KEEP signals. **No date is read anywhere in ranking.** UI commit `f31bc98` (Dec 13) breaks ties on `score_raw` then address, and also uses no date.
4. `parcels.sale_date()` already turns `M/D/YYYY`, `YYYY-MM-DD` and epoch ms into `YYYY-MM-DD`. That is the parser to reuse.
5. Two markets already carry a date that the baseline's parser can't read: Pittsburgh `opened` = `08-26-2020` (MM-DD-YYYY) and Salt Lake `opened` = `3/11/19 11:27 AM` (2-digit year). Several others map a date that never reached a published lead (Sacramento `DateCreated`, Cincinnati `DATE_FORECLOSED`, Boston `OPEN_DT`) because the market is stale or the layer failed.

## Code change (one change for all markets; goes to Code Engineer)
- **C1, canonical signal date.** A config map key `date` becomes the signal's date. `signals.row()` normalizes it to `YYYY-MM-DD` with a shared parser: `parcels.sale_date()` extended for
  - epoch **seconds** (Pittsburgh `create_date_UNIX` 1598457963),
  - `MM-DD-YYYY`,
  - `M/D/YY h:mm AM/PM` (Salt Lake),
  - `DD-Mon-YY` (Portland `23-Feb-01`),
  - ISO timestamps with time (`2021-10-29T11:50:38-04:00`, Socrata `floating_timestamp`).
  - Keep the existing keys (`opened`, `filed`) as display fields.
- **C2, derived signal date.** An optional `date_field` on a derived rule copies that parcel field, parsed by the same function, into the derived signal row. Deed-type rules can reuse their `since_field`.
- **C3, fallbacks for layers with no date field,** marked `date_src` so the UI and analyst can tell them apart:
  - `"date_fallback": "edit"` uses the layer's `editingInfo.lastEditDate` (one metadata call per run). This is weak: it is the layer edit time, not the case time.
  - `"date_fallback": "first_seen"` uses the first heartbeat a (signal, tag) pair appeared. It needs a small persisted map per market (for example `data/<m>/first_seen.json`), which is engine-written and never hand-edited. Until it has history, every row gets the first run date.
- **C4, tie-break (decision, not just code).** Sort `(-score, -newest_signal_date, addr)`, with undated rows last. This needs Data Analyst sign-off and a CEO Advisor decision; the Data Analyst's baseline proposes a quality-based tie-break that includes this.

## Table
Format key: **epoch ms** = esriFieldTypeDate. Field types come from layer metadata; values were sampled where marked "sampled". "Config" is the map entry to add once C1 exists.

| Market | Layer (signal) | Date field | Format | Config change | Code change |
|---|---|---|---|---|---|
| austin_tx | Travis parcels, derived estate / life_estate | `deed_date` (already mapped as parcel `sale_date`) | parsed by `sale_date()` | derived `date_field: "deed_date"` | C2 |
| boston_ma | Suffolk 311 abandoned / unsafe / housing_complaint | old `OPEN_DT` (layer 404); new CSV `open_date` (see fix-boston_ma.md) | string timestamp (format not sampled) | `date: "open_date"` on the CSV signals | C1 (and the CSV reader passes it through) |
| boston_ma | Middlesex derived estate / heirs; Suffolk derived condition | `LS_DATE` (Middlesex sale); Suffolk: none | parsed by `sale_date()` | Middlesex `date_field: "LS_DATE"`; Suffolk `date_fallback: "first_seen"` | C2, C3 |
| cincinna_oh | foreclosure_filed, vacant_foreclosed (VacantBuildingLicenses/1) | `DATE_FORECLOSED` (mapped today as `filed`) | epoch ms | add `date: "DATE_FORECLOSED"` | C1 |
| cincinna_oh | vacant_license (VacantBuildingLicenses/0) | `ENTERED_DATE` | epoch ms | `date: "ENTERED_DATE"` | C1 |
| cincinna_oh | condemned, vacant_order (CodeEnforcement/0, removed) | replacement Socrata `cncm-znd6` `entered_date` | floating_timestamp (ISO) | `date: "entered_date"` in the fix-cincinna_oh.md block | C1 |
| cincinna_oh | demolish (CodeEnforcement/1) | `DEMO_DATE`, `DATE_A` | **string, format not verified** (sample query 400) | `date: "DEMO_DATE"` after one sample confirms the format | C1 (format may need a parser case) |
| cincinna_oh | tax_delinquent (HCE parcels /3) | `DLNQDT` string (sample empty); `SALDAT` is a sale date | not verified | `date_fallback: "first_seen"` | C3 |
| clt | demolish, housing_case, nuisance_case (HNS code layers) | `DateCreated` | epoch ms | `date: "DateCreated"` | C1 |
| grandrap_mi | Accela parcel layer, estate (owner name) | `CDATE` / `EDATE` (record create/edit, meaning not verified; host dropped TLS on the retry) | epoch ms | `date_fallback: "first_seen"` | C3 |
| jacksonv_fl | Duval parcels, estate (owner name) | none; no sale date mapped | n/a | `date_fallback: "first_seen"` | C3 |
| louisvil_ky | condemned, housing_case, nuisance_case (PM_SiteVisit_Violations) | `G6A_G6_COMPL_DD` (complaint); `G6A_G6_STATUS_DD` (status) | epoch ms | `date: "G6A_G6_COMPL_DD"` | C1 |
| louisvil_ky | vacant (pm_occupancy) | `Inspection_Date` | epoch ms | `date: "Inspection_Date"` | C1 |
| louisvil_ky | city_foreclosure (2021_Present_Metro_Foreclosure) | `Action_Filed` (also `Sent_to_CAO`, `Sale_Date` DateOnly) | epoch ms | `date: "Action_Filed"` | C1 |
| louisvil_ky | boarded, cut_list (AnnualCutlist2026) | none (sampled) | n/a | `date_fallback: "edit"` (last edit 2026-08-13) | C3 |
| memphis_tn | Shelby parcels, derived estate / life_estate | none mapped | n/a | `date_fallback: "first_seen"` | C3 |
| minneapo_mn | boarded, vacant, housing_case, nuisance_case (CaseViolations) | `Processed_Date` | epoch ms | `date: "Processed_Date"` | C1 |
| newyork_ny | Brookhaven condition (Town_Website_Map/55) | none | n/a | `date_fallback: "first_seen"` | C3 |
| newyork_ny | Brookhaven derived prior_arrears / arrears / vacant | vacant `ON_VACANT_REGISTRY` is a year (`2025`); arrears none | year string | vacant: year as `YYYY-01-01` is weak, so prefer `first_seen`; arrears `first_seen` | C3 |
| oklahoma_ok | parcels, derived held_* / estate / quitclaim | `RecordedDate` (parcel `sale_date`) | parsed by `sale_date()` | quitclaim `date_field: "RecordedDate"`; held_* and estate `first_seen` (a hold date isn't recency) | C2, C3 |
| omaha_ne | taxsale (DC_Tax_Lien_Auction) | `tax_sale_year` int; `created_date` | int year; epoch ms | `date: "created_date"` | C1 |
| omaha_ne | county_lien, weeds | `year` string; `created_date` | epoch ms | `date: "created_date"` | C1 |
| omaha_ne | demolish (Planned / Contracted Demolition) | `demo_order_date` | epoch ms | `date: "demo_order_date"` | C1 |
| omaha_ne | vacated, housing_case (Code_Violations) | `initial_inspection` (also `first_process_date`) | epoch ms | `date: "initial_inspection"` | C1 |
| philadel_pa | unsafe, court, vacant_viol | `casecreateddate` (also `violationdate`) | epoch ms | `date: "casecreateddate"` | C1 |
| philadel_pa | demolish | `start_date` | epoch ms | `date: "start_date"` | C1 |
| philadel_pa | vacant_bldg (Vacant_Indicators_Bldg) | `date_update` | epoch ms | `date: "date_update"` | C1 |
| philadel_pa | taxdelq (REAL_ESTATE_TAX_DELINQUENCIES) | only `MOST_RECENT_PAYMENT_DATE` (not a distress date) | n/a | `date_fallback: "first_seen"`. **Flag:** layer last edit 2023-06-15, so the data is stale | C3 |
| phx | taxsale, taxlien (ParcelLienDelinquent/1, /2) | none (sampled) | n/a | `date_fallback: "edit"` (last edit 2026-12-12) | C3 |
| pittsbur_pa | condemned, dead_end | `create_date_UNIX` (mapped today: `opened` = `create_date_EST`) | epoch seconds / `MM-DD-YYYY` | `date: "create_date_UNIX"` | C1 (epoch-seconds case) |
| pittsbur_pa | code_case, clean_lien (code_enforcement2) | none flat; dates sit inside the `workflows` JSON text (`DATECOMPLETED`) | ISO inside JSON | `date_fallback: "first_seen"` (parsing JSON text is extra code, not proposed) | C3 |
| pittsbur_pa | tax_delinquent (city_tax_delinquent_3yr) | none | n/a | `date_fallback: "edit"` (last edit 2026-12-13) | C3 |
| portland_or | county_code_case (CodeComplianceBacklog) | `COMPLAINTRECEIVEDDATE` | string `DD-Mon-YY` (sampled `23-Feb-01`) | `date: "COMPLAINTRECEIVEDDATE"`. **Flag:** layer last edit 2019-04-24 | C1 (DD-Mon-YY case) |
| portland_or | derived estate / quitclaim / foreclosure_deed | `DEED_DATE` (already `since_field`) | epoch ms | `date_field: "DEED_DATE"` | C2 |
| sacramen_ca | 311 housing_case, boardup, junk | `DateCreated` (already mapped as `date`) | epoch ms | none; it appears once the parcel layer is fixed (see fix-sacramen_ca.md) | C1 |
| sacramen_ca | derived estate / foreclosure / taxdeed / quitclaim; deceased | `DOCUMENT_DATE` (already `since_field`); deceased none | epoch ms | `date_field: "DOCUMENT_DATE"`; deceased `first_seen` | C2, C3 |
| saltlake_ut | boarded, vacant (Boarded_Vacant_Last5Years) | `user_record_date` (mapped today as `opened`) | string `M/D/YY h:mm AM` (sampled) | `date: "user_record_date"`. **Flag:** layer last edit 2024-09-04 | C1 (2-digit year case) |
| saltlake_ut | derived estate / estate_open | none | n/a | `date_fallback: "first_seen"` | C3 |
| sananton_tx | dangerous, housing_case, vacant_case, nuisance, absentee_reg (311_All_Service_Calls) | `OpenedDateTime` | epoch ms | `date: "OpenedDateTime"` | C1 |
| sananton_tx | vacant_registry, taxdelq (OHP_Vacant_Buildings) | `LatestInspectionDate` | epoch ms | `date: "LatestInspectionDate"` | C1 |
| sanfranc_ca | Alameda parcels, derived heirs / estate | `LAST_DOCUMENT_DATE` (parcel `sale_date`) | parsed by `sale_date()` | `date_field: "LAST_DOCUMENT_DATE"` (weak: last deed, not death) | C2 |
| seattle_wa | derelict, unfit, nuisance (Tacoma Code Violations) | `opendate` | epoch ms | `date: "opendate"` | C1 |
| seattle_wa | condition (Residential_Parcels_with_Building_Age) | none (`UPDATE_KEY` is an id) | n/a | `date_fallback: "first_seen"`. **Flag:** layer last edit 2021-02-22 | C3 |
| tpa | Hillsborough derived estate / quitclaim / taxdeed | `SALE1_DATE` (already `since_field`) | parsed by `sale_date()` | `date_field: "SALE1_DATE"` | C2 |
| tpa | derived condition | none | n/a | `date_fallback: "first_seen"` | C3 |
| tucson_az | vacant_case, housing_case, nuisance_case (PermitsCode/102) | not readable: host is in maintenance (307, see fix-tucson_az.md) | unknown | re-check when the city host is back; until then `first_seen` | C3 |
| ventura_ca | derived condition (`STRUC_FAIL`) | none | n/a | `date_fallback: "first_seen"` | C3 |
| ventura_ca | irs_auto_revocation (`irs_revocations` kind) | IRS file revocation date (not opened today) | not verified | pass the revocation date through as `date` inside the irs reader | C1 plus the reader change |
| washingt_va | taxsale, tax_delinquent, vacant, blighted (DCGIS Property_and_Land /53) | `SALEDATE` / `DEEDDATE` are deed dates; `EXTRACTDAT` is the extract date; no tax-sale or class date | epoch ms | `date_fallback: "first_seen"` (a deed date would mislead) | C3 |

## Order of work
1. C1 plus the config `date` entries on the 13 markets that have a real case or filing date: clt, minneapo_mn, sananton_tx, philadel_pa, omaha_ne, louisvil_ky, seattle_wa, cincinna_oh, pittsbur_pa, saltlake_ut, portland_or, sacramen_ca, boston_ma. This covers most code-case volume.
2. C2 for the deed-date derived signals (austin_tx, oklahoma_ok quitclaim, portland_or, sacramen_ca, sanfranc_ca, tpa, boston_ma Middlesex).
3. C3 `first_seen` for the rest (jacksonv_fl, memphis_tn, grandrap_mi, newyork_ny, washingt_va, ventura_ca condition, tpa condition, the no-date layers). Markets made up only of `first_seen` rows (jacksonv_fl, memphis_tn, grandrap_mi, washingt_va, and newyork_ny until its layers return) get no real recency until history builds.
4. C4 tie-break only after the Data Analyst and CEO Advisor sign off.

Stale layers to note (from editDate, not freshness failures): Philadelphia tax delinquency (2023-06), Portland county code backlog (2019-04), Salt Lake boarded/vacant (2024-09), Seattle building-age condition (2021-02).
