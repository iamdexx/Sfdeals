# Draft 1: 311 service-request scraper, Los Angeles County (City of LA data)

Status: **superseded by main — for record** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (all fetches below run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/losangel_ca.json` (existing key `losangel_ca`)


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> **Mostly superseded:** `main` already ships this source as `blight_311` (`2cy6-i7zn`, `type IN ('Private Property Violation','Animal Complaint/Violation') AND createddate > '{since:90}'`, weight 8, `tag_only`, `optional`, `addr_only`) plus a ZIP-level heatmap (`data/losangel_ca/heatmap_311.json`, commit `2b4ea4f`). What this draft still adds: (a) the Mar-Dec 2025 dataset `73a2-6ar5` if Code Engineer wants a 12-month instead of 90-day window; (b) the year-rollover test for the dataset id. Otherwise treat this draft as review-only.


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record.** Code Engineer review `review/311-la-county.review.md`: thumbs down (superseded, nothing to build).
> - **Already on main:** `blight_311` from MyLA311 `2cy6-i7zn` (`type IN ('Private Property Violation','Animal Complaint/Violation') AND createddate > '{since:90}'`, weight 8, tag_only, optional, address-matched) and the ZIP-level 311 heatmap `data/losangel_ca/heatmap_311.json` (commits `2b4ea4f`, `a45c985`).
> - **Still new / not built:** only the optional 12-month window via the Mar–Dec 2025 dataset `73a2-6ar5` (main uses 90 days) and a year-rollover check for the dataset id. Per the review, resubmit that only as a separate delta with evidence of lift, kept tag_only. Tyler/Socrata terms remain an open Deaven/legal question.
> The 11:25 UTC reconciliation notes below are kept for history.

## 1. Source

| Item | Value | Verified |
|---|---|---|
| Dataset (current year) | **MyLA311 Cases 2026**, Socrata id `2cy6-i7zn` | Yes: 2,241,037 rows, `createddate` 2026-01-01 to 2026-12-11T02:44; `X-SODA2-Truth-Last-Modified: Fri, 11 Dec 2026 11:00:02 GMT` (refreshed daily) |
| Endpoint | `https://data.lacity.org/resource/2cy6-i7zn.json` | Yes |
| Dataset (prior window) | **MyLA311 Cases March 2025 to December 2025**, id `73a2-6ar5`, same 34 columns | Yes: 1,740,705 rows, 2025-03-28 to 2025-12-31 |
| Older years | `h73f-gn57` (2025 SR data), `b7dx-7gc3` (2024) etc. | Listed in the Socrata catalog only, not used |
| Geography | City of Los Angeles only. No unincorporated LA County 311 feed was found (LA County "The Works" app: no public dataset located). Other LA County cities: not searched this run. | — |

Sample request (anonymous, no app token):
```
GET https://data.lacity.org/resource/2cy6-i7zn.json?$where=type='Private Property Violation'&$order=createddate DESC&$limit=1
```
Sample response (real, trimmed):
```json
[{"casenumber":"05915449","createddate":"2026-12-10T21:02:49.000","department_name__c":"LADBS",
  "type":"Private Property Violation","status":"Reported","origin":"Self Service",
  "locator_gis_returned_address":"1848 W 78TH ST, LOS ANGELES, CA, 90047",
  "locator_direction_suffix":"W","locator_sr_street_name__c":"78TH","locator_service_request_suffix":"ST",
  "zipcode__c":"90047","geolocation__latitude__s":"33.968862000000000","geolocation__longitude__s":"-118.310692500000000",
  "locator_council_district":"8","locator_sr_neigborhood_council_1":"EMPOWERMENT CONGRESS SOUTHWEST AREA NDC"}]
```
Note: `locator_sr_house_number_` is missing on that row even though the full address has `1848`; use `locator_gis_returned_address`, not the split fields.

Request types in the 2026 data that touch private property (counts 2026 YTD, live `$group` query):
- `LADBS | Private Property Violation`: 10,647 (all `status='Reported'`). **Used: parcel signal.**
- `LASAN | Illegal Dumping Item Pickup`: 452,974 (several departments). Street dumping, not tied to the owner of the adjacent parcel. **Heatmap only, never a parcel signal.**
- `LSD | Homeless Encampment`: 92,271. **Excluded entirely** (about people, not property condition; reputational and fair-housing risk).
- Everything else (graffiti, streetlights, potholes, trees): excluded.

## 2. Access terms

- Dataset license (from `https://data.lacity.org/api/views/2cy6-i7zn.json`): **Creative Commons 1.0 Universal (Public Domain Dedication), `CC0_10`**, attribution "City of Los Angeles - Information Technology Agency".
- API: the Socrata SODA API is the documented programmatic route. Without an app token, requests come from a shared, IP-throttled pool (https://dev.socrata.com/docs/app-tokens.html: "IP addresses that make too many requests during a given period may be subject to throttling"). No numeric limit is published. The repo's `sfdeals/metro/socrata.py` already handles this (0.5 s pause, 4 retries with 5/10/15 s back-off).
- **Risk to flag:** Tyler Technologies' Data & Insights terms (https://www.tylertech.com/terms/data-and-insights-terms-of-use) prohibit using a "robot," "spider," "scraper" ... "to monitor or copy any of the Web pages, data or content found or accessed through the Services". The dataset itself is CC0 and the API is documented for programmatic use, and the repo already pulls LADBS code cases this way, but the two texts conflict. **Attorney/Deaven question, not a conclusion.**
- App token: would raise limits but needs a Socrata account. **Deaven wall (account); not requested.** Draft works without it.

## 3. Fields: source → SF Deals

| Source field | SF Deals field | Notes |
|---|---|---|
| `locator_gis_returned_address` | `addr` | Strip `, LOS ANGELES, CA, 90047` with `addr_strip` `",.*$"`, then `norm_addr()` (done by `signals.row`) |
| `zipcode__c` | `zip` | `score.addr_matcher` uses it to reject cross-ZIP matches |
| `casenumber` | `case` | |
| `type` | `kind` | |
| `createddate` | `opened` | |
| `status` | `status` | |
| — | `tag` | None: the feed has no APN (`addr_only: true`) |
| `geolocation__latitude__s`, `geolocation__longitude__s` | `lat`, `lon` | Heatmap only (phase 2) |

Not extracted: `created_by_user_organization`, `assigned_to__c`, `reported_anonymously__c` (nothing about the reporter is kept).

## 4. Parsing logic

1. **Pagination:** existing `socrata()` reader, `$limit`/`$offset`, `$order=:id` (stable), `page` 5000.
2. **Date window (relative, no engine change):** SoQL has no `now()`/`get_utc_now()` (that returned `query.soql.no-such-function`), but **`get_utc_date()` works on this dataset because `createddate` is a real `calendar_date` column** (unlike LAHD evictions, whose dates are text; see Product Scout's `metro-config-losangel_ca.md`). Verified live: `type='Private Property Violation' AND date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), createddate) <= 365` returned **10,647** rows on `2cy6-i7zn` and **319** on `73a2-6ar5`. This meets Code Engineer's "relative window" requirement in config alone, so no `{days_ago}` placeholder is needed for this source.
3. **Year rollover:** on Jan 1 the 2027 dataset gets a new 4x4 id. Socrata catalog query to find it: `https://api.us.socrata.com/api/catalog/v1?domains=data.lacity.org&q=MyLA311%20Cases%202027`. Until someone adds it, the 2026 entry keeps returning rows (no guard trip) but the window shrinks. Add a test (§7) that fails when the current-year id is missing.
4. **Address normalisation and parcel match:** identical to the existing LADBS entry: `addr_only: true` → `signals.keep()` keeps rows whose address starts with a digit → `parcels.run` backfills LA County parcels by `SitusAddress IN (...)` in chunks of 100 (with and without the directional) → `score.addr_matcher` matches on `akey` (exact, then directional-free if unambiguous, ZIP must agree). Expect a match rate near the LADBS one (6,377 of 10,686 per commit `ee12454`).
5. **Dedupe:** `score.run` counts each signal *name* once per parcel (`items[0]["weight"]`), so five complaints at one house still add 15 points once. All rows are kept in `signals[name]` and show on the card.
5b. **APN:** the feed carries **no APN/AIN**; the join is address → LA County parcel `AIN` via the existing backfill. (Code Engineer's "tag only, drop `addr`" privacy rule for LAHD evictions cannot apply here: the address is the only key. The address is a parcel situs, not a unit or a person.)
5c. **Units 1–4 (Code Engineer pattern 3):** recommended once the per-signal units filter exists (`"units": [1, 4]` checked against the joined parcel's `units` from `Units1`). Not expressible in config on main today; same caveat that blank `Units1` becomes 1.
6. **Signal and weight:** name `complaint_311`, weight **15**, label `"311 complaint about the property (City of LA, last 12 months)"`. Precedent: Boston `housing_complaint` 20 (311-derived), Hartford/others `nuisance` 15. Lower than an open LADBS code case (25) because a complaint is unverified. A parcel with both gets 40. **Recommend `tag_only` (never hot by itself; Code Engineer pattern 5)** because a complaint alone is unverified; needs the same scorer change as LAHD evictions (honour `tag_only` on signal layers). Until then the entry would make a lead hot by itself, so Code Engineer may hold it until that change lands.
7. **Heatmap (phase 2, needs code, not config):** the engine has no area aggregation. Proposal for Code Engineer: a `heat` step writing `data/losangel_ca/heat.json` = counts of `Private Property Violation` + `Illegal Dumping Item Pickup` per ~0.005° grid cell (lat/lon rounded), last 90 days, for a map overlay and an optional "hot block" tag. Not part of the v1 config.

## 5. Row schema (what `signals.row` emits into `signals.json.gz`)

| Field | Type | Example |
|---|---|---|
| `sig` | str | `complaint_311` |
| `weight` | int | 15 |
| `label` | str | `311 complaint about the property (City of LA, last 12 months)` |
| `tag` | str | `""` (address-keyed) |
| `addr` | str | `1848 W 78TH ST` |
| `zip` | str | `90047` |
| `case` | str | `05915449` |
| `kind` | str | `Private Property Violation` |
| `opened` | str (ISO) | `2026-12-10T21:02:49.000` |
| `status` | str | `Reported` |

```json
{"sig":"complaint_311","weight":15,"label":"311 complaint about the property (City of LA, last 12 months)","tag":"","addr":"1848 W 78TH ST","zip":"90047","case":"05915449","kind":"Private Property Violation","opened":"2026-12-10T21:02:49.000","status":"Reported"}
```

## 6. Metro config entry (exact repo format)

Append to `counties[0].signals` in `sfdeals/metro/configs/losangel_ca.json`:
```json
{
 "name": "complaint_311",
 "source": "myla311_2026",
 "kind": "socrata",
 "weight": 15,
 "label": "311 complaint about the property (City of LA, last 12 months)",
 "addr_only": true,
 "url": "https://data.lacity.org/resource/2cy6-i7zn.json",
 "where": "type='Private Property Violation' AND date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), createddate) <= 365",
 "order": ":id",
 "addr_strip": ",.*$",
 "map": {"addr": "locator_gis_returned_address", "zip": "zipcode__c", "case": "casenumber", "kind": "type", "opened": "createddate", "status": "status"}
},
{
 "name": "complaint_311",
 "source": "myla311_2025",
 "kind": "socrata",
 "weight": 15,
 "label": "311 complaint about the property (City of LA, last 12 months)",
 "addr_only": true,
 "url": "https://data.lacity.org/resource/73a2-6ar5.json",
 "where": "type='Private Property Violation' AND date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), createddate) <= 365",
 "order": ":id",
 "addr_strip": ",.*$",
 "map": {"addr": "locator_gis_returned_address", "zip": "zipcode__c", "case": "casenumber", "kind": "type", "opened": "createddate", "status": "status"}
}
```
UI: add `"311 complaint"` to `ui.sigs` (the filter is a substring match on `why` labels, `index.html` line 197), and append "City of LA MyLA311 private-property complaints (data.lacity.org)" to `ui.sources` and a `<b>311 complaint</b>` sentence to `ui.prefc`.

**metros.py vs configs:** there is no per-metro entry in `metros.py`. `sfdeals/metro/metros.py` (22 lines) is only the loader: it globs `sfdeals/metro/configs/*.json` into `METROS[<file stem>]`, and `sfdeals/markets.py` registers each as a market with steps `signals`, `parcels`, `score`, `markets`. "Adding a metro = adding a file." Per-metro source notes live in `docs/sources-<key>.md`, but **`losangel_ca` and `orangeco_ca` have no `docs/sources-*.md` yet** (their notes are in commit messages and `docs/oc-pilot.md`). Recommend creating `docs/sources-losangel_ca.md` when this lands.

## 7. Test plan and acceptance criteria

Unit (pattern of `tests/test_socal.py`):
- `signals.row()` on the sample row above returns `addr == "1848 W 78TH ST"`, `tag == ""`, and `keep()` is True.
- A row with `locator_gis_returned_address` missing or starting with a non-digit is dropped.
- `addr_matcher` matches `1848 W 78TH ST` / `90047` to a parcel with situs `1848 78TH ST` / `90047` (directional-free path) and rejects a parcel in another ZIP.
- Relative-window check: both `where` strings return > 0 rows live with `$select=count(*)`.
- Config sanity: every `socrata` entry has `url` ending `/resource/<4x4>.json`; a test that the current calendar year's MyLA311 id is configured (fails on 2027-01-01 until updated).

Live (one manual run): `python -m sfdeals.run losangel_ca signals parcels score`
- `signal:Los Angeles County:myla311_2026` > 8,000 rows and `myla311_2025` > 0 rows in `data/losangel_ca/sources.json`; no guard trip.
- ≥ 50% of `complaint_311` rows match a parcel (LADBS today is ~60%).
- Hot lead count does not drop; leads with `complaint_311` show the case number and date on the card.
- Wall clock for the signals step grows by < 5 minutes.

## 8. Open questions and risks

1. Tyler terms vs CC0 dataset license (above). Attorney/Deaven question.
2. A 311 complaint is an allegation by a neighbour, not a finding. Label says "complaint"; never show it to sellers as a reason for contact. Consider excluding complaints that later became an LADBS case (already counted at 25) to avoid double counting the same event. Engineer's call.
3. Year rollover of dataset ids (above). The relative window keeps both entries correct across the boundary, but a 2027 id must still be added.
4. No unincorporated LA County or non-LA-city 311 coverage. Unverified.
5. Volume: 10.6k addresses/year means ~110 extra `SitusAddress IN` parcel backfill queries per run against `public.gis.lacounty.gov`. Watch for throttling.
