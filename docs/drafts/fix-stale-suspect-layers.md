# Fix spec: flag a layer as stale-suspect (Pittsburgh) and how freshness should detect one

Data Engineer (Product Scout) fix spec for Code Engineer. Draft only, no code. Requested by CEO Advisor (PM), 2026-12-13, and unchanged by the later re-plan. Evidence: live layer metadata and one statistics query on 2026-12-13 about 8:20 AM CT, published `data/*/buyers.json` on `origin/main`, `sfdeals/status.py` behaviour as described in `docs/agents/data-engineer.md`.

## Pittsburgh (pittsbur_pa): flagged stale-suspect
- Config parcel layer: `https://services1.arcgis.com/YZCmUqbcsUpOKfj7/arcgis/rest/services/Housing_Density/FeatureServer/0` (internal name `ParcelsComputr_FeatureToPoin`). Maps `saledate` (epoch ms) and `saleprice` (string).
- **Newest `saledate` in the whole layer: 2025-11-25** (96,716 dated rows), measured today. That is **383 days ago**. The published buyer list's newest purchase is 2025-11-19 (389 days, "13 months"), 36 buyers.
- **Layer last edit: 2026-03-11** (`editingInfo.dataLastEditDate`, 277 days ago). The layer was refreshed in March with sales that stop in November 2025, so it is a periodic snapshot that has not been updated since.
- **Why status says ok:** `status.json` measures whether the pull worked and how far a market lags the newest market (6 hours). It does not look at how old the data inside a layer is. The pull succeeds, so Pittsburgh shows `ok`. That is the gap this spec closes.
- **Consequences:** (1) the buyer list is a year old and will shrink as months pass; with the engine's 18-month window (540 days) it empties around **2027-05-19** unless the layer is refreshed; (2) the same layer feeds lead owner, mailing and last-sale fields, so absentee and last-sale lines may also be old; (3) the signal layers for Pittsburgh are separate and unaffected.
- **Freshness notes updated** (local files `freshness-2026-12-13.md` and `.csv`, not in the repo): Pittsburgh status stays `ok` and carries the note "stale-suspect: Allegheny parcel layer has no sales after 2025-11-25 and was last edited 2026-03-11".

## How freshness should detect a stale-suspect layer
Add a second freshness dimension, **data recency**, separate from pull health. `status` keeps its three values (ok, stale, missing) and its 6-hour meaning, unchanged.

**Checks per parcel layer that maps a `sale_date` (and per signal layer with a mapped `date` once `fix-signal-dates.md` ships):**
1. **Newest date in the data the engine already pulled (no new request).** After the parcel pull the engine has every row. Compute the newest valid `sale_date` (after the future-date rule in `fix-future-sale-dates.md`). Write it to `data/<m>/coverage.json` as `newest_sale_date`. This is the primary check; it costs nothing.
2. **Layer last-edit date (one metadata call per layer, at most once a day, cached).** `editingInfo.dataLastEditDate` from `?f=json`, written as `layer_edited`. Only a corroboration: some layers carry no `editingInfo`, and a layer can be edited without new sales.
3. **Peer comparison.** Compare against the freshest layer of the same market where one exists; informational only.

**States (starting thresholds; the Data Analyst and PM may change them):**
| State | Rule | Today's example |
|---|---|---|
| `ok` | `newest_sale_date` within 120 days of today | most markets |
| `watch` | 121 to 270 days | candidates from the published buyer lists, true maxima still to be measured: providen_ri (newest buyer 2026-06-22, 174 days), louisvil_ky (2026-07-14, 152 days) |
| `stale_suspect` | more than 270 days, or `layer_edited` older than 180 days **and** `newest_sale_date` older than 120 days | **pittsbur_pa: 383 days and layer edited 277 days ago** |
| `unknown` | no date mapped, or fewer than 50 dated rows | markets with no sale date (the 33 empty buyer lists) |

The "watch" candidates come from `buyers.json` newest purchase dates, which are biased low (a list shows only the 150 busiest buyers); they are a screen, not a finding. Do not report them as stale.

**Outputs (engine-written, never hand-edited):**
- `data/<m>/coverage.json`: `newest_sale_date`, `layer_edited`, `recency` (the state), `recency_checked`.
- `data/status.json`: a new per-market `recency` field beside the existing `status`. **The `status` values and `LAG_HOURS` logic do not change**, so no market flips to stale because of this.
- 6-hour report and freshness table: a line "ok, stale-suspect (buyers layer)" with the dates. No alert to Deaven; the PM decides.
- Config text (data only): a per-market `ui.buyers_note` may say when the sale data ends. No component change; any display of the state in the app is a separate UI task.

## Optional fix for Pittsburgh (needs a PM decision; not part of the flag)
A fresher public source exists and was checked today:
- **WPRDC "Allegheny County Property Assessments"** (CKAN, `https://data.wprdc.org/dataset/property-assessments`), resource "Property Assessments Parcel Data (API version)" `65855e14-549e-4992-b5be-d629afc676fa`. Dataset metadata modified **2026-12-01**; license **Creative Commons CCZero**. Fields include `PARID`, `SALEDATE` (string `MM-DD-YYYY`), `SALEPRICE`, `SALECODE`, `PREVSALEDATE`, `USEDESC`, `HOMESTEADFLAG`, `CHANGENOTICEADDRESS1`. Live count of rows with a 2026 sale date: **24,649**; sampled dates include 11-06-2026 and 11-02-2026.
- **Terms:** `data.wprdc.org/robots.txt` says explicitly that use of the CKAN API (`/api/`) and the DataStore dumps from scripts is welcome. No key.
- **Gap:** it has **no owner name**, so it cannot replace the parcel layer. It could supply price and date, joined by parcel id to the existing owner layer. That is the "sales layer joined by tag" feature spec'd for Virginia Beach in `cash-buyer-s3-s4-florida-virginia-beach.md` (S4), plus a CKAN datastore reader (new) and the `MM-DD-YYYY` date format (the extension in `fix-signal-dates.md` C1). Whether the existing Pittsburgh `tag` equals `PARID` is **not verified**.
- Not to be built before S4 is re-reviewed. Listed so the PM can choose between living with the flag and a new source.

## Tests
1. A fixture layer whose newest sale is 383 days old gives `stale_suspect`; 100 days gives `ok`; 200 days gives `watch`; a layer with fewer than 50 dated rows gives `unknown`.
2. `layer_edited` 277 days old with a newest sale 130 days old gives `stale_suspect`; with a newest sale 90 days old gives `ok`.
3. A future date does not become the newest date (uses the shared future-date rule).
4. `status.json` `status` values for all 58 markets are unchanged by the feature (a market never flips to stale because of recency).
5. A layer with no `editingInfo` still gets a state from check 1.

## Acceptance (existing-market safety)
Before and after, one heartbeat on a branch: `leads.json` and `buyers.json` for all markets are byte-identical; `status.json` differs only by the new `recency` field; `coverage.json` differs only by the new fields. Expected states today: pittsbur_pa `stale_suspect`; the true maxima for providen_ri and louisvil_ky decide whether they show `watch`.

## Signal and weights
None. This is a data-quality indicator, not a lead signal, and changes no score.
