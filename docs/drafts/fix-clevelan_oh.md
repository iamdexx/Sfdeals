# Fix spec: Cleveland (`clevelan_oh`) — city layers only

> **Update 2026-12-13 5:20 AM CT: already done on main.** Commit `893f26f` (4:47 AM CT) removed the Cuyahoga County parcel layer from `clevelan_oh.json`. The local city-only pull had exit 0, 45,826 leads and 11,589 hot. Nothing is left for Code Engineer. Stale should clear at the next heartbeat (about 6:17 AM CT). The rest of this spec is kept for the record.

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only.** Stale since 2026-12-11 3:52 AM CT. Leads kept: 45,826 (11,590 hot).

## County layer: skipped (Deaven)
`parcels:Cuyahoga County#2` (`gis.cuyahogacounty.gov/.../Open_Data_Parcels/MapServer/1`, "499 Token Required") is **skipped by Deaven's decision**. It was not probed, no account was opened, and it is not pursued. Code Engineer is recording it in `docs/sources-dropped.md`.

## City/county public layers (all healthy, live 2026-12-13)
| Layer | Source | Live count |
|---|---|---|
| parcels (Parcel_Analytics_(PUBLIC_DRAFT_)) | services3.arcgis.com/dty2kHktVXHrqO8i | 42,719 (heartbeat 46,840) |
| condemned (Current_Condemnations) | same org | 2,649 |
| fire (Complaint_Violation_Notices) | same org | 583 |
| housing_case | same org | 6,662 |
| vacant_viol | same org | 1,033 |
| boardup (Boardup_Permits) | same org | 2,112 |

All page queries returned rows.

## Root cause
The market trips the source guard only because the skipped county block is still in the config and fails every run with 499.

## Change needed (config)
Remove the second `counties` entry (Open_Data_Parcels) from `sfdeals/metro/configs/clevelan_oh.json`, or mark it `nonblocking` with the reason "skipped (Deaven): token required". Removing it is cleaner. The first parcel layer already covers the market, owners included. The next heartbeat should show `ok`.
