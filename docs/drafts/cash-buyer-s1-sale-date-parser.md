# Cash-buyer spec S1: wider sale-date formats for Baltimore and Boston, and a fee-derived price for Milwaukee (held)

Data Engineer (Product Scout) spec for Code Engineer. Draft only, no code. Replaces the S1 section of `cash-buyer-sources.md` (rejected by Code Engineer in `review/cash-buyer-sources.review.md`, commit `fd2f6b3c`). CEO Advisor (PM) approved S1 for Baltimore, Boston and Milwaukee and held Minneapolis (2026-12-13). Live checks 2026-12-13 about 7:00–8:35 AM CT, read-only, 1–3 rows per query, 1.2 s between calls.

> **Build order and holds**
> - **Build now: Baltimore City.** Boston (Middlesex) is buildable once a robots line is recorded for its host (see Terms).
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
| milwauke_wi (HELD) | `https://milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2` | `CONVEY_DATE` epoch ms (already parsed) | none; `CONVEY_FEE` double | see Milwaukee section |

The Baltimore County entry of `baltimor_md` has no sale fields and is unchanged. Boston city (Suffolk) has no sale fields; only the Middlesex suburbs can fill.

## Change 1: explicit date format per mapped field (Baltimore, Boston)
- Add an optional config key on the parcels entry, `sale_date_format`, with values `"YYYYMMDD"`, `"MMDDYYYY"`, `"YYYYMM"` (day set to 01). `parcels.row()` uses it in place of the guess when present. **If the key is absent, behaviour is exactly as today.** That is what makes existing markets safe by construction.
- Explicit format instead of auto-detecting the two 8-digit shapes, so an odd value cannot be read the wrong way. (An 8-digit string that starts `19` or `20` is a year-first date and one that starts `01` to `12` is month-first, but do not rely on it.)
- Invalid values return an empty date: wrong length, non-digits, month 13, day 32, `00000000`, a year before 1900.
- Reject dates later than today. The shared future-date rule is specified in `fix-future-sale-dates.md`; S1 uses that function. Do not correct or guess a year (do not turn `2202` into `2022`).
- Config: `baltimor_md.json` Baltimore City entry `"sale_date_format": "MMDDYYYY"`; `boston_ma.json` Middlesex entry `"sale_date_format": "YYYYMMDD"`. The existing `sale_date` and `sale_price` maps stay.
- Boston wording: change only config text, `ui.buyers_note`, to say the list is built from Middlesex County towns and that Boston city sales are not available. No component change.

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
7. `cash_buyers` unit test with a Baltimore-shaped parcel list: two entity owners with two in-window sales each, one with a $0 price, one with a date older than 18 months; expected list and order.

## Existing-market safety (acceptance test)
- Run the heartbeat before and after on a branch. For the 25 markets that have a non-empty list today, `data/<m>/buyers.json` must be **byte-identical**. For every other market except `baltimor_md` and `boston_ma`, `buyers.json` must be identical. `leads.json` for all markets must be identical apart from normal drift.
- The new formats are opt-in by config key, which is why this holds by construction. Any other diff is a bug.
- Expected result: `baltimor_md` and `boston_ma` gain rows (not guaranteed: the lists only see parcels the config's `where` already pulls, which are absentee or out-of-state owners, so they undercount). If they stay empty, report that rather than widening the `where`.

## Terms (one line per endpoint)
| Endpoint | robots.txt | Terms and notes |
|---|---|---|
| `baltegis.baltimorecity.gov/mapping/rest/services/CityView/RealProperty_OB/FeatureServer/0` | HTTP 404 (none published), 2026-12-13 | Public City of Baltimore GIS service, no key. Layer `copyrightText` empty. No ban found. Page size 2,000. |
| `arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/MassachusettsPropertyTaxParcels/FeatureServer/4` | **HTTP 502 on three tries** (8:20–8:35 AM CT); no policy readable | Public state service, no key. Layer `copyrightText`: "Data extracted from individual communities' assessor databases." Page size 2,000. **Gate: record a readable robots line before Boston ships.** Not worked around. |
| `milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2` | **`User-agent: *` `Disallow: /`** (Google and Googlebot allowed), 2026-12-13 | **HELD.** Existing production pull; not expanded. Deaven decision through the PM. |
| `gis.hennepin.us` (Minneapolis) | `Disallow: /` | Not in this spec. |
