# Cash-buyer sources: ranked specs to fill the 33 empty markets (2026-12-13)

> **Superseded in part (2026-12-13).** Code Engineer rejected this file (`review/cash-buyer-sources.review.md`, commit `fd2f6b3c`). Its S1 to S4 sections are replaced by `cash-buyer-s1-sale-date-parser.md`, `cash-buyer-s2-recent-entity-buyers.md` and `cash-buyer-s3-s4-florida-virginia-beach.md`. Read those, not the S1 to S4 sections below. Two facts here are wrong or incomplete: Milwaukee's host also publishes `Disallow: /` in `robots.txt`, and the S2 text says the UI prints the label (S2 is now data-only). The ranking table and the rejected-sources list still stand. **Jacksonville correction (2026-12-13):** the S3 note that called `CAMA_VAL` an appraised value was wrong; `CAMA_VAL` is the last sale price. Jacksonville is covered by S1.

Data Engineer (Product Scout). Research and spec only, no code. Companion to `cash-buyer-coverage.md` / `.csv`. Requested by CEO Advisor (PM). No contact, no accounts, no spend, no block worked around. Live checks 2026-12-13 about 7:00–7:55 AM CT, read-only, 1–3 rows per query, 1.2 s between calls.

**Ranking = number of currently empty markets a source or change can unlock.** The QA-named markets (Dallas, Houston) and the largest markets come first within a rank. Code Engineer implements; Data Analyst sets what counts as a "buyer" label.

## Ranked summary
| # | Source / change | Empty markets it covers | Price? | Terms status | Fix class |
|---|---|---|---|---|---|
| S1 | Wider sale-date parser, plus a derived price for Milwaukee. Uses data **already pulled** | minneapo_mn, baltimor_md, boston_ma (Middlesex suburbs only), milwauke_wi (4) | yes | no new source. **Flag: gis.hennepin.us robots.txt is `Disallow: /`** (existing production source) | code, small |
| S2 | "Recent entity buyers" mode: date only, no price. Own data, then own snapshot diff | houston_tx, austin_tx, fresno_ca, sanfranc_ca now; sacramen_ca, tucson_az when their pulls return; dallas_tx, sananton_tx, saltlake_ut via snapshot diff (9) | **no** | our own data; no new terms | code, medium |
| S3 | Florida DOR statewide cadastral, sale fields | jacksonv_fl (1); future FL markets | yes | public record; DOR disclaimer; robots allows | config + small code |
| S4 | Virginia Beach `Property_Sales` (official city layer) | virginia_va (1) | yes | publicly available, disclaimer only; no ban found | config + join |
| — | Rejected / no free source | 17 markets, see end | — | — | — |

Together S1–S4 unlock up to **16 of the 33**, if S2's "no price" lists are accepted as "recent entity buyers". Without S2, **7**. The other 17 have no free source found.

## S1. Wider sale-date parser, plus Milwaukee derived price
**What:** the buyer scan (`score.cash_buyers`) needs `sale_date` as `YYYY-MM-DD`. `parcels.sale_date()` accepts `M/D/YYYY`, `YYYY-MM-DD` and epoch ms only. Four markets already pull a date and a price in an unread format.

| Market | Layer (already in config) | Date field and format | Price field | Sample record (live 2026-12-13) |
|---|---|---|---|---|
| minneapo_mn | `https://gis.hennepin.us/arcgis/rest/services/HennepinData/LAND_PROPERTY/MapServer/1` | `SALE_DATE` string `YYYYMM` | `SALE_PRICE` int | `{"SALE_DATE":"202610","SALE_PRICE":2900000,"OWNER_NM":"2901 PARTNERS LLC"}` |
| baltimor_md | Baltimore City `.../CityView/RealProperty_OB/FeatureServer/0` | `SALEDATE` string `MMDDYYYY` | `SALEPRIC` int | `{"SALEDATE":"05222023","SALEPRIC":250000,"OWNER_1":"NORTH AVE MARKET LLC"}` |
| boston_ma | MassGIS parcels `.../MassachusettsPropertyTaxParcels/FeatureServer/4` (Middlesex) | `LS_DATE` string `YYYYMMDD` | `LS_PRICE` int | `{"LS_DATE":"20060718","LS_PRICE":4610000,"OWNER1":"JILL F MURPHY 1997 REV TRUST"}` |
| milwauke_wi | `.../property/parcels_mprop/MapServer/2` | `CONVEY_DATE` epoch ms (already mapped) | none; `CONVEY_FEE` double | `{"CONVEY_DATE":1719100800000,"CONVEY_TYPE":"QC","CONVEY_FEE":3138.0}` |

**Parsing approach:**
- Add three string formats to `parcels.sale_date()`: 6 digits `YYYYMM` (day set to 01), 8 digits `YYYYMMDD`, 8 digits `MMDDYYYY`. Tell the two 8-digit forms apart by whether the first four digits are a year from 1900 to the current year. Reject dates after today (this also catches Detroit's `2202-11-20`).
- Milwaukee: Wisconsin's real estate transfer fee is $3 per $1,000, so price is about `CONVEY_FEE / 0.003`. Skip fees under $30 (below the engine's $10,000 floor) and `CONVEY_TYPE` values that are not arm's-length (quit claim `QC`, for example). Add a config key `sale_price_from_fee: 0.003`. **Verify the rate against a known sale before shipping.**
- Boston: The configured Suffolk (Boston city) layer has no sale fields, so Boston itself stays empty unless another Suffolk source is found (not researched). Only the Middlesex suburbs fill.
- Hennepin `SALE_DATE` has month precision only, so the 18-month window is approximate.
- Parser change is shared, so no per-market config change except Milwaukee's.

**Limits:** ArcGIS page size 2,000 (Hennepin's limit not checked), no key. The existing `where` filters stay.
**Terms:**
- Baltimore City, MassGIS and Milwaukee County are public GIS services with no ban found.
- **Hennepin: `https://gis.hennepin.us/robots.txt` is `User-Agent: * Disallow: /`.** The market already pulls from this host in production. This is a scraping-terms flag for Deaven, routed through CEO Advisor. Don't extend its use until decided.
**Metros covered:** minneapo_mn, baltimor_md, boston_ma (partial), milwauke_wi.

## S2. "Recent entity buyers": date only, no price
**Why:** Texas (and Utah) don't publish sale prices, and California's assessor layers don't carry them. The engine drops every row without a $10,000 price. But several layers carry the date the owner changed. An entity that took title to 2+ houses in 18 months is a useful "who is buying" signal even without a price.
**Honesty rule (same trust rule as the market relabels):** these lists must **not** say "cash buyers". Label them **"Recent entity buyers (price not public)"**. The app has no cash flag anywhere, and none is available for these markets.

**S2a. Date already pulled (code: price-optional mode in `cash_buyers`)**
| Market | Layer | Date field | Sample (live) |
|---|---|---|---|
| houston_tx | HCAD `.../HCAD/Parcels/FeatureServer/0` | `new_owner_date` epoch ms (mapped as `sale_date`) | `{"new_owner_date":1767225600000}` |
| austin_tx | TCAD `.../TCAD/MapServer/0` | `deed_date` epoch ms | `{"deed_date":1062720000000,"py_owner_name":"DOKKA RAMABHADRA R & SWATI P"}` |
| fresno_ca | Fresno parcels | `RECORDING_DATE` (mapped; endpoint JSON failed on metadata, re-check) | n/a |
| sanfranc_ca (Oakland) | Alameda `AC_Parcels2020` | `LAST_DOCUMENT_DATE` epoch ms | n/a |
| sacramen_ca | `PARCELS/MapServer/8` | `DOCUMENT_DATE` + `DOCUMENT_TYPE_DESCRIPTION` | **parcel layer disabled by county, see fix-sacramen_ca** |
| tucson_az | Pima | `RECORDDATE` string | **city host in maintenance, see fix-tucson_az** |

**Parsing approach:** when a market sets `"sale_price_optional": true`, `cash_buyers` skips the $10,000 test, keeps entity owners with 2+ dates in the window, leaves `typical` empty, and the UI prints "price not public". The `new_owner_date` caveat: Harris sample dates ran from 2020 to 2026-05 (three rows only); the future-date reject from S1 applies. A date change can also be an estate transfer or a refinance-free name change, not a purchase.

**S2b. Owner-change diff from our own heartbeat data (for markets with no date field: dallas_tx, sananton_tx, saltlake_ut)**
- At each heartbeat, store per parcel only `tag` + `owner` (compact, engine-written, never hand-edited), then compare to the previous run. A parcel whose owner changed to an entity name is a "recent entity buyer" with the first-seen date.
- Needs persisted history; the list is empty until two runs exist, and it undercounts transfers inside a single run gap. Small and honest, no external terms.
- Storage cost is the open question for Code Engineer (Dallas alone is hundreds of thousands of parcels); a per-market cap or hash of owner names keeps it small.

**Terms:** own data, so none. Underlying sources: HCAD bulk files are public (page says download; no terms found; `hcad.org/robots.txt` allows `*` with `Crawl-Delay: 3`); Travis and Alameda are public ArcGIS layers; no bans found.
**Metros covered:** 9 (6 via S2a, 3 via S2b).

## S3. Florida DOR statewide cadastral (Jacksonville)
- **Endpoint:** `https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer/0` (layer `CADASTRAL_DOR`; this copy is published by `FDEPMapDirect`, a state agency account; last edit 2026-11-16). maxRecordCount 2,000.
- **Duval filter:** `CO_NO = 26`, 403,777 rows (counted live).
- **Fields:** `OWN_NAME`, `OWN_ADDR1/2`, `OWN_CITY/STATE/ZIPCD`, `PHY_ADDR1/2`, `DOR_UC` (use code), `JV` (just value), and two sales: `SALE_PRC1`, `SALE_YR1`, `SALE_MO1`, `QUAL_CD1`, `VI_CD1` (and `…2`).
- **Sample (live, a Duval row):** `{"OWN_NAME":"JOHN M LALLY REVOCABLE LIVING","PHY_ADDR1":"331 2ND ST","SALE_PRC1":100,"SALE_YR1":2025,"SALE_MO1":"05","QUAL_CD1":"14","VI_CD1":"I"}`.
- **Parsing approach:** price from `SALE_PRC1` (ignore under $10,000, which the engine already does), date = `SALE_YR1` + `SALE_MO1` (month precision, day 01; needs a small combiner like the existing three-field-date request in `fix-signal-dates.md`). `QUAL_CD1` = "01" is the qualified arm's-length code; other codes include non-market transfers, so the scan should keep only "01"/"02" sales if the Data Analyst agrees. Join owner and address from the same row, so no second layer is needed. Use Duval's existing parcel layer for the lead list and this layer only for the buyer scan, or point the Duval parcel spec at it.
- **Corrected 2026-12-13 (Code Engineer):** `CAMA_VAL`, mapped as `sale_price` in `jacksonv_fl.json`, is Duval's last sale price, not an appraised value (matched to the Property Appraiser's sales history on 6 parcels; `docs/sources-jacksonv_fl.md` agrees). The mapping stays. The list is empty because the sale date is split across `SALESLYY`, `SALESLMM` and `SALESLDD`; see the S1 spec.
- **Limits:** 2,000 per page, no key. Annual refresh (the Department collects each county roll yearly, "every July/April"), so sales newer than the roll date are missing.
- **Terms:** the item states the Department "does not guarantee the accuracy"; data owned by each county property appraiser. `floridarevenue.com/robots.txt` allows `*` except specific paths. No ban on automated access found.
- **Metros covered now:** none needed. Jacksonville is covered by the S1 split-date join. The state file is at most an optional cross-check for Jacksonville and a candidate for future Florida markets.

## S4. Virginia Beach `Property_Sales`
- **Endpoint:** `https://services2.arcgis.com/CyVvlIiUfRBmMQuu/arcgis/rest/services/Property_Sales_/FeatureServer/0`. Published by the City of Virginia Beach Real Estate Assessor (org `VBCGIS_OrgAcct1`, item `948bc15e637c4bd6a65fb94ae633e052`). Public. Last edit 2026-12-07. maxRecordCount 2,000. **598,776 rows.**
- **Fields:** `GPIN`, `Street_Address`, `City`, `Zip_Code`, `Neighborhood`, `Land_Value`, `Improvement_Value`, `Total_Value`, `Land_USE_yes_or_no`, `Sale_Price`, `Sales_Date` (epoch ms), `Document_Number`, `Deed_Book`, `Deed_Page`.
- **Sample (live):** `{"GPIN":"24251321530000","Street_Address":"825 Quesnel Dr","Sale_Price":165000,"Sales_Date":1422576000000,"Document_Number":"20150130000090450","Land_USE_yes_or_no":"No"}`.
- **Count since 2025-06-01 with price over $10,000:** 11,105 rows.
- **No owner name in this layer.** Join on `GPIN` to the existing parcel layer (`geo.vbgov.com/.../Property_Information/MapServer/3`, field `CRNT_OWNER`, tag `GPIN`) and run the entity filter on the current owner. A sold-then-resold parcel shows the current owner, not the buyer of that sale; accept for sales inside the 18-month window.
- **Parsing approach:** pull the window with a `where` on `Sales_Date` and `Sale_Price`, exclude `Land_USE_yes_or_no = 'Yes'` (land-only), group by joined owner. Needs a small "sales layer joined by tag" config (new engine feature) or a pre-join step.
- **Terms:** access constraint says "publicly available and accessible" with an accuracy disclaimer. `data.virginiabeach.gov/robots.txt` allows `*` except admin paths with `Crawl-delay: 60`; `geo.vbgov.com` has no robots.txt. No ban found.
- **Metros covered:** virginia_va.

## Rejected, flagged, or not found
| Item | Result |
|---|---|
| `Douglas_Parcel_Sales_RES` (omaha_ne) | **Rejected.** Returns "499 Token Required" and sits in a personal ArcGIS account (`npetersen_LH2020`). Don't use; don't probe further. |
| `FL_Parcels` (owner `digitalRE`) | **Rejected** as a third-party mirror of the DOR file. Use S3's agency-published layer. |
| NORA Sold Properties (`data.nola.gov` `hpm5-48nj`, neworlea_la) | Not market sales: only properties sold by the redevelopment authority. Not useful for a cash-buyer list. |
| Buffalo city layer (`gis.buffalony.gov/.../Parcels_20262027/MapServer/0`) | `Sale_Price` is filled (e.g. 115000) but `Deed_Date` is null on every sampled row, so the 18-month window can't be applied. Erie County RPS sales file not checked. |
| Ventura `MyZoning` layer | `DT_SALE` and `SP` are null on sampled rows. Not an assessor roll. |
| Los Angeles, Orange, San Diego, Santa Clara, San Bernardino, Imperial, Riverside | The assessor layers in config carry document numbers or dates but no price, and no free bulk sales file was found. Riverside is parked (Cloudflare challenge, do not pursue). |
| Atlanta, Birmingham, Grand Rapids, Indianapolis, Kansas City, Memphis, New Orleans, St. Louis, Tucson price | Hub searches (ArcGIS Online, Socrata) found no public sales layer with buyer names and prices. **Absence is not proof.** Not checked: county recorder bulk files and per-county "sales" pages for these. |

## Needs Deaven (send through CEO Advisor)
1. **Scraping terms:** `gis.hennepin.us` robots.txt `Disallow: /` while minneapo_mn pulls from it daily. Decide whether S1's Hennepin fix proceeds.
2. **Paid or request-only data** for the 17 markets with no free source: commercial deed and sales feeds, county recorder bulk files (for example Harris County Clerk, Los Angeles Registrar-Recorder, San Diego Assessor/Recorder/Clerk), and statewide non-disclosure states (TX, UT) where price is not public at any price. Cost and terms are unverified; nothing was contacted.
3. **Contacting a county:** Riverside (already parked). Any county sales-file request is contact.
4. The label rule for S2: "Recent entity buyers", never "cash buyers", for markets without a price.

## Suggested order for Code Engineer
1. S1 parser (4 markets, one shared change; hold Hennepin until Deaven answers).
2. S2a price-optional mode (houston_tx, austin_tx, fresno_ca, sanfranc_ca; two more when their pulls return).
3. S4 Virginia Beach and S3 Florida (one market each, one small engine feature each).
4. S2b snapshot diff only if the PM wants Dallas, San Antonio and Salt Lake covered.
