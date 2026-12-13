# Cash-buyer spec S3 + S4: Florida DOR statewide file (optional for Jacksonville), Virginia Beach from its Property_Sales layer

> **Revised 2026-12-13 (Jacksonville correction by Code Engineer).** An earlier version said the Duval layer has no sale price and made Jacksonville depend on S3. That was wrong: `CAMA_VAL` is Duval's last sale price (`docs/sources-jacksonv_fl.md`; matched to the Property Appraiser's sales history on 6 parcels). Jacksonville's buyer list is empty only because its sale date is split across `SALESLYY`, `SALESLMM` and `SALESLDD`. **Jacksonville is now covered by S1** (`cash-buyer-s1-sale-date-parser.md`, three-field date join). **No Jacksonville unlock depends on S3.** S3 stays in this file only as an optional cross-check for Jacksonville and a candidate for future Florida markets. The prerequisite that removed the `CAMA_VAL` mapping (spec `fix-jacksonv_fl-sale-price-mapping.md`, 28743e70, now withdrawn) is dropped.

Data Engineer (Product Scout) spec for Code Engineer. Draft only, no code. Replaces the S3 and S4 sections of `cash-buyer-sources.md` (rejected by Code Engineer, `review/cash-buyer-sources.review.md`, commit `fd2f6b3c`). CEO Advisor (PM) approved S3 and S4 (2026-12-13). Both have a real price, so the "price not public" label rule does not apply. Live checks 2026-12-13, read-only, 1–3 rows per query, 1.2 s between calls. **The S3 host (`services9.arcgis.com`) was slow and timed out on several count and statistics queries this morning; see the build notes.**

**Prerequisite for S3:** none for Jacksonville, because Jacksonville no longer depends on S3 (see the note above).

## Response to the Code Engineer review (point by point)
| # | Review point | Where handled |
|---|---|---|
| 1 | Hennepin and robots; named endpoint and robots/terms line per source | Not Hennepin. Every endpoint here has a line in the Terms table. |
| 2 | SoCal section | Not S3/S4. See `cash-buyer-s2-recent-entity-buyers.md`. Florida and Virginia are not SoCal; no SoCal progress is claimed. |
| 3 | Define the signal | Both are list-only: they feed `buyers.json`, add no signal, no severity, no weight, no hot or tag-only rule, and do not change lead scoring or ordering. |
| 4 | S2 UI work | Not S3/S4. No component or UI text changes; only config strings may change. |
| 5 | S2b storage plan | Not S3/S4. See S2. |
| 6 | Tests | The Tests section, per market. |
| 7 | Existing-market safety | New config keys are opt-in; acceptance diff below lists the only allowed changes. |
| 8 | Milwaukee derived price | Not S3/S4. See S1. |
| 9 | S3 and S4 scope: freshness plan for the annual roll; S4 "sales layer joined by tag" is new engine work, so spec its config shape and test | **Freshness plan under S3. Config shape and tests for the join under S4.** Both stay out of the first build, as the review asks, until S1 and S2 are re-reviewed. |
| 10 | Label rule | Both lists carry a real price, so the existing heading stays. No "cash" is ever verified in any market; wording is a Data Analyst call, not changed here. |

## S3 (optional): the Florida Department of Revenue statewide cadastral file, as a cross-check for Jacksonville and for future Florida markets
**Status:** optional, not required for any market. Jacksonville's own layer (`https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0`) already carries the last sale price in `CAMA_VAL` and the sale date in `SALESLYY`, `SALESLMM` and `SALESLDD`, and S1 joins the date. The state file is useful only to cross-check Duval prices and sale dates, or for a Florida market whose own layer lacks them. `docs/sources-jacksonv_fl.md` also records that this layer times out (55 s, HTTP 400) on any filter other than `CO_NO`, `PARCEL_ID` and `OWN_NAME`, and on pages past the first, which matches the slowness seen today. That is another reason not to depend on it.

**Endpoint:** `https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer/0` (layer `CADASTRAL_DOR`, published by the state agency account `FDEPMapDirect`; maxRecordCount 2,000). Duval is `CO_NO = 26`: 403,777 rows (counted earlier today).
**Fields used:** `OWN_NAME`, `OWN_ADDR1`, `OWN_ADDR2`, `OWN_CITY`, `OWN_STATE`, `OWN_ZIPCD`, `PHY_ADDR1`, `DOR_UC` (use code, `001` single family), `SALE_PRC1` (double), `SALE_YR1` (double), `SALE_MO1` (string, 2 chars), `QUAL_CD1` (string, 2 chars). A second sale exists as `…2` fields; not used in the first build.
**Live sample:** `{"OWN_NAME":"L V ELITE GROUP LLC","PHY_ADDR1":"10302 103RD ST","SALE_PRC1":130000,"SALE_YR1":2026,"SALE_MO1":"06","QUAL_CD1":"01","DOR_UC":"001","OWN_ADDR1":"4051 BALD EAGLE LN","OWN_STATE":"FL"}`. Duval rows with a last sale in 2026: **10,338**. The newest month in the layer was **not measured** (the statistics queries timed out); the newest seen in samples is 2026-06.

**Config shape (new, opt-in):** on the Duval county entry add `buyers_source`, a second layer used only for the buyer scan. The lead list and the `parcels` pull stay as they are.
- `url`: the endpoint above.
- `where`: `CO_NO = 26 AND SALE_PRC1 >= 10000 AND SALE_YR1 >= <year of the 18-month cutoff>` (the engine fills the year; the exact month cutoff is applied after the pull). Keep `DOR_UC` in a residential allow-list (`001` single family; confirm others such as condos with the Data Analyst) so commercial buyers do not pad the list.
- `map`: `owner` `OWN_NAME`; `mail` `["OWN_ADDR1","OWN_ADDR2"]`; `mail_city` `OWN_CITY`; `mail_state` `OWN_STATE`; `mail_zip` `OWN_ZIPCD`; `sale_price` `SALE_PRC1`; `sale_date_parts` `{"year":"SALE_YR1","month":"SALE_MO1"}` (new, day set to 01).
- `qualify`: `{"field":"QUAL_CD1","allow":["01"]}`. Code `01` appears on arm's-length-looking sales in the live rows and `14` with a $100 price in an earlier sample. **Confirm the full code table against the FDOR roll users guide before enabling and let the Data Analyst approve the allow-list.** Not confirmed this run.
- `nonblocking: true` for the buyers layer: if it times out the market must not turn stale and the previous `buyers.json` stays (it is `[]` today).
- Paging: 2,000 per page; about 10,000 qualifying rows is roughly 5 pages. Set a 60 s timeout and one retry because of today's slowness.
- No join is needed: owner and mailing address come from the same row.

**Freshness plan (answer to review point 9, honest about the annual roll; applies only if S3 is ever enabled):** this file is a county roll compiled yearly, so a sale newer than the roll date is absent. The engine must (1) compute `buyers_as_of` as the newest `(SALE_YR1, SALE_MO1)` among the fetched Duval rows and write it to the market's `coverage.json` (engine-written, never hand-edited); (2) if `buyers_as_of` is more than 9 months behind today, mark the buyer list stale-suspect using the rule in `fix-stale-suspect-layers.md`; (3) set `ui.buyers_note` to say the list is built from the state sales file and may not include sales in the last few months. I did not verify the layer's last-edit date this run (metadata call timed out); earlier today it read 2026-11-16. Record it in `coverage.json` as `buyers_layer_edited`.

**Tests (S3, only if it is ever enabled; none is needed for Jacksonville):** (1) month combiner: `2025` + `"05"` gives `2025-05-01`; null or `"00"` month, null year, year 0 give empty; `2025.0` as a double works; (2) a future year or month is rejected (`fix-future-sale-dates.md`); (3) price under $10,000 (for example 100) excluded; (4) `QUAL_CD1` other than the allow-list excluded; (5) owner that is a person excluded by the entity filter; (6) a fixture with two entity owners with two in-window sales each gives the expected `buyers.json`; (7) if the layer returns an error or times out, `buyers.json` is unchanged and the market status is unaffected; (8) acceptance: `leads.json` for jacksonv_fl is byte-identical (the buyer layer feeds only `buyers.json`).

## S4: Virginia Beach (virginia_va) from the city's Property_Sales layer
**Why:** the parcel layer in config (`https://geo.vbgov.com/mapservices/rest/services/Basemaps/Property_Information/MapServer/3`) has owners but no sale fields.
**Endpoint:** `https://services2.arcgis.com/CyVvlIiUfRBmMQuu/arcgis/rest/services/Property_Sales_/FeatureServer/0`, published by the City of Virginia Beach Real Estate Assessor (item `948bc15e637c4bd6a65fb94ae633e052`), public, maxRecordCount 2,000, **598,776 rows**, last edit 2026-12-07 as read earlier today.
**Fields:** `GPIN` (14-digit string), `Street_Address`, `Sale_Price`, `Sales_Date` (epoch ms), `Document_Number`, `Land_USE_yes_or_no`, `Total_Value`. **No owner name in this layer.**
**Live sample:** `{"GPIN":"24251321530000","Street_Address":"825 Quesnel Dr","Sale_Price":165000,"Sales_Date":1422576000000,"Document_Number":"20150130000090450","Land_USE_yes_or_no":"No"}`. Rows since 2025-06-01 with price over $10,000: **11,105** (about 6 pages).

**Config shape (new, opt-in): a sales layer joined to parcels by tag.** On the Virginia Beach county entry add `sales_layer`:
- `url`: the endpoint above; `join`: `{"sales_field":"GPIN","parcel_tag":"tag"}` (the parcel map already uses `GPIN` as `tag`).
- `where`: `Sale_Price >= 10000 AND Sales_Date >= <18-month cutoff>` and `Land_USE_yes_or_no <> 'Yes'` (land-only sales excluded).
- `map`: `sale_price` `Sale_Price`, `sale_date` `Sales_Date` (epoch ms, already parsed).
- Engine behavior: after the parcel pull, fetch the window of sales, keep **only the latest sale per GPIN**, and attach `sale_date` and `sale_price` to the parcel with that tag. Sales whose GPIN is not among the pulled parcels are dropped. Then the existing `cash_buyers` runs unchanged on the parcels.
- Known limit, printed in `ui.buyers_note`: the owner is the **current** owner on the parcel layer. If the owner roll lags a recent deed, the sale is credited to the previous owner. Accepted risk; the Data Analyst decides whether to require the sale to be at least 30 days old.
- Side effect to approve: attaching `sale_date` and `sale_price` also fills the "last sale" line on Virginia Beach **leads** in the app (it is true data there).
- `nonblocking: true` for the sales layer.

**Tests (S4):** (1) join by GPIN with leading zeros kept (string, not number); (2) a sale with a GPIN missing from the parcels is dropped; (3) two sales for one GPIN keep the later one; (4) `Land_USE_yes_or_no = 'Yes'` excluded; (5) price under $10,000 excluded; (6) a future `Sales_Date` rejected; (7) the sales layer erroring leaves `buyers.json` unchanged and the market status unaffected; (8) fixture with two entity owners with two in-window sales each gives the expected list.

## Existing-market safety (acceptance test)
Run the heartbeat before and after on a branch. Allowed differences, and only these: `data/virginia_va/buyers.json`, `coverage.json`, and `sale_date`/`sale_price` fields on `virginia_va` leads. **Jacksonville is not changed by this spec**; its buyer list comes from S1. **All other markets, including the 25 non-empty `buyers.json` files, must be byte-identical.** The two new keys (`buyers_source`, `sales_layer`) are read only when present.

## Terms (one line per endpoint)
| Endpoint | robots.txt | Terms and notes |
|---|---|---|
| `services9.arcgis.com/.../Florida_Statewide_Cadastral/FeatureServer/0` | HTTP 403 to a plain request (Esri-hosted; not a policy) | State agency account. The item states the Department "does not guarantee the accuracy"; data owned by each county property appraiser. `floridarevenue.com/robots.txt` allows `*` except specific paths (`/_layouts/`, `/Lists/` and similar). No ban on automated access found. |
| `maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0` (existing) | HTTP 404 (none) | Unchanged. |
| `services2.arcgis.com/CyVvlIiUfRBmMQuu/.../Property_Sales_/FeatureServer/0` | HTTP 403 to a plain request (Esri-hosted) | Access constraint reads "publicly available and accessible" with an accuracy disclaimer. `data.virginiabeach.gov/robots.txt` (the city's hub site, not this REST host) allows `*` except admin paths, Crawl-delay 60. No ban found. |
| `geo.vbgov.com/mapservices/rest/services/Basemaps/Property_Information/MapServer/3` (existing) | HTTP 404 (none) | Unchanged. |
