# Fix spec: Boston (`boston_ma`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: config-only (311 layer retired; CSV replacement).** Stale since 2026-12-11 3:52 AM CT. Leads kept: 19,030 (58 hot).

## Failing layers
`abandoned`, `unsafe`, `housing_complaint`: `https://gisportal.boston.gov/arcgis/rest/services/Live/lagan_311_cases_opened_past_30_days/FeatureServer/0/query` (where e.g. `land_usage IN ('R1','R2','R3') AND TYPE = 'Abandoned Building'`).
- Live 2026-12-13: HTTP 200 with `{"code":404,"message":"Service not found"}`. The `Live` folder now lists **0 services**. No 311 service exists in CityServices, ISD, Hosted or PublicSafety either.

## Moved or renamed: yes
The city retired the Lagan 311 system. data.boston.gov "311 Service Requests" (license **ODC PDDL**, public domain) has a new resource, **"311 Service Requests - NEW SYSTEM"** (CSV, about 38 MB, last modified 2026-12-12 17:22 UTC).
- Download URL: `https://data.boston.gov/dataset/8048697b-ad64-4bfc-b090-ee00169f2323/resource/254adca6-64ab-4c5c-9fc0-a6da622be185/download`.
- robots.txt **disallows `/api/` and `/datastore/`**, so use the `/dataset/.../download` path only. I hit `/api/3/action/package_show` once while finding the resource. Do not use the API in code.
- Header (28 columns): case_id, open_date, case_topic, service_name, assigned_department, assigned_team, case_status, closure_reason, closure_comments, close_date, target_close_date, on_time, report_source, full_address, street_number, street_name, zip_code, neighborhood, ..., ward, precinct, submitted_photo, closed_photo, longitude, latitude.
  - There is **no `land_usage`** and no parcel id.
- Sampled service_name values (two 400 KB byte ranges): "Unsatisfactory Living Conditions", "Unsafe Structure", "Insufficient Heat", "No Building Permit or Violation of Permit". "Abandoned Building" did not appear in the sample, so it is unverified.

## Change needed (config)
1. Re-point the three signals to `kind: csv` with the URL above.
   - `addr_only: true`, `join.addr: [street_number, street_name]`, `filter_re` on `service_name`.
   - abandoned: `^Abandoned Building` (verify); unsafe: `^Unsafe Structure`; housing_complaint: `^(Unsatisfactory Living Conditions|Insufficient Heat)` (Data Analyst to confirm).
   - Exclude `case_status = Closed`. The CSV reader on main has `filter`, `filter_re`, `empty` and `before_today`, but **no rolling date window**. Either accept all open cases (config-only) or add a `{since:N}` window to the CSV reader (small code change) to match the old 30-day layer.
2. The residential filter moves from the 311 layer to the parcel join. Suffolk parcels are already limited to LU R1/R2/R3.
3. Interim: mark the three signals `optional: true` so Boston publishes now.
