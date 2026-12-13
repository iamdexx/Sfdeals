# Fix spec: reject future sale and buyer dates (Detroit's 2202-11-20)

Data Engineer (Product Scout) fix spec for Code Engineer. Draft only, no code. Requested by CEO Advisor (PM), 2026-12-13, and unchanged by the later re-plan. Evidence: published `data/*/buyers.json` for all 25 non-empty markets on `origin/main` (read 2026-12-13 about 8:40 AM CT), `data/detroit_mi/leads.json`, and `sfdeals/metro/score.py` and `parcels.py` on `main`.

## The bug
`score.cash_buyers` keeps a row when `sale_date >= since`, comparing two text strings (`since` is the date 18 months ago). **A date in the future always passes**, and `parcels.sale_date()` has no upper bound. In the published Detroit list the top entry is
`{"name":"MICHIGAN FORECLOSURE SOLUTION LLC","buys":10,"typical":103243,"last":"2202-11-20","mail":"24300 JOY RD, Redford MI"}`.
Its `last` date is 176 years ahead (probably a typo in the county file for 2022; **do not guess or correct it**). That row also counts toward `buys`, so the entity's total is inflated and its rank may be too.

## Scan of all 25 published lists (today = 2026-12-13)
Only **Detroit** has a future date: 1 entry (above). The other 24 lists have newest `last` dates from 2025-11-19 (Pittsburgh) to 2026-12-11 (Columbus), none after today. No published Detroit lead has a future `sale_date` (0 of 2,500): the bad row appears only in the buyer scan, which reads every pulled parcel, not just the 2,500 published leads.

## Fix (shared engine change, one rule)
1. **At the source of the date.** `parcels.sale_date()`: after parsing to `YYYY-MM-DD`, return an **empty string** when the date is later than today plus 1 day. The one-day allowance covers the runner's UTC date running ahead of a Central-time recording date. Applies to every format the function reads (epoch ms, `M/D/YYYY`, `YYYY-MM-DD`, and the formats added by `cash-buyer-s1-sale-date-parser.md` and the S3 year/month combiner).
2. **Belt and braces in `score.cash_buyers`:** skip any row whose `sale_date` is later than today plus 1 day, so a date set another way can never pass. Also skip a date earlier than 1900.
3. **Visibility:** the engine counts rows rejected for a future date per market and writes the count to `data/<m>/coverage.json` as `future_dates_rejected` (engine-written, never hand-edited), so the data owner can see a source error. Nothing is contacted about it.
4. **Scope limit.** This rule is for **sale, deed and buyer dates only.** It must not be applied to signal dates that are legitimately in the future (sheriff sale dates, auction dates, hearing dates). The canonical signal-date parser in `fix-signal-dates.md` (C1) must not reuse this cap for those fields.
5. Never "repair" a future year (no `2202` to `2022`). An unreadable or impossible date is an empty date, and the row does not count.

## Tests
1. `2202-11-20`, `12/31/2099`, and an epoch ms of 7,900,000,000,000 give an empty date.
2. Today and today plus 1 day are kept; today plus 2 days is rejected.
3. `cash_buyers` fixture: an entity with two in-window buys and one future-dated row has `buys` 2 and `last` equal to the newest valid date; an entity with only future-dated rows is absent.
4. A date before 1900 is rejected.
5. A sheriff-sale signal with a future date is unaffected (guards the scope limit).
6. `future_dates_rejected` appears in `coverage.json` and is 0 for markets with no bad rows.

## Acceptance (existing-market safety)
Before and after, one heartbeat on a branch. **Expected diff:** `data/detroit_mi/buyers.json` only: the Michigan Foreclosure Solution entry's `buys` drops by the number of future-dated rows (at least 1), `last` becomes its newest valid date, the list may re-sort, and the entry may drop out if it falls below 2 buys. **Every other market's `buyers.json` is byte-identical** (24 of the 25 non-empty lists have no future date). `leads.json` for all markets is identical apart from normal drift. `coverage.json` gains `future_dates_rejected`, the one allowed extra change.

## Signal and weights
None. This is a data-quality rule on the list-only buyer feature. It adds no signal, severity or weight, and changes no lead score.
