# Spec: Syracuse inactive water account flag (parcel field `WTR_ACTIVE`)

- **Source slug:** `syracuse-water-inactive`
- **Market:** `syracuse_ny` (exists only on branch `feat/metro-sources`, commit `3124dea`; not on main)
- **Audit row:** #12, water meter/usage by parcel ("PARTIAL (branch-only, one metro)... Needs a merge"). Memphis MLGW shutoff layers stay out (customer names, no parcel id).
- **Drafted:** 2026-12-11 by Sourcing Agent. Public endpoint only.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| Parcel layer (carries the flag) | `https://services6.arcgis.com/bdPqSfflsdgFRVVM/arcgis/rest/services/QPD_2026_10_19_L1_ODP_view/FeatureServer/0` | 200 | 2026-12-11 ~11:16 UTC |
| Item page ("Syracuse Parcel Map (2026 Q3)", owner `admin_syr`) | `https://www.arcgis.com/home/item.html?id=ffe3f6b2d01448eba3b1b0426055be51` | 200 | 2026-12-11 |

## 2. Format and pagination
ArcGIS FeatureServer, `f=json`. `maxRecordCount` 2000; paginate `resultOffset` / `resultRecordCount` with `orderByFields=FID` (the branch config already uses `page: 2000`, `order: FID`).

This is not a separate pull: it is a **derived** rule on the parcel record (the branch config already lists `WTR_ACTIVE` in `parcels.extra`).

Counts today (whole layer): `A` 33,175 · `I` 1,192 · blank 6,773 · `MULT ACCOUNTS - CONFLICTING ACTIVITY` 78. Inactive and 1–4 residential units: **792**.

## 3. Field mapping to parcel / APN
| Field | Use |
|---|---|
| `SBL` | parcel `tag` (section-block-lot, e.g. `002.-04-06.0`); already the branch config's tag. Keep as string. |
| `WTR_ACTIVE` | derived rule `in: ["I"]`. Treat blank and `MULT ACCOUNTS...` as no signal. |
| `FullAddres`, `Zip` | address (already mapped) |

No join needed — same row.

## 4. Update cadence
Quarterly snapshot. Item title "2026 Q3"; `dataLastEditDate` 1792530923818 ≈ 2026-10-19. **The service name embeds the snapshot date** (`QPD_2026_10_19_...`), so the URL will change with the next quarterly release. Recommend Code Engineer resolve it at run time by searching `https://www.arcgis.com/sharing/rest/search?q=owner:admin_syr "Syracuse Parcel Map"` and taking the newest, or add a row-guard alert when the old service 404s.

## 5. Terms of use / license
Item `licenseInfo` links to `https://data.syr.gov/pages/termsofuse`. Quoted:
> "Unless otherwise noted on an individual document, file, web page or other item, the City grants users of City Datasets permission to reproduce materials published by the City on Open Data Syracuse so long as the City is noted as the source..."
> "The use of Open Data Syracuse shall not constitute or imply any warranty whatsoever..."

**Redistribution concern:** low; attribution required ("Source: City of Syracuse"). Field definition from the item's data dictionary: "WTR_ACTIVE — Water activity code ("I" = Inactive; "A" = Active) — City of Syracuse - Water". It describes the account, not a person; no customer names.

## 6. Rate limits
ArcGIS Online hosted layer; no published anonymous limit. Observed today: 5 requests, all 200. The parcel pull is already ~21 pages; this adds zero requests.

## 7. Sample record (live, 2026-12-11; owner shown is an LLC — personal names would be redacted)
```json
{"SBL":"002.-04-06.0","FullAddres":"339 WOLF ST & CARBON ST","Zip":13208,"WTR_ACTIVE":"I",
 "IPSVacant":"Commercial","IPS_Condit":" ","n_ResUnits":4,"yr_built":1940,"total_av":100000,
 "LU_parcel":"Converted Res","Owner":"WOLF STREET PROPERTIES LLC"}
```

## 8. Distress signal and score weight
Signal `water_off`, label "water account inactive (city water dept)". **Weight 20** — keeps the weight already on `feat/metro-sources` and matches the tier of the other vacancy indicators in the same config (`vacant` 20, `vacant_reg` 20) and `vacant_bldg` 20 elsewhere. Inactive water on a 1–4 unit house is a strong vacancy proxy, but not stronger than an official vacancy list, so it should not exceed 20.

## Note for Code Engineer
Shipping this only needs `feat/metro-sources` merged (audit surprise #8: that branch is 51 commits behind main and a raw tree diff deletes the SoCal configs — merge, don't copy). No new fetch code.
