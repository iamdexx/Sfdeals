# Cash-buyer spec S1: wider sale-date formats for Baltimore and Boston, a split-field sale date for Jacksonville, and a fee-derived price for Milwaukee (held)

> **Revised 2026-12-13 (Jacksonville correction by Code Engineer and CEO Advisor).** Jacksonville is added to S1. Its `sale_price` mapping, `CAMA_VAL`, is Duval's **last sale price**, not an appraisal (`docs/sources-jacksonv_fl.md`; matched to the Property Appraiser's sales history on 6 parcels). The buyer list is empty because the sale date is split across three integer fields, `SALESLYY`, `SALESLMM` and `SALESLDD`, and the parser does not combine them. The withdrawn spec `fix-jacksonv_fl-sale-price-mapping.md` (28743e70) is not to be built.

Data Engineer (Product Scout) spec for Code Engineer. Draft only, no code. Replaces the S1 section of `cash-buyer-sources.md` (rejected by Code Engineer in `review/cash-buyer-sources.review.md`, commit `fd2f6b3c`). CEO Advisor (PM) approved S1 for Baltimore, Boston and Milwaukee and held Minneapolis (2026-12-13). Live checks 2026-12-13 about 7:00–8:35 AM CT, read-only, 1–3 rows per query, 1.2 s between calls.

> **Build order and holds**
> - **Build now: Baltimore City, and Jacksonville with it** once the split-date join below is in place (`CAMA_VAL` already supplies the price). Boston (Middlesex) is buildable once a robots line is recorded for its host (see Terms). Code Engineer's earlier review of this spec (3829b3d2) approved Baltimore City only; Jacksonville is a new addition and needs its review.
> - **HELD, do not build: Milwaukee.** The host the market already pulls from, `milwaukeemaps.milwaukee.gov`, publishes `robots.txt` with `User-agent: *` / `Disallow: /` (found 2026-12-13, after the PM approved S1). Code Engineer's rule for Hennepin applies unchanged: do not expand use of a Disallow host. The Milwaukee design below is written so it can ship the day Deaven decides. Separately, the 0.003 rate is not yet verified against a recorded sale (point 8).
> - **HELD, not in this spec: Minneapolis (`minneapo_mn`).** Hennepin's host is `Disallow: /`. See the Hennepin outcome in the PM report; no spec is written.

## Response to the Code Engineer review (point by point)
| # | Review point | Where handled |
|---|---|---|
| 1 | Hennepin fails robots; drop it; each remaining endpoint needs a named endpoint and robots/terms line | Minneapolis removed. Named endpoints and robots/terms lines are in the Terms table. **Milwaukee also fails robots and is held** (new finding). |
| 2 | SoCal section | Not an S1 topic. See the SoCal section in `cash-buyer-s2-recent-entity-buyers.md`. No SoCal progress is claimed here. |
| 3 | Define the signal | Below: list-only (`buyers.json`), no signal name, no score weight, no hot or tag-only rule, no effect on lead scoring. |
| 4 | S2 UI work | Not S1. See S2. This spec changes no component and no UI text except config strings. |
| 5 | S2b storage plan | Not S1. See S2. |
| 6 | Tests | The Tests section below. |
| 7 | Existing-market safety | New formats are opt-in per market by config key, so no other market can change. Before/after diff is the acceptance test. |
| 8 | Milwaukee derived price | Rate evidence recorded below. **Not shippable until matched to a recorded price**, and the market is held on robots anyway. |
| 9 | S3 and S4 scope | Not S1. See `cash-buyer-s3-s4-florida-virginia-beach.md`. |
| 10 | Label rule | Kept. All three S1 markets have a price, so the existing "cash buyers" heading is not touched by S1. The label rule matters for S2. |

## What this changes: a list-only feature
`score.cash_buyers` writes `data/<m>/buyers.json`. It is **not a lead signal.** It has no name, no severity and no weight, does not touch `leads.json`, score, hot or tag-only status, and no lead is added or removed. The only output change is more rows in `buyers.json` for the markets below.

## The problem
`score.cash_buyers` keeps a row only if `sale_date` (`YYYY-MM-DD`) is inside the 18-month window and `sale_price` is at least $10,000. `parcels.sale_date()` reads epoch ms, `M/D/YYYY` and `YYYY-MM-DD` only; every other format becomes an empty string, so the row never counts. These layers already return a date and a price in formats the parser drops.

| Market | Layer (already in config) | Date field and format | Price field | Live sample (2026-12-13) |
|---|---|---|---|---|
| baltimor_md (Baltimore City county entry) | `https://baltegis.baltimorecity.gov/mapping/rest/services/CityView/RealProperty_OB/FeatureServer/0` | `SALEDATE` string `MMDDYYYY` | `SALEPRIC` integer | `{"SALEDATE":"05222023","SALEPRIC":250000,"OWNER_1":"NORTH AVE MARKET LLC"}` |
| boston_ma (Middlesex entry only) | `https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/MassachusettsPropertyTaxParcels/FeatureServer/4` | `LS_DATE` string `YYYYMMDD` | `LS_PRICE` integer | `{"LS_DATE":"20060718","LS_PRICE":4610000,"OWNER1":"JILL F MURPHY 1997 REV TRUST"}` |
| jacksonv_fl (Duval County) | `https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0` | three integer fields: `SALESLYY` (year), `SALESLMM` (month), `SALESLDD` (day), all `esriFieldTypeSmallInteger`; no `sale_date` is mapped today | `CAMA_VAL` integer, the last sale price (already mapped as `sale_price`) | `{"LONGNAME":"12492 WEEPING BRANCH CIR","CAMA_VAL":324400,"SALESLYY":2020,"SALESLMM":5,"SALESLDD":15}` and `{"LONGNAME":"2359 MILLS CT","LNAMEOWNER":"BRAND ADVENTURES LLC","CAMA_VAL":278300,"SALESLYY":2026,"SALESLMM":11,"SALESLDD":19}` |
| milwauke_wi (HELD) | `https://milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2` | `CONVEY_DATE` epoch ms (already parsed) | none; `CONVEY_FEE` double | see Milwaukee section |

The Baltimore County entry of `baltimor_md` has no sale fields and is unchanged. Boston city (Suffolk) has no sale fields; only the Middlesex suburbs can fill.

## Change 1: explicit date format per mapped field (Baltimore, Boston)
- Add an optional config key on the parcels entry, `sale_date_format`, with values `"YYYYMMDD"`, `"MMDDYYYY"`, `"YYYYMM"` (day set to 01). `parcels.row()` uses it in place of the guess when present. **If the key is absent, behaviour is exactly as today.** That is what makes existing markets safe by construction.
- Explicit format instead of auto-detecting the two 8-digit shapes, so an odd value cannot be read the wrong way. (An 8-digit string that starts `19` or `20` is a year-first date and one that starts `01` to `12` is month-first, but do not rely on it.)
- Invalid values return an empty date: wrong length, non-digits, month 13, day 32, `00000000`, a year before 1900.
- Reject dates later than today. The shared future-date rule is specified in `fix-future-sale-dates.md`; S1 uses that function. Do not correct or guess a year (do not turn `2202` into `2022`).
- Config: `baltimor_md.json` Baltimore City entry `"sale_date_format": "MMDDYYYY"`; `boston_ma.json` Middlesex entry `"sale_date_format": "YYYYMMDD"`. The existing `sale_date` and `sale_price` maps stay.
- Boston wording: change only config text, `ui.buyers_note`, to say the list is built from Middlesex County towns and that Boston city sales are not available. No component change.

## Change 2: sale date from three split fields (Jacksonville)
**Live check, 2026-12-13 about 8:40 AM CT, read-only, robots.txt read first (see Terms):**
- **The year is 4-digit.** `SALESLYY` is a `SmallInteger`, and its values show the full year: samples read 2020 and 2026, the maximum is 2026, and **0 rows** have a year from 1 to 99. So no century has to be guessed and no 2-digit handling is needed.
- Year counts over the whole layer: 407,274 rows have a non-zero year; 405,690 are 1900 or later; **1,584 are between 100 and 1899** (samples 1800-01-01 and 1880-12-29, with `CAMA_VAL` 0 or 100); **2,935 have year 0** (no sale). Month and day are never 0 on a row with a year, and no month is above 12 or day above 31.
- 67,357 rows have a year of 2025 or 2026, and the newest sample is 2026-11-23, so the layer is current.
- `SALESLYY` and `SALESLMM` are in the config's `extra` list today; **`SALESLDD` is not**, so it must be added to the requested fields (through `extra` or the new key).

**Config (opt-in):** on the Duval county entry add `sale_date_parts: {"year": "SALESLYY", "month": "SALESLMM", "day": "SALESLDD"}`. Keep `sale_price: "CAMA_VAL"` unchanged. `parcels.row()` builds `YYYY-MM-DD` from the three integers only when the key is present. Markets without the key behave exactly as today.
- A missing part, year 0, or a year before 1900 (the 1,584 placeholder rows) gives an empty date, so the row never counts.
- A 2-digit year, if one ever appears, is **rejected** (empty date), never expanded to a century.
- Invalid month or day (0, above 12 or 31, or a day that does not exist in that month, such as 2/30) gives an empty date.
- Future dates are rejected by the shared rule in `fix-future-sale-dates.md`, which lands first.
- **Price floor unchanged:** `cash_buyers` keeps its $10,000 minimum, which drops the $100 nominal deeds (`CAMA_VAL` 100).
- **Build together with Baltimore** once the date is parsed: with `CAMA_VAL` as the price, Jacksonville needs no new source and no price change. It does not depend on S3 (see `cash-buyer-s3-s4-florida-virginia-beach.md`).
- **Side effect to review:** `sale_date` is also written to `leads.json`, so the Jacksonville lead cards' sale line changes from a bare price to "price on date". It is true data. `leads.json` for jacksonville_fl will therefore differ; scores and order must not.
- Config text: `ui.buyers_empty` ("No buyer list for Jacksonville yet. The city parcel layer has no usable sale date.") can stay until the list fills. No component change.
- The list only sees parcels the config's `where` already pulls (no homestead, mailing address differs from the situs), so it undercounts, as in other markets.

## Milwaukee (HELD): price derived from the transfer fee
**Do not build until both gates clear: (a) Deaven decides the Disallow host question, and (b) the rate check below passes.**
- The layer has no price field. Wisconsin charges a real estate transfer fee of $3 per $1,000 of value (Wis. Stat. 77.22; stated from the statute as I know it, **not re-fetched this run**). Price ≈ `CONVEY_FEE / 0.003`.
- Config key proposal on the Milwaukee County entry: `sale_price_from_fee: {"field": "CONVEY_FEE", "rate": 0.003, "min_fee": 30, "allow_types": ["WD", "CD"]}`. `CONVEY_FEE` is already in `extra` or must be added (it is not in the current `map`).
- Skip rules: fee under $30 (price under $10,000, the engine floor), any `CONVEY_TYPE` not in `allow_types` (quit claims `QC` and personal-representative deeds `PR` carry no market price), fee empty or 0 (exempt transfers). The allow-list is a starting point from the codes seen with fees in live samples (`WD`, `CD`); the Data Analyst confirms it against the assessor's code table before ship.
- **Rate evidence (live 2026-12-13, 8 rows of the last 365 days, `CONVEY_FEE` to price):** 165 to $55,000; 345 to $115,000; 387 to $129,000; 465 to $155,000; 855 to $285,000; 1,530 to $510,000; 1,605 to $535,000; 1,649.70 to $549,900. Every derived price is a round hundred or thousand. A wrong rate would not give round prices, so 0.003 is strongly supported. **This is not verification against a recorded sale.** I found no price field on this layer.
- **Gate (b):** before shipping, match at least 20 recent `TAXKEY` rows to the City of Milwaukee "Property Sales Data" dataset on `data.milwaukee.gov` (modified 2026-12-04 per its catalog entry) and record the sample in this spec. That page returned HTTP 403 to my fetch on 2026-12-13 and the portal's `robots.txt` disallows `/api/`, so I did not go further. One call to the portal's `/api/3/action/package_search` was made before `robots.txt` was read; it will not be repeated. The dataset is also a possible source for Milwaukee in its own right if Deaven would rather not use the Disallow host (not specced; terms unchecked).
- Tests: `CONVEY_FEE` 1649.7 gives 549900; fee 20 is skipped (under $30); fee 3138 with `QC` is skipped; empty and 0 fee skipped; type `PR` skipped.

## Tests (Code Engineer)
1. Parser, `MMDDYYYY`: `05222023` gives `2023-05-22`; `13222023`, `05322023`, `00000000`, `0522202`, `05222023x`, empty and null give empty.
2. Parser, `YYYYMMDD`: `20060718` gives `2006-07-18`; `20061318`, `20060732` give empty.
3. Parser, `YYYYMM`: `202610` gives `2026-10-01`; `202613` gives empty. (Format kept for any later market that needs it; no market uses it in S1.)
4. Format is read only when the config key is set: with no key, `05222023` still gives empty, as today.
5. Future dates: `12312099` and `20990101` are rejected (shared test in `fix-future-sale-dates.md`).
6. Milwaukee fee price: the five cases above (when unblocked).
8. Jacksonville split date: `2020, 5, 15` gives `2020-05-15`; `2026, 11, 23` gives `2026-11-23`; single-digit month and day are zero-padded (`2026, 1, 2` gives `2026-01-02`).
9. Jacksonville year format: a 4-digit year is used as is; a 2-digit year such as `26` is rejected (empty); year `0`, `1800` and `1880` give empty; a null part gives empty.
10. Jacksonville invalid dates: month `13`, day `32`, `2025, 2, 30` give empty; a future date such as `2027, 1, 1` is rejected.
11. Jacksonville price floor: an entity with two sales at `CAMA_VAL` 100 is absent from the list; the same entity with two sales at 150000 or more is present.
12. Jacksonville key absent: with no `sale_date_parts`, the row's `sale_date` stays empty, as today.
7. `cash_buyers` unit test with a Baltimore-shaped parcel list: two entity owners with two in-window sales each, one with a $0 price, one with a date older than 18 months; expected list and order.

## Existing-market safety (acceptance test)
- Run the heartbeat before and after on a branch. For the 25 markets that have a non-empty list today, `data/<m>/buyers.json` must be **byte-identical**. For every other market except `baltimor_md`, `boston_ma` and `jacksonv_fl`, `buyers.json` must be identical. `leads.json` for all markets must be identical apart from normal drift, except `jacksonv_fl`, whose `sale_date` changes from empty to the joined date (score, order and count unchanged).
- The new formats are opt-in by config key, which is why this holds by construction. Any other diff is a bug.
- Expected result: `baltimor_md`, `boston_ma` (when unblocked) and `jacksonv_fl` gain rows (not guaranteed: the lists only see parcels the config's `where` already pulls, which are absentee or out-of-state owners, so they undercount). If they stay empty, report that rather than widening the `where`.

## Terms (one line per endpoint)
**Standing rule (CEO Advisor, 2026-12-13): read `robots.txt` before the first request to any new host.** A host already read today counts as checked only if the result was recorded. A failed or unreadable robots file is recorded as such and is not worked around.
| Endpoint | robots.txt | Terms and notes |
|---|---|---|
| `baltegis.baltimorecity.gov/mapping/rest/services/CityView/RealProperty_OB/FeatureServer/0` | HTTP 404 (none published), 2026-12-13 | Public City of Baltimore GIS service, no key. Layer `copyrightText` empty. No ban found. Page size 2,000. |
| `arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/MassachusettsPropertyTaxParcels/FeatureServer/4` | **HTTP 502 on three tries** (8:20–8:35 AM CT); no policy readable | Public state service, no key. Layer `copyrightText`: "Data extracted from individual communities' assessor databases." Page size 2,000. **Gate: record a readable robots line before Boston ships.** Not worked around. |
| `milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2` | **`User-agent: *` `Disallow: /`** (Google and Googlebot allowed), 2026-12-13 | **HELD.** Existing production pull; not expanded. Deaven decision through the PM. |
| `maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0` (Jacksonville) | **HTTP 404** on 2026-12-13 (no robots.txt published), read before the layer requests | City of Jacksonville public parcel service (Property Appraiser data), no key, existing production pull. `www.coj.net/robots.txt` redirects to `www.jacksonville.gov/robots.txt`, which allows `*` except `/specialpages/` and `/admin/`. No terms of use found for the service; no ban found. Layer `copyrightText` empty. |
| `gis.hennepin.us` (Minneapolis) | `Disallow: /` | Not in this spec. |
