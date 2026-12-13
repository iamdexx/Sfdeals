# Fix spec (priority bug): jacksonv_fl maps `sale_price` to `CAMA_VAL`, an appraised value

> **WITHDRAWN (2026-12-13).** Code Engineer corrected this spec: **`CAMA_VAL` is not an appraisal. It is Duval's last sale price.** On 6 parcels it matched the Duval Property Appraiser's sales history exactly. For example, 12492 Weeping Branch has a last sale of $324,400 on 5/15/2020 against a just value of $427,296, and $100 nominal deeds sit on homes with just values around $242k. `docs/sources-jacksonv_fl.md` says the same (`CAMA_VAL` is the last sale price). I re-read that record today: `12492 WEEPING BRANCH CIR`, `CAMA_VAL` 324400, `SALESLYY/MM/DD` 2020/5/15. **No change is to be made from this spec.** The mapping stays. Jacksonville's buyer list is empty because the sale date is split across `SALESLYY`, `SALESLMM` and `SALESLDD`, which the parser does not combine; that join is now in `cash-buyer-s1-sale-date-parser.md`. The text below is kept only as a record of the withdrawn proposal. Every claim in it that `CAMA_VAL` is an appraisal is wrong.

Data Engineer (Product Scout) fix spec for Code Engineer. Draft only, no code. Requested by CEO Advisor (PM), 2026-12-13, as the first item in the cash-buyer follow-up. Evidence: `origin/main` config `sfdeals/metro/configs/jacksonv_fl.json`, published `data/jacksonv_fl/leads.json` and `buyers.json` (heartbeat of 2026-12-13 7:37 AM CT), `web/scripts/prepare-data.mjs`, and the live layer `https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0` (`?f=json`, read-only, 2026-12-13).

## The bug
`parcels.map.sale_price` is `CAMA_VAL`. In the Duval layer `CAMA_VAL` is a computer-assisted-mass-appraisal value, not a sale price. The layer has **no price field at all**. Its only sale fields are `SALESLYY`, `SALESLMM` and `SALESLDD` (last sale year, month, day, as integers).

## Impact (larger than the cash-buyer list)
1. **Published leads carry a fake price.** In the published `leads.json`, **2,324 of the 2,500 jacksonv_fl leads have a non-empty `sale_price`** (samples: 100, 533, 7,000, 28,000, 324,400). `sale_date` is empty on all 2,500.
2. **The app shows it as a sale.** `web/scripts/prepare-data.mjs` builds each deal's `sale` text as `money(sale_price)` plus ` on <date>` when a date exists. For Jacksonville that prints an appraisal as if it were the last sale price, with no date. This is the user-visible harm and the reason this is first.
3. **The buyer list is safe only by accident.** `score.cash_buyers` needs a `sale_date` inside the 18-month window, and none is mapped, so `data/jacksonv_fl/buyers.json` is `[]`. The moment anyone maps a date (for example from `SALESLYY/MM/DD`), the appraised values would pass the $10,000 test and pass as "typical buy" prices. Remove the mapping before any date is added.

Audit of the other configs: the other 28 markets that map `sale_price` also map a `sale_date`, except Buffalo (`Sale_Price` is real, `Deed_Date` is null, see `cash-buyer-sources.md`). Jacksonville is the only config that maps a value field to `sale_price`.

## Fix (config only, no engine change)
1. In `sfdeals/metro/configs/jacksonv_fl.json`, county `Duval County`, `parcels.map`: **remove the `"sale_price"` key.** Do not remap it to another Duval field; the layer has no price.
2. Leave `extra` (`SALESLYY`, `SALESLMM`, `CURREXEMPT`, `TOT_LND_VA`) as is. Do not map a `sale_date` from `SALESLYY/MM/DD` in this change. The layer has no price to pair it with, and the real source is S3 (`cash-buyer-s3-fdor-jacksonv_fl.md`).
3. Do not hand-edit `data/`. The next heartbeat rewrites `leads.json` without the fake price: `sale_price` becomes `null` and the `sale` line disappears from the app.

## What the market shows until S3 lands
- **Leads:** unchanged except the fake last-sale line is gone.
- **Buyers tab:** the existing empty state. `data/jacksonv_fl/buyers.json` stays `[]`. The classic app prints `ui.buyers_empty`, which already reads "No buyer list for Jacksonville yet. The city parcel layer has no usable sale date." That wording is accurate; keep it. The Next app shows its generic "No buyer list for this market yet." No UI change.
- **Heading text:** the config's `ui.buyers_h` still says "Active cash buyers (assessor sale records)". Leave it for now; S3 decides the wording once a price exists.

## Tests and acceptance
1. Before and after diff of the next heartbeat for jacksonv_fl: `sale_price` is `null` on every lead, `sale_date` unchanged (empty), lead count, scores, order and hot count unchanged (the price does not feed scoring).
2. `buyers.json` for jacksonv_fl is still `[]`.
3. Grep check: no config other than a market with a real price field maps `sale_price` (the audit above is the baseline).
4. The other 57 markets' `leads.json` and `buyers.json` are byte-identical apart from the normal heartbeat timestamp and lead drift.

## Terms
No new source or request. The Duval layer host `maps.coj.net` returns 404 for `/robots.txt` (none published), and the existing production pull is unchanged.

## Out of scope
The separate pagination fault ("Pagination is not supported", stale status) is in `fix-jacksonv_fl.md`.
