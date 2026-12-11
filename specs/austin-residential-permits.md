# Spec: Austin residential building permits — fire-damage repairs and expired (abandoned) permits

- **Source slug:** `austin-residential-permits`
- **Market:** `austin_tx` (Travis County, parcel tag `PROP_ID`)
- **Audit row:** #4, building permits ("NOT STARTED... nothing on open, expired or unfinished permit status"). LA and San Diego distress-type permits are excluded (Code Engineer is building them); Fresno `PWP_AMANDA_Permits` was the audit's first pick but could not be verified (see "Why not Fresno" below), so this spec uses the best free permit feed in an existing market.
- **Drafted:** 2026-12-11 by Sourcing Agent. Public endpoint only, no account, no app token.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| SODA rows | `https://data.austintexas.gov/resource/3syk-w9eu.json` | 200 | 2026-12-11 ~11:20 UTC |
| Metadata | `https://data.austintexas.gov/api/views/3syk-w9eu.json` | 200 | 2026-12-11 |
| Parcel join check | `https://gis.traviscountytx.gov/server1/rest/services/Boundaries_and_Jurisdictions/TCAD/MapServer/0/query` | 200 | 2026-12-11 |

Dataset: "Issued Construction Permits", Austin Development Services, 1980–present.

## 2. Format and pagination
Socrata SODA, JSON/CSV. `$limit`/`$offset` with `$order=permit_number`; page 5,000.

Two pulls (server-side filters):
```
# A. fire damage repairs, last 24 months
$where=permit_class_mapped='Residential' AND tcad_id IS NOT NULL
       AND issue_date > '<today-730d>'
       AND (upper(description) like '%FIRE DAMAGE%' OR upper(description) like '%FIRE REMEDIATION%' OR upper(description) like '%FIRE REPAIR%')
# B. expired (never finaled) repair/remodel permits, last 18 months
$where=permit_class_mapped='Residential' AND tcad_id IS NOT NULL
       AND status_current='Expired'
       AND work_class in('Repair','Addition and Remodel','Remodel')
       AND issue_date > '<today-540d>'
```
Volumes seen today: residential permits mentioning "FIRE DAMAGE" since 2024-12-01 = 212; residential `Expired` since 2024-12-01 = 5,210 (all work classes); B-style filter = 2,511.
Note: some `Expired` rows have an `expiresdate` in the future — filter on `status_current`, not on `expiresdate`.

## 3. Field mapping to parcel / APN
| Permit field | Lead field | Notes |
|---|---|---|
| `tcad_id` | join key | **This is the TCAD `geo_id` (10-digit string, e.g. `0239261508`), NOT `PROP_ID`.** Verified: `geo_id='0239261508'` → `PROP_ID 874801`, `2011 LANGDALE`. |
| `original_address1` | `addr` | fallback through `addr_matcher` |
| `original_zip` | `zip` | |
| `permit_number` | `case` | |
| `work_class` / `description` | `kind` | truncate description to ~120 chars |
| `issue_date` | `date` | |
| `status_current` | `status` | |
| `link.url` | `link` | public permit detail page |

**Required config change (for Code Engineer, not done here):** the `austin_tx` parcel pull keys on `PROP_ID`. Either add `geo_id` to the parcel `extra` list and map permit `tcad_id` → parcel `geo_id` → `tag`, or have the signal fetcher translate `tcad_id` to `PROP_ID` via the lookup above. Keep `tcad_id` as a string (leading zeros matter). Rows with null `tcad_id` fall back to address matching.

## 4. Update cadence
Daily (metadata "Update Frequency: Daily"; `rowsUpdatedAt` 2026-12-10 15:40 UTC; newest fire-repair permit issued 2026-12-07).

## 5. Terms of use / license
- Socrata metadata: `"license": {"name": "Public Domain U.S. Government", "termsLink": "https://www.usa.gov/government-works"}`, attribution "City of Austin, Texas - data.austintexas.gov".
- **Redistribution concern:** none for the data itself. Do not republish `contractor_*` / `applicant_*` names and phones (personal data of third parties); do not select them.

## 6. Rate limits
Unauthenticated Socrata shared IP pool (`https://dev.socrata.com/docs/app-tokens.html`: "IP addresses that make too many requests during a given period may be subject to throttling"). No number published. Observed: ~8 queries today, all 200, no throttling. Two pulls per day, ≤ 2 pages each.

## 7. Sample record (live, 2026-12-11; contractor/applicant fields not selected)
```json
{"permit_number":"2026-152789 MP","permit_type_desc":"Mechanical Permit","permit_class_mapped":"Residential",
 "work_class":"Repair",
 "description":"Express FIRE REMEDIATION- Express repairs due to fire damage (propane grill fire 9.20.2026). One-story slab on grade. Replace fire damaged roof trusses ...",
 "tcad_id":"0239261508","original_address1":"2011 LANGDALE LN","original_zip":"78754",
 "issue_date":"2026-12-01T00:00:00.000","status_current":"Active","statusdate":"2026-12-01T00:00:00.000",
 "expiresdate":"2027-05-20T00:00:00.000",
 "link":{"url":"https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=13808794"}}
```

## 8. Distress signal and score weight
| Signal | Label | Weight | Why |
|---|---|---|---|
| `fire` | "fire damage repair permit in the last 2 years (city)" | **30** | Reuses the existing `fire` signal name and weight: "building fire in the last 2 years (fire dept)" = 30, "fire damage (city inspector)" = 30. |
| `permit_expired` | "repair or remodel permit expired without final inspection (city)" | **10** | Unfinished work is a real but noisy signal (many expire on paperwork). Same tier as `rental_reg` 10 and below `code_open` 15. Consider `tag_only` if review sees too many hot leads. |

Demolition permits (`work_class='Demolition'`, 1,065 residential in the last year) are **not** proposed as distress: in Austin they are mostly builder teardowns after a sale.

## Why not Fresno `PWP_AMANDA_Permits`
`https://gisprod10.co.fresno.ca.us/server/rest/services/PublicWorks?f=json` returned HTTP 200 with an F5 "Request Rejected" HTML page from this box on 2026-12-11 (with and without a browser User-Agent). The same host serves the live `fresno_ca` parcel pull from the GitHub runner (`data/fresno_ca/sources.json`, ok at 10:39 UTC), so it is probably an IP-range block, not a dead service. It could not be verified today, so no spec was drafted for it.
