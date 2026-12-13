# Fix spec: Detroit (`detroit_mi`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (slow slices; smaller pages / keyset paging).** Stale since 2026-12-12 9:01 AM CT. Leads kept: 60,111 (3,098 hot).

## Failing layer
`signal:Wayne County:blight#3`: `https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer/0/query`. It is slice 3 of 8 (`... AND parcel_id >= '1500' AND parcel_id < '1700'`), default page 2000 and offset paging.
- Heartbeat error: HTTP 504 Gateway Timeout. The other seven slices were ok at 10:29–10:38 PM CT Dec 12.

## Evidence (live 2026-12-13)
- Counts for every slice answer quickly (465–690 rows each).
- The 2-row ordered page query timed out after 40 s on **different slices on different tries**. In one run slices 1, 2 and 6 timed out; slice 3 then returned 690 and slice 4 returned 575.
- `parcels:Wayne County` (already `paging: id`, page 1000) also timed out on a count once, but its ordered page query worked.
- So the blight_tickets hosted layer is **slow on ordered offset queries with the long IN-list where clause**. It is not moved and not blocked. The heartbeat's 120 s timeout and 4 retries are sometimes not enough.

## Change needed (config)
On all eight `blight` slices, set `"paging": "id"` and `"order": "OBJECTID"` (the ordered probe queries accepted OBJECTID) with `"page": 1000`. If slice 3 still 504s, split it into two (1500–1600 and 1600–1700).
- Optional DevOps follow-up: `signals.py` passes no timeout to `arcgis()`, and `fetch_json` uses 120 s, so a longer timeout for this host would be a small code change.
