# Spec: Oakland 311 service requests (OAK 311) — code enforcement and illegal dumping at an address

- **Source slug:** `oakland-311`
- **Market:** `sanfranc_ca` (the config is Alameda County / Oakland, 2020 roll; see audit surprise #6)
- **Audit row:** #5, 311/service-request signals ("Oakland 311 (Socrata `quth-gb8e`) not wired"). LA and San Diego 311 are excluded (Code Engineer is building them).
- **Drafted:** 2026-12-11 by Sourcing Agent. Public endpoint only, no account, no app token.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| SODA rows | `https://data.oaklandca.gov/resource/quth-gb8e.json` | 200 | 2026-12-11 ~11:15 UTC |
| Metadata | `https://data.oaklandca.gov/api/views/quth-gb8e.json` | 200 | 2026-12-11 |
| Portal page | `https://data.oaklandca.gov/d/quth-gb8e` | — | — |

Dataset name: "Service requests received by the Oakland Call Center (OAK 311)". 1,212,683 rows total; newest `datetimeinit` = 2026-11-29T22:08:32.

## 2. Format and pagination
- Socrata SODA 2.x, JSON (also `.csv`, `.geojson`).
- Page with `$limit` / `$offset` plus a stable `$order=requestid`. Use `$limit=5000` (polite; SODA allows up to 50,000).
- Filter server-side. Proposed pull (last 365 days, property-type categories only):
  ```
  $where=datetimeinit > '<today-365d>' AND description in('Code Enforcement','Illegal Dumping - debris, appliances, etc.','Illegal Dumping – mattress/boxspring','Illegal Dumping (Enforcement Potential)')
  $order=requestid
  $limit=5000&$offset=N
  ```
  Note the en dash (`–`) in two Illegal Dumping descriptions; match exactly or use `starts_with(description,'Illegal Dumping')`.
- Last 12 months volume (since 2025-12-01): Code Enforcement 1,870; Illegal Dumping (debris) 21,613; mattress 5,214; enforcement-potential 655.

## 3. Field mapping to parcel / APN
311 rows carry **no APN**. Join is address-based through the existing `addr_matcher()` in `sfdeals/metro/score.py`.
| 311 field | Lead field | Notes |
|---|---|---|
| `probaddress` | `addr` | e.g. `999 98TH AV`. Run through `norm_addr()`/`akey()`. Drop rows containing `&` (intersections, e.g. `85TH AV&SAN LEANDRO ST`) — they cannot join to a parcel. |
| `zipcode` | `zip` | 5-digit; `addr_matcher` already requires ZIP agreement when present. |
| `requestid` | `case` / `tag` | unique id |
| `datetimeinit` | `date` | |
| `description` | `kind` | |
| `status` | `status` | OPEN / REFERRED / CLOSED etc. |
| `srx`, `sry` | lon / lat | Use these, **not** `reqaddress` — `reqaddress` holds a bogus point (lat 30.0, lon -141.2) on recent rows. |

Parcel side: Alameda `AC_Parcels2020` situs = `SITUS_HOUSE_NUMBER_A` + `SITUS_STREET_NAME`, ZIP `SITUS_ZIP_CODE_5`, tag `PRINTPARCEL`. Normalization: Oakland 311 writes `AV` for Avenue (`98TH AV`). Checked locally against main's `sfdeals.util.norm_addr()`: `999 98TH AV`, `999 98TH AVE` and `999 98th Avenue` all normalize to `999 98TH AVE`, so no new rule is needed. Expected match rate is lower for Illegal Dumping (often reported at the curb of a different house or a vacant lot).

## 4. Update cadence
Metadata `rowsUpdatedAt` = 2026-11-30 14:02 UTC; newest record 2026-11-29. Observed lag ≈ 10+ days at check time, so treat as **weekly-ish batch**, not real-time. Pull once a day is plenty; the row guard must allow a no-change day.

## 5. Terms of use / license
- Socrata metadata: `"license": {"name": "Public Domain"}`, `licenseId: PUBLIC_DOMAIN`, attribution "City of Oakland Public Works / Department of Transportation".
- Portal terms: `https://data.oaklandca.gov/` (Socrata "Terms of Service" footer link).
- **Redistribution concern:** low — public domain. Data is complaint-level (a neighbor's report), not an adjudicated violation; label it as "complaint", never "violation". No reporter names are published.

## 6. Rate limits
- No app token used (needs signup). Socrata docs (`https://dev.socrata.com/docs/app-tokens.html`): "requests that aren't using an application token come from a shared pool via IP address. IP addresses that make too many requests during a given period may be subject to throttling." No published number.
- Observed: 6 sequential queries today, all 200, < 1 s each, no throttle headers. Recommend ≤ 1 request/s and a 5,000-row page.

## 7. Sample record (live, 2026-12-11)
```json
{"requestid":"1688580","datetimeinit":"2026-11-29T14:03:51.000","source":"SeeClickFix",
 "description":"Code Enforcement","reqcategory":"OTHER",
 "reqaddress":{"latitude":"30.009926882243043","longitude":"-141.21915024340294"},
 "status":"REFERRED","referredto":"CODE ENFORCEMENT,",
 "srx":"-122.17796896996825","sry":"37.740637336089435",
 "councildistrict":"CCD7","beat":"33X","probaddress":"999 98TH AV",
 "city":"Oakland","state":"CA","zipcode":"94603"}
```
(No personal names in this dataset.)

## 8. Distress signal and score weight
Scale: `sfdeals/metro/score.py` adds each signal's `weight`; existing weights run 3–45 (absentee 20, open 311 code complaint `code_open` 15, Houston 311 `building_case` 25, `nuisance` 15).
| Signal name | Filter | Weight | Why |
|---|---|---|---|
| `code_complaint` | `description='Code Enforcement'`, last 365 d | **15** | Same thing as Dallas `code_open` ("open code complaint (311)") = 15. Complaint, not a confirmed violation. |
| `dumping` | Illegal Dumping descriptions, last 180 d, ≥ 2 requests at the same address | **10** | Weaker: dumping is often by third parties. Require repeat reports to avoid flagging every curb. Label "repeat illegal dumping reports at the address (311)". |

Both should be ordinary signals (they make a lead hot). If review wants fewer false hots, make `dumping` `tag_only`.

**Aggregate / heatmap use (audit row 5, "heatmaps NOT STARTED"):** the same pull, grouped by `zipcode` or `beat`, gives an area density layer for the UI. Not scored.

## Open questions for Code Engineer
1. The Alameda parcel layer is the 2020 roll — owners may be stale; independent of this source.
