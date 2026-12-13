# Cash-buyer coverage inventory, all 58 markets (2026-12-13)

Data Engineer (Product Scout). Research and spec only, no code. Requested by CEO Advisor (PM) after QA found "Who buys here" empty in Dallas, Houston and others.

Evidence: `origin/main` at `5bf005a0` (heartbeat data from 2026-12-13 7:50 AM CT), every `data/<market>/buyers.json`, every `sfdeals/metro/configs/<market>.json`, and the live site (`/data/<market>/buyers.json` for phx, miami_fl, raleigh_nc, dallas_tx, houston_tx matched main). Live layer metadata and 1–3 row samples on 2026-12-13, about 7:00–7:55 AM CT. Machine-readable table: `cash-buyer-coverage.csv`.

## Result
**25 of 58 markets have a non-empty buyer list** (22 with 10 or more buyers, 3 thin with fewer than 10: oklahoma_ok 3, providen_ri 4, sf 2). **33 are empty.** QA's 4 of 14 is a sample; the 4 it found (Cleveland, Phoenix, Philadelphia, Detroit) are all present on main.

## How the app gets "Who buys here"
1. `sfdeals/metro/score.py` `cash_buyers(parcels, months=18, min_buys=2)` runs inside `score.run` and calls `save("buyers.json", ...)`. It groups the **parcels the market already pulled** by owner name and keeps an owner when:
   - `sale_date` is within the last 18 months, compared as a text string (`d < since` drops older rows);
   - the owner name matches `ENTITY` and does not match `GOVBANK` or `BUILDER`;
   - `sale_price` is at least $10,000 (a missing price counts as 0, so it is dropped);
   - the owner has **2 or more** qualifying purchases.
   The list is sorted by purchases and cut to 150. Record: `name, buys, typical (median price), last (date), mail`.
2. `sale_date` and `sale_price` come from each config's parcel `map` (`sale_date`, `sale_price` keys). `parcels.sale_date()` parses only `M/D/YYYY`, `YYYY-MM-DD`, and an epoch-ms number; anything else becomes an empty date, so the row never counts.
3. The list is limited to the parcels the config's `where` already selects (usually absentee or out-of-state owners), so it undercounts buyers who live in state.
4. The Next app reads `/data/<market>/buyers.json` (`web/components/Assistant.tsx`, `BuyersMini`, "Who buys here?"). An empty array shows "No buyer list for this market yet." The classic app (`index.html` `buyersView`) reads the same file and prints the config's `buyers_h`, `buyers_note` and `buyers_empty` text. `web/app/page.tsx` advertises "Cash buyers from deed records".
5. **"Cash" is not verified anywhere.** The code has no mortgage or cash flag. It treats a repeat entity buyer with a recorded price as a cash buyer. Texas-style lists with no price can only say "recent entity buyer".

## Markets with a list (25)
| Market | Buyers | Coverage | Source: sale date / price field | Newest purchase | Note |
|---|---|---|---|---|---|
| cincinna_oh | 99 | present | Hamilton auditor SALDAT/SALAMT | 2026-12-10 |  |
| clevelan_oh | 150 | present | Cuyahoga last_transfer_date/last_sales_amount | 2026-11-23 |  |
| clt | 150 | present | Mecklenburg dte_dateofsale/amt_price | 2026-12-09 |  |
| columbus_oh | 150 | present | Franklin SALEDATE/SALEPRICE | 2026-12-11 |  |
| denver_co | 112 | present | Denver SALE_DATE/SALE_PRICE | 2026-12-07 |  |
| detroit_mi | 150 | present | Wayne sale_date/amt_sale_price | 2202-11-20 | newest purchase date 2202-11-20 is a typo year in the source; fix needed (year > today should be dropped) |
| greenvil_sc | 95 | present | Greenville DEEDDATE/SLPRICE | 2026-11-17 |  |
| hartford_ct | 50 | present | Capitol region Sale_Date/Sale_Price | 2026-11-02 |  |
| lasvegas_nv | 150 | present | Clark DOCDATE/SALEPRICE | 2026-12-04 |  |
| louisvil_ky | 150 | present | Jefferson TRANSFER_DATE1/CONSIDERATION1 | 2026-07-14 |  |
| miami_fl | 150 | present | Miami-Dade DATEOFSALE_UTC/PRICE_1 | 2026-11-23 |  |
| newyork_ny | 28 | present | Brookhaven LAST_SALE_DATE/LAST_SALE_PRICE | 2026-10-20 |  |
| oklahoma_ok | 3 | thin | Oklahoma RecordedDate/SalePrice | 2026-12-03 | thin: under 10 buyers |
| orlando_fl | 150 | present | Orange FL SALE_DATE/SALE_ADJ_VALUE | 2026-10-27 |  |
| philadel_pa | 150 | present | Philadelphia sale_date/sale_price | 2026-10-06 |  |
| phx | 150 | present | Maricopa SALE_DATE/SALE_PRICE | 2026-11-01 |  |
| pittsbur_pa | 36 | present | Allegheny saledate/saleprice | 2025-11-19 | newest purchase 2025-11-19 is 13 months old: layer may not be refreshed |
| portland_or | 76 | present | Multnomah SALE_DATE/SALE_PRICE | 2026-10-26 |  |
| providen_ri | 4 | thin | Providence SaleDate/SalePrice | 2026-06-22 | thin: under 10 buyers |
| raleigh_nc | 147 | present | Wake SALE_DATE/TOTSALPRICE | 2026-12-04 |  |
| rocheste_ny | 110 | present | Monroe SALE_DATE/SALE_PRICE | 2026-11-06 |  |
| seattle_wa | 150 | present | King SaleDate/SalePrice | 2026-12-02 |  |
| sf | 2 | thin | Sioux Falls sheriff sale results (hand-coded) | 2026-12-02 | thin: under 10 buyers |
| tpa | 150 | present | Hillsborough SALE1_DATE/SALE1_PRC | 2026-11-30 |  |
| washingt_va | 59 | present | DC SALEDATE/SALEPRICE | 2026-12-02 |  |

The `buyers_file_last_commit_ct` column in the CSV is the last time the file's content changed (the file is only committed when it changes), not the last heartbeat.

Data quality notes: Detroit's newest date `2202-11-20` is a typo year that survives the text comparison; Pittsburgh's newest purchase is 13 months old. Date column is the newest `last` value in `buyers.json`; the file is rewritten at each heartbeat.

## Empty markets (33)
Fix classes: **parser (code)** = data is already pulled and a date or price format is not read; **code (date-only mode)** = a date exists but no price; **new source** = a free public layer exists but is not wired; **no free source found** = hub searches found none (absence is not proven); **paid or request** = needs money, a request to the county, or terms review; **blocked** = the market's parcel pull is itself down.

| Market | Why empty | Fix class | Best source |
|---|---|---|---|
| atlanta_ga | Fulton parcel layer has no sale date or price | no free source found | none found (Hub search only) |
| austin_tx | Texas does not disclose sale prices. Travis layer has deed_date (epoch ms) but no price | code (date-only mode) | S2 recent entity buyers, date only |
| baltimor_md | Baltimore City SALEDATE is "MMDDYYYY" (e.g. 05222023) with SALEPRIC present; parser does not read it (config buyers_empty says so). Baltimore County layer has no sale fields | parser (code) | S1 sale-date parser: add MMDDYYYY |
| birmingh_al | Jefferson parcel layer has no sale fields (RecordYear only); city server also down | no free source found | none found (Hub search only) |
| boston_ma | Middlesex LS_DATE is "YYYYMMDD" (e.g. 20060718) with LS_PRICE present; parser does not read it. Suffolk (Boston city) layer has no sale fields, so Boston itself stays empty | parser (code) + new Suffolk source | S1 sale-date parser: add YYYYMMDD (Middlesex suburbs only) |
| buffalo_ny | City layer has Sale_Price populated but Deed_Date is null on every sampled row, so no date to window on | no free date | none found; Erie County RPS sales file not checked |
| dallas_tx | Texas does not disclose sale prices. Dallas layer has no sale or deed date fields | no free date or price | S2 owner-change diff from our own heartbeat snapshots (needs history) |
| fresno_ca | Fresno layer has RECORDING_DATE but no price; California price is not in the roll | code (date-only mode) | S2 recent entity buyers, date only |
| grandrap_mi | Kent parcel layer has no sale fields | no free source found | none found (Hub search only) |
| houston_tx | Texas does not disclose sale prices. Harris layer has new_owner_date (epoch ms) but no price; config maps sale_date only | code (date-only mode) | S2 recent entity buyers, date only (no cash claim) |
| imperial_ca | Imperial layer has DocumentNo only; no price | paid or request | none found free |
| indianap_in | Marion layer has no sale fields | no free source found | none found (Hub search only) |
| jacksonv_fl | Split date fields (S1): the Duval layer has the last sale price in `CAMA_VAL` (already mapped as `sale_price`) but the sale date is split across `SALESLYY`, `SALESLMM` and `SALESLDD` (4-digit year), which the parser does not combine, so no row has a date | parser (code): split date fields (S1) | S1 split-date join (`cash-buyer-s1-sale-date-parser.md`); no new source needed |
| kansasci_mo | Kansas City layer has no sale fields | no free source found | none found (Hub search only) |
| losangel_ca | LA assessor roll in the layer has no sale fields; free LA County sales file not found | paid or request | none found free; see Deaven items |
| memphis_tn | Shelby layer has no sale fields; county host speaks legacy TLS only | no free source found | none found (Hub search only) |
| milwauke_wi | Layer has CONVEY_DATE (epoch ms) and CONVEY_FEE but no price; config maps no sale_price | code (derive price) | S1b derive price = CONVEY_FEE / 0.003 (WI transfer fee is $3 per $1,000); skip fee < $30 |
| minneapo_mn | Hennepin SALE_DATE is "YYYYMM" (e.g. 202610); the sale-date parser reads only M/D/YYYY, YYYY-MM-DD and epoch ms, so every row has no date | parser (code) | S1 sale-date parser: add YYYYMM. Terms flag: gis.hennepin.us robots.txt is "Disallow: /" |
| neworlea_la | Orleans layer has no sale fields; only NORA disposals (hpm5-48nj) are published | no free source found | none found; NORA Sold Properties is government disposals only |
| omaha_ne | Douglas layer has no sale fields. Douglas_Parcel_Sales_RES exists but needs a token (499) and sits in a personal account | rejected source | none usable |
| orangeco_ca | Orange layer has document number only; no price | paid or request | none found free |
| riversid_ca | Parked: Cloudflare challenge on the county host (see fix-riversid_ca) | blocked (parked) | none; do not pursue |
| sacramen_ca | Layer has DOCUMENT_DATE and document type but no price; parcel layer is also disabled by the county (see fix-sacramen_ca) | blocked upstream | S2 after the parcel source is restored |
| saltlake_ut | Utah does not disclose sale prices; layer has no sale fields | no free source found | S2 owner-change diff (needs history) |
| sananton_tx | Texas does not disclose sale prices. Bexar layer has no sale or deed date fields | no free date or price | S2 owner-change diff (needs history) |
| sanberna_ca | San Bernardino layer has no sale fields | paid or request | none found free |
| sandiego_ca | San Diego layer has DOCDATE (string) but no price | paid or request | none found free |
| sanfranc_ca | Alameda (Oakland) layer has LAST_DOCUMENT_DATE but no price | code (date-only mode) | S2 recent entity buyers, date only (label: Oakland) |
| sanjose_ca | Santa Clara layer has Document_Number only; no price | paid or request | none found free |
| stl | St. Louis is hand-coded (sfdeals/stl); no buyer list: the page text says there is no free public list | no free source found | none found (Hub search only) |
| tucson_az | Pima layer has RECORDDATE (string) and DOCKET but no price; city host in maintenance (see fix-tucson_az) | blocked upstream | S2 date-only mode once the layer returns |
| ventura_ca | MyZoning layer DT_SALE and SP are null on sampled rows; layer is not an assessor roll | no free source found | none found |
| virginia_va | Parcel layer has no sale fields | new source (config + join) | S4 Virginia Beach Property_Sales (598,776 rows, Sale_Price, Sales_Date, GPIN) |

## Counts by fix class
The 25 of 58 non-empty and 33 empty totals are unchanged by the 2026-12-13 Jacksonville correction; only its fix class moved.

- Parser or small code change on data already pulled: **minneapo_mn, baltimor_md, boston_ma (Middlesex only), milwauke_wi, jacksonv_fl** (5). Corrected 2026-12-13: jacksonv_fl moved here from "new free source" after Code Engineer showed `CAMA_VAL` is the last sale price.
- New free source: **virginia_va** (Virginia Beach Property_Sales) (1).
- Date-only "recent entity buyers" mode (no price, no cash claim): **houston_tx, austin_tx, fresno_ca, sanfranc_ca** now; **sacramen_ca, tucson_az** once their parcel pulls return (6).
- Owner-change diff from our own snapshots (needs history): dallas_tx, sananton_tx, saltlake_ut (3).
- No free source found or paid: atlanta_ga, birmingh_al, buffalo_ny, grandrap_mi, indianap_in, kansasci_mo, memphis_tn, neworlea_la, omaha_ne, stl, ventura_ca, losangel_ca, orangeco_ca, sandiego_ca, sanjose_ca, sanberna_ca, imperial_ca (17), plus riversid_ca parked.

Specs and ranked sources: `cash-buyer-sources.md`.
