# Spec: LA eviction notices (LAHD) — City of Los Angeles only

> **Review status: Code Engineer: thumbs up, with required changes.** Revised 2026-12-11 to match `metro-config-losangel_ca.md` (relative window, at-fault only, Units1 1–4, parcel-level facts only, weight 15 tag-only, City of LA only).

Status: **USABLE source** (free, anonymous, official open data). The `kind: "socrata"` reader and `sfdeals/metro/configs/losangel_ca.json` are **on `main`** (reader `150cb90`, config `bfe5774`; re-checked on `main`/`drafts` at `3d37742`). An earlier version said they were only on feature branches; that was wrong. Three of the six required behaviors (relative 12-month window; Units1 1–4 filter; tag-only/never hot) are not supported by the engine yet; see sections 3, 7 and 8. Draft only. Written 2026-12-11, verified live the same morning.

Why this file exists: LA Superior Court unlawful-detainer (UD) filings are not obtainable lawfully or free (see `court-dockets-la-county.md`). The City of LA's Housing Department publishes the *pre-court* step instead: every no-fault and at-fault eviction notice a landlord must file with LAHD. It is keyed by APN, so it joins to the parcel layer with no owner names needed.

## 1. Source and query example (verified live)

- Portal page: https://data.lacity.org/ (dataset id `2u8b-eyuu`, "Eviction Notices", publisher LAHD).
- JSON endpoint: `https://data.lacity.org/resource/2u8b-eyuu.json`
- CSV export: `https://data.lacity.org/api/v3/views/2u8b-eyuu/export.csv?accessType=DOWNLOAD`
- Query example (worked, anonymous, 200): `https://data.lacity.org/resource/2u8b-eyuu.json?$limit=3`
- Grouped per-parcel query (worked): `https://data.lacity.org/resource/2u8b-eyuu.json?$select=apn,count(*) as n,max(received) as last_received&$where=eviction_category='At-Fault' AND received >= '2025-12-01'&$group=apn&$order=n DESC&$limit=2`
  (URL-encode in real use.) Returned e.g. apn 5138015027 with 487 notices, last received 2026-10-16.
- Size at check time: 332,780 rows; `received` runs 2023-01-17 to 2026-10-25; the dataset was last updated 2026-11-02. Update cadence is quarterly and manual (the data lags 5–6 weeks). 33,572 distinct APNs overall; 12,857 distinct APNs had at least one at-fault notice received since 2025-12-01 (a fixed-date check; the required window is relative, see section 8).
- Mix: eviction_category At-Fault 328,963, No-Fault 3,606, Unknown 187, null 24. notice_type: 3 Day 293,107; 30 Day 30,925; 10 Day 4,134; 60 Day 2,673; 120 Day 814; 5 Day 342; 90 Day 264; 15 Day 200. (3-day notices are overwhelmingly non-payment of rent.)

## 2. Fields (all returned as text, including dates)

| field | type | note |
|---|---|---|
| apn | text, 10 digits no dashes | equals the LA County parcel layer's `AIN` (checked: AIN 5534026024 = APN 5534-026-024, same building as the sample) |
| officialaddress | text | street address; may contain unit fractions such as `746 1/2 S SAN PEDRO ST` |
| eviction_category | text | At-Fault / No-Fault / Unknown / null |
| notice_date | text ISO datetime | date on the notice |
| notice_type | text | "3 Day", "30 Day", ... |
| received | text ISO datetime | date LAHD received it (use this for recency) |
| city | text | almost always "Los Angeles" |
| zip_code | text | 5 digits |

No tenant or landlord names are published. No null APNs at check time (0 rows).

## 3. Parsing approach

- Type: Socrata SODA 2.x JSON (CSV export also available). Pagination: `$limit` / `$offset` with a stable `$order` (`:id`), pages of 5,000 or fewer, about 0.5–1 s between pages.
- Join: **tag** = `apn` to the parcel `AIN` directly (both 10-digit, no dashes). Address fallback is not needed and is not used, so `officialaddress` is never stored (parcel-level facts only).
- Fits the existing schema: yes for reading, as a `kind: "socrata"` signal on `main` (`sfdeals/metro/socrata.py` takes `where`, `order`, `map`; anonymous, throttled pool). No code change is needed for a plain per-notice read.
- **Relative 12-month window: not supported.** The reader passes `where` through unchanged. Server-side, `get_utc_date()` works, but `received` is typed text and the date-conversion functions rejected it (HTTP 400 on every variant tried). See `metro-config-losangel_ca.md`.
- **Units1 1–4: not supported per signal.** Parcels carry `units` (from `Units1`), but no signal-level filter on it exists; the county-wide `id_filter` would also affect the tax signals. `parcels.py` turns a blank `Units1` into 1.
- **Tag only, never hot: not supported for signal layers.** `tag_only` exists only on `derived` rules. A weight-15 signal layer still makes a lead hot by itself.
- Privacy: leave `officialaddress` out of `map`; it can contain unit fractions (`746 1/2 S SAN PEDRO ST`).
- Optional adapter improvement (not required): a `group`/aggregate option so one row per APN is returned (`n`, `last_received`). Without it the engine reads one row per notice; `score.py` counts a signal name once per parcel (`items[0]["weight"]`), so duplicate rows do not inflate the score but do inflate the signals file. Cap volume with the `where` date window.
- Scope guard to apply in scoring (not the source): large multifamily buildings dominate the counts (top APNs have 400–2,100 notices). Keep the signal for parcels with `Units1` of 1–4 (county parcel layer `Units1`) or the lead list fills with apartment complexes.

## 4. Sample record (real, 2026-12-11)

    {"apn":"5534026024","officialaddress":"6047 W BARTON AVE","eviction_category":"At-Fault","notice_date":"2026-10-24T00:00:00.000","notice_type":"3 Day","received":"2026-10-25T00:00:00.000","city":"Los Angeles","zip_code":"90038"}

Joined parcel (LA County layer, same session): AIN 5534026024, SitusAddress "6047 BARTON AVE", SitusCity "LOS ANGELES CA", UseType Residential, Units1 3.

## 5. Rate limits and access restrictions

- No key, account, captcha or fee. Anonymous SODA calls share an IP-based throttled pool and may return 429; Socrata documents that an app token lifts this, but getting a token means registering an account, so **we do not**. Use small pages, 0.5–1 s pacing, and back off on 429/5xx (the existing adapter already does 4 tries).
- robots.txt for data.lacity.org: `Crawl-delay: 1`, no disallow of `/resource/` (checked 2026-12-11).
- Terms (https://data.lacity.org/terms-of-use, May 2014): data is "as is", no warranty; reuse is not otherwise restricted on the page. One clause matters: users may not "collect or store personally identifiable or private information of any third party without written City authorization". The dataset has no names, but unit-level addresses can identify a household. **Recommended handling:** store only parcel-level facts (APN, count, latest received date, category) and drop `officialaddress` after the join; do not display notice-level addresses to users. Flag for Deaven if he wants a stricter reading.
- The dataset's own license field is empty (no explicit license).
- Legal/ethical note: an eviction notice is not a court filing. This signal says "the owner has served a notice", not "the owner was sued".

## 6. SF Deals coverage

- Metro: Los Angeles County (`losangel_ca`, config on `main` since `bfe5774`). **City of LA only**, not the other 87 cities or unincorporated county.
- OC and other metros: no equivalent found yet (see `court-dockets-oc.md`).

## 7. Signal name and suggested weight

- Signal `eviction_notice`, label "landlord served an at-fault eviction notice (LAHD, last 12 months)".
- Weight **15**, **tag only, never hot by itself** (Code Engineer's requirement). Evidence is indirect: it flags a stressed or hands-on landlord with a non-paying tenant, not a distressed owner by itself. Unvalidated.

## 8. Expected row schema and sample config block

Expected row schema (parcel-level only): `{sig:"eviction_notice", weight:15, label, tag:<apn>, kind:<notice_type>, date:<received>}`. No address, unit number or tenant data.

Sample signal block for `sfdeals/metro/configs/losangel_ca.json` (existing format, additive; same block as `metro-config-losangel_ca.md`):

    {
      "name": "eviction_notice",
      "source": "lahd_evictions",
      "kind": "socrata",
      "weight": 15,
      "label": "landlord served an at-fault eviction notice in the last 12 months (LAHD, City of LA only)",
      "url": "https://data.lacity.org/resource/2u8b-eyuu.json",
      "where": "eviction_category='At-Fault' AND <RELATIVE_12_MONTHS on received>",
      "order": "received",
      "map": {"tag": "apn", "kind": "notice_type", "date": "received"}
    }

Notes: `<RELATIVE_12_MONTHS on received>` is a placeholder, not valid SoQL; it marks where the relative window goes once the engine or query can express it. `addr` is omitted so no unit-level address is stored. Row emitted: `{sig:"eviction_notice", weight:15, label, tag:<apn>, addr:"", kind:<notice_type>, date:<received>}`; the earlier expected row included `addr` and `cat`, which are dropped. The dataset updates quarterly, so a stale-data check should allow about 150 days.

## Unverified

- Whether the engine's `source_check` treats a quarterly-updated source as stale (not read in detail).
- Whether LAHD plans to automate updates (the dataset page says quarterly).
- Row-count volume after the date window with the full `received` range was not pulled in full (only aggregates).
