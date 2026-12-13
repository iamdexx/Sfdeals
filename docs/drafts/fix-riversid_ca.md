# Fix spec: Riverside (`riversid_ca`), PARKED as blocked (Cloudflare challenge)

Data Engineer (Product Scout) fix spec. Draft only, no code. Revised 2026-12-13 about 5:08 AM CT with the PM (CEO Advisor) decision: **Riverside is parked, not dropped.**

Earlier evidence comes from `data/status.json` / `data/riversid_ca/sources.json` on `main` at heartbeat `585492c` (2026-12-12 10:43 PM CT) and live probes on 2026-12-13, about 4:45–5:10 AM CT. The staleness display was checked against `main` at `94e7a2d`.

**Classification:**
- Code change: blocked status and "no fresh data" state. Code Engineer implements it.
- Contacting the county (allow-list or bulk file) is Deaven's decision, routed through CEO Advisor.
- **No workaround.**

Stale since 2026-12-10 11:05 PM CT. Leads kept: 4,870 (0 hot).

## 1. Block diagnosis (unchanged)
- Failing layers: `parcels:Riverside County` at `https://gis.countyofriverside.us/arcgis/rest/services/parcels/Parcels/MapServer/0`, and both `taxsale` layers under `https://gis.countyofriverside.us/arcgis_mapping/rest/services/App_TaxSaleInventory/...`.
- The layer metadata and even `robots.txt` return **HTTP 403** with `server: cloudflare`, `cf-mitigated: challenge` and a "Just a moment..." challenge page. Later, some probe requests from the research box passed (parcel count 249,963). So the challenge is selective, and GitHub runners get 403 on every heartbeat.
- This is intentional Cloudflare bot management, not an outage or a moved service. Passing sometimes is not permission.
- **Do not** use a browser solver, a different User-Agent, cookie replay, or the `util.via_proxy` (r.jina.ai) reader.
- Related: `sfdeals/sheriff.py` on main still reads Minnehaha pages through `via_proxy`. Commit `a3cc4c0` (not merged) removes that. This item is in CEO Advisor's queue for Deaven.

## 2. PM decision (2026-12-13)
1. **Park** `riversid_ca`. Mark it blocked (Cloudflare challenge).
2. Its stale leads must **stop counting as fresh**.
3. Users see an **honest "no fresh data"** state for the market.
4. Asking the county for an allow-list or a bulk file means contacting the county. That is **Deaven's decision**. **If he says no, the market is dropped.**

## 3. How staleness shows today (main `94e7a2d`)
- **`sfdeals/status.py`** writes `data/status.json` → `markets.<key>` with `updated`, `stale_since`, `stale_reason`, `hot`, `count`, `status`, `failed_sources`. `status` is only `ok`, `stale` or `missing`. It mirrors the same record into `data/<key>/coverage.json`.
  - Riverside today: `status: "stale"`, `stale_since: 2026-12-11T05:05:04Z`, `count: 4870`, `hot: 0`.
- **`data/<key>/leads.json`** keeps the last good leads with `stale_since` / `stale_reason` (`util.keep_previous_leads`). The run exits non-zero.
- **`data/markets.json`** (built by `sfdeals/metro/ui.py` from each config's `ui` block) holds only display text (`name`, `st`, `q`, `sigs`, `sources`, ...). It has **no freshness field**.
- **Next app:** `web/scripts/prepare-data.mjs` reads `status.json` and sets `fresh: st.status === "ok"` per market (line 84).
  - `/m/<market>` (`web/app/m/[market]/page.tsx` line 30) prints "Updated <ago>" and, when `!m.fresh`, appends " · some county records may be a few days old". That understates a two-day-old block.
  - The page still lists the stale rows, because `listed` is the row count.
  - The "aren't available yet" empty state shows only when `listed === 0`.
  - The homepage pulse counts `live = listed > 0` markets and sums their leads and hot, so Riverside's stale leads are counted there.
- **Classic app:** `index.html` line 183 calls `SFDMetro.render` with `meta` = `leads.json`.
  - `metro-template.js` shows "Data as of <as_of>" and lists the stale rows. Its label map has `stale: 'Out of date'`, but the market view doesn't use it.
  - It has a notice `#mt-unavailable` ("<place> records aren't available yet") only when there are no rows.
- `sfdeals/site.py` (classic SEO pages, not deployed) has the same `LABELS`.

## 4. Change needed
1. **Config** `sfdeals/metro/configs/riversid_ca.json`:
   - Add a top-level market flag, e.g. `"blocked": {"reason": "Cloudflare bot challenge on gis.countyofriverside.us (HTTP 403, cf-mitigated: challenge)", "since": "2026-12-11", "decision": "parked by PM 2026-12-13; county contact is Deaven's call"}`.
   - Keep the existing `nonblocking` text.
   - Don't change the sources. Stop retrying them each heartbeat: skip fetching a blocked market and keep the previous files unchanged.
2. **`sfdeals/status.py`:** when the market config has `blocked`, write `status: "blocked"` (new value), plus `blocked_reason` and `blocked_since`, in both `status.json` and `coverage.json`.
   - It must not fall back to `stale` or `ok`.
   - The heartbeat warning becomes `::warning title=<key> blocked::`.
3. **Next app:**
   - `web/scripts/prepare-data.mjs`: add `blocked: st.status === "blocked"`. Set `fresh: false` and `listed: 0` for a blocked market, so its stale rows stop counting as live. Exclude blocked markets from the pulse sums (`leads`, `hot`, `markets`).
   - `web/lib/types.ts`: add the `blocked` field.
   - `web/app/m/[market]/page.tsx`: when `m.blocked`, show the header line **"No fresh data"** and an empty state: **"No fresh data for <name>. The county's records can't be refreshed right now, so older leads aren't shown."** Don't show the stale list or the "some county records may be a few days old" note.
4. **Classic app:** `index.html` passes the market's `coverage.json` (or `status.json`) status into `SFDMetro.render`.
   - When the status is `blocked`, `metro-template.js` renders the same "No fresh data" notice instead of the list, map and filters.
   - Add `blocked: 'No fresh data'` to the `LABELS` map. Mirror it in `sfdeals/site.py` `LABELS`.
5. **Don't delete or edit** `data/riversid_ca/*` by hand. The kept leads stay on disk but are not shown or counted while the market is blocked.

**Acceptance:** after the change, the next heartbeat shows `riversid_ca` as `status: "blocked"` in `data/status.json`. `/m/riversid_ca` and the classic market view show "No fresh data" with no rows, and the homepage totals no longer include Riverside's 4,870 leads.

## 5. Exit from parked
- **Deaven approves contacting the county** and the county grants access or a bulk file: unblock and restore the pulls.
- **Deaven says no:** drop `riversid_ca`. That is a separate change for CEO Advisor to schedule.
- Until then, no new Riverside source is pursued.
