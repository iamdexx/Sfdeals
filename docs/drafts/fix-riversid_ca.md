# Fix spec: Riverside (`riversid_ca`)

Data Engineer (Product Scout) fix spec. Draft only, no code. Evidence from `data/status.json` / `data/<market>/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) plus live probes from the research box on 2026-12-13, about 4:45–5:10 AM CT (1–3 light queries per layer). Code Engineer implements; a market is fixed only when a heartbeat after the commit shows it `ok` in `data/status.json` and QA confirms.

**Classification: paid/terms/legal → Deaven. This is a bot block (Cloudflare managed challenge). No workaround specced.** Stale since 2026-12-10 11:05 PM CT. Leads kept: 4,870 (0 hot).

## Failing layers
- `parcels:Riverside County`: `https://gis.countyofriverside.us/arcgis/rest/services/parcels/Parcels/MapServer/0`
- `taxsale` (both): `https://gis.countyofriverside.us/arcgis_mapping/rest/services/App_TaxSaleInventory/TaxCollectorInventoryWebApp...`

## Evidence (live 2026-12-13, one metadata request plus robots.txt)
- `.../parcels/Parcels/MapServer/0?f=json` returns **HTTP 403** with `server: cloudflare`, `cf-mitigated: challenge`, a `__cf_bm` cookie, and an HTML "Just a moment..." page that loads `challenges.cloudflare.com`.
- Even `https://gis.countyofriverside.us/robots.txt` returns the same 403 challenge.
- Later in the same session, the probe's POST queries from the research box went through: parcel count 249,963; tax-sale layer 2 count 586 with a 2-row page; tax-sale layer 1 count 595, but its page failed with 500 "Error performing query operation". So Cloudflare challenges **selectively**, by client, IP or request, and GitHub runners get the 403 on every heartbeat.
- This is **Cloudflare bot management in front of the county host**: an intentional anti-bot control, not an outage or a moved service. That some requests pass is not permission. Tuning requests until they pass would be a bypass.

## Rule
The role file forbids bypassing access controls. Do **not** use a browser-automation solver, a different User-Agent, cookie replay, or the `util.via_proxy` (r.jina.ai) reader.
- Related flag: `sfdeals/sheriff.py` on main still reads Minnehaha pages through `via_proxy` for a bot-challenged source. `feat/metro-sources` commit `a3cc4c0` "stop bypassing the Minnehaha bot challenge" is **not merged**. Deaven should know.

## Change needed
1. Keep `nonblocking` with its current reason. No config or code change gets past this lawfully.
2. **Deaven decides:** ask Riverside County GIS for allow-listing or a bulk parcel/tax-sale file, or accept the gap. Optionally, CEO Advisor could decide to drop `riversid_ca`, since 0 hot leads are left. San Bernardino has its own healthy market, `sanberna_ca`.
