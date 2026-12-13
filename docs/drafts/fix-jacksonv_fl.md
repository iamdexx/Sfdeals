# Fix spec: Jacksonville (`jacksonv_fl`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (switch to keyset paging); not reproducible from the research box.** Stale since 2026-12-11 11:54 PM CT. Leads kept: 74,618 (2,818 hot).

## Failing layer
`parcels:Duval County`: `https://maps.coj.net/coj/rest/services/CityBiz/Parcels/MapServer/0/query`, where `PUSE = '0100' AND CURREXEMPT = 0 AND MAILADDR1 <> LONGNAME AND MAILADDR2 <> LONGNAME AND LNAMEOWNER NOT LIKE '%CONFIDENTIAL%'`.
- The heartbeat error since 11:54 PM CT Dec 11 is 400 "Pagination is not supported." Last good pull was 75,535 rows.

## Evidence (live 2026-12-13)
- Metadata: maxRecordCount 2000, `supportsPagination: true`, server 11.1.
- An engine-style query (same where, outFields, orderBy OBJECTID) worked at resultOffset 0, 2,000, 20,000 and 60,000: 2,000 rows each, `exceededTransferLimit` true. The backfill-style `RE_NOSPACE IN (...)` query also worked.
- So the error is **intermittent or runner-specific on the county server** (possibly a backend reload that briefly drops pagination support). Four in-run retries at 3/6/9 s were not enough across 8 heartbeats.
- `feat/metro-sources` fix `d3bb517` (keep paging when a layer caps pages) is **already on main as `807a610`** with an identical `sfdeals/stl/__init__.py`. It does not address this error.

## Change needed (config)
Set `"paging": "id"` and `"order": "OBJECTID"` on the Duval parcel spec. Main already has keyset paging (`_arcgis_by_id`, used by Detroit). It sends no `resultOffset`, so "Pagination is not supported" cannot occur. Then watch the next heartbeat.
- If it still fails, ask DevOps for the heartbeat run log's full request, to see whether the failure is in the by-id backfill or the main pull.
