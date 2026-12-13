# Cash-buyer spec S2: "Recent entity buyers (price not public)", data only, plus the SoCal source check

Data Engineer (Product Scout) spec for Code Engineer. Draft only, no code. Replaces the S2 section of `cash-buyer-sources.md` (rejected by Code Engineer, `review/cash-buyer-sources.review.md`, commit `fd2f6b3c`). CEO Advisor (PM) approved S2, the snapshot-diff approach for Dallas, San Antonio and Salt Lake, and the label rule (2026-12-13). Live checks 2026-12-13, read-only, 1–3 rows per query, 1.2 s between calls.

**Label rule (exact, from the PM):** a list built without a price is titled **"Recent entity buyers (price not public)"**. Never "cash buyers", "cash" or "bought for cash" anywhere it appears, because no price and no payment method is known.

## Response to the Code Engineer review (point by point)
| # | Review point | Where handled |
|---|---|---|
| 1 | Hennepin and robots | Not S2. See `cash-buyer-s1-sale-date-parser.md`. Every S2 source below has a named endpoint and a robots/terms line. |
| 2 | SoCal section | **The SoCal section below.** Result: no SoCal metro has a free sale price or a usable sale date plus owner name. S2 gives SoCal nothing. |
| 3 | Define the signal | Below: list-only, a new file, no signal name, no severity, no weight, no hot or tag-only rule, no effect on lead scoring. |
| 4 | S2 UI work | **Data only.** The label text is written into a new data file and config strings. No component, page or UI text changes. See "Why a new file" for the consequence. |
| 5 | S2b storage plan | The S2b section: file paths, byte caps, retention, repo-growth answer, entity-only filter. |
| 6 | Tests | The Tests section. |
| 7 | Existing-market safety | The 25 non-empty `buyers.json` files and every other market's output stay byte-identical (acceptance test below). |
| 8 | Milwaukee derived price | Not S2. See S1. |
| 9 | S3 and S4 scope | Not S2. See `cash-buyer-s3-s4-florida-virginia-beach.md`. |
| 10 | Label rule | Kept exactly. Enforced by a test that the string "cash" never appears in the new file or in the new config strings. |

## What this is: a list-only feature
- It is **not a lead signal.** No signal name, no severity, no score weight, no hot or tag-only rule. It never touches `leads.json`, scores or ordering.
- It adds one new engine-written file per enabled market: `data/<m>/recent_buyers.json`. `data/<m>/buyers.json` for those markets stays `[]`, exactly as today.

## Why a new file (and what it means for the app)
The Next app hard-codes "cash buyers" wording in several places: the assistant (`Assistant.tsx`: "most active cash buyers … from public deed records"), the deal chat (`DealChat.tsx`: "bought the most property for cash"), the Cash buyers tool and the home tile ("Cash buyers from deed records"). All of them read `buyers.json`. If price-less rows were written into `buyers.json`, those lines would call them cash buyers, which breaks the label rule, and fixing it is UI work that is paused. So S2 writes a **separate** file that no component reads. **Nothing becomes visible in the app until a later UI task reads `recent_buyers.json` and prints its `label`.** That task is not part of this spec; it needs a UI owner and a PM decision. Code Engineer should confirm whether `web/scripts/prepare-data.mjs` copies every file in `data/<m>/` or a fixed list (not verified); either way the file is harmless.

File shape (engine-written, never hand-edited):
`{"label": "Recent entity buyers (price not public)", "note": "<per-market text>", "as_of": "YYYY-MM-DD", "window_months": 18, "basis": "owner-change date" | "first seen by our nightly pull", "buyers": [{"name", "buys", "last", "mail"}]}`. No `typical`, no price, no total. The `note` text states that the date is the county's owner-change or recording date (S2a) or the day our pull first saw the new owner (S2b), that a change can be a trust or LLC transfer rather than a purchase, and that no price is available.

## S2a: date already pulled (price-optional mode)
Config key on the market (parcels entry): `"buyers_mode": "entity_date_only"`. When set, the engine runs the existing entity filter (ENTITY, excluding GOVBANK and BUILDER), requires 2 or more owner changes inside the 18-month window, skips the $10,000 price test, drops future dates (see `fix-future-sale-dates.md`), and writes `recent_buyers.json` instead of `buyers.json`. Without the key, behaviour is unchanged.

| Market | Layer (already in config) | Date field (already mapped as `sale_date`) | Live evidence | Terms / robots |
|---|---|---|---|---|
| houston_tx | `https://www.gis.hctx.net/arcgishcpid/rest/services/HCAD/Parcels/FeatureServer/0` | `new_owner_date`, epoch ms | 3-row sample: dates 2020 to 2026-05. Meaning is "date the current owner took the roll", not a verified deed date. | HCAD bulk files are public; `hcad.org/robots.txt` allows `*` (Crawl-Delay 3). `gis.hctx.net` robots not checked. |
| austin_tx | `https://gis.traviscountytx.gov/server1/rest/services/Boundaries_and_Jurisdictions/TCAD/MapServer/0` | `deed_date`, epoch ms | `{"deed_date":1062720000000,"py_owner_name":"DOKKA RAMABHADRA R & SWATI P"}` | Public county ArcGIS layer; robots not checked this run. |
| fresno_ca | `https://gisprod10.co.fresno.ca.us/server/rest/services/FC_PARCEL_SELECT/MapServer/0` | `RECORDING_DATE` | Layer metadata call failed earlier; **re-check the field type before building.** | Public county layer; robots not checked. |
| sanfranc_ca (this entry is Alameda County, Oakland, not San Francisco) | `https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/AC_Parcels2020/FeatureServer/0` | `LAST_DOCUMENT_DATE`, epoch ms | Field present; no sample re-read this run. The layer name says 2020: check `editingInfo` before trusting recency (see `fix-stale-suspect-layers.md`). | Public ArcGIS Online item. |
| sacramen_ca | `.../PARCELS/MapServer/8` | `DOCUMENT_DATE` | Parcel layer disabled by the county (`fix-sacramen_ca.md`). Add when the pull returns. | n/a |
| tucson_az | Pima layer | `RECORDDATE` (not mapped today) | City host in maintenance (`fix-tucson_az.md`). Add when the pull returns. | n/a |

For hosts shown as "robots not checked", Code Engineer records the robots line in the PR before enabling, as the review requires. The `*.arcgis.com` hosts return HTTP 403 for `robots.txt` to plain requests; that is not a policy and nothing was worked around.

## S2b: snapshot diff for markets with no date field (dallas_tx, sananton_tx, saltlake_ut)
Layers: Dallas `.../CRMHostedLayers/FeatureServer/0` (`Owner1`), Bexar `https://maps.bexar.org/arcgis/rest/services/Parcels/MapServer/0` (`Owner`), Salt Lake `https://apps.saltlakecounty.gov/arcgis/rest/services/Land/MapServer/1` (`own_name`). Texas and Utah do not disclose sale prices, and these layers carry no sale or deed date. Idea: each run compares each parcel's owner to the previous run. A parcel whose owner changed **to an entity** is a "recent entity buyer", dated by the day our pull first saw it. Label text must say "first seen by our nightly pull", never "bought on".

**Where the state lives (answer to review point 5): not in git.** A snapshot committed every heartbeat would add its full size to the repo history each run (at 3.5 MB and 9 heartbeats a day, roughly 11 GB of history per market per year before compression). So:
- **Snapshot store: the GitHub Actions cache,** one key per market (for example `owner-snapshot-<m>-<run id>`), restored by prefix at the start of the pull and saved at the end. Only the latest snapshot per market is kept (older keys deleted or left to cache eviction). **Retention:** a snapshot older than 14 days is discarded and the market re-baselines.
- **Size cap per market: 4 MB raw** (about 250,000 parcels at 14 bytes: an 8-byte hash of the parcel tag and a 6-byte hash of the normalized owner). Parcels past the cap are skipped, in tag order, and the file records how many. Three markets use at most about 12 MB of the repository's cache allowance.
- **What is stored:** hashes only. No owner text, no address, no tag text. A person's name is never written, not even hashed-and-readable; the hash is one-way and the cache is private to the repository's workflows.
- **What is committed (the only repo growth):** `data/<m>/recent_buyers.json`, same shape as S2a, plus an `events` array of detected owner changes: `{owner (entity name only), first_seen}`, pruned to 18 months, capped at 2,000 events and about 200 KB. Entity names are already published in leads. **No personal-name owner is ever stored or published**: the entity filter runs before an event is recorded.
- **Guards:** (1) normalize the owner string before hashing (uppercase, strip punctuation, collapse spaces) to avoid false changes; (2) if more than 3% of the snapshot's parcels change owner in one run, treat it as a county roll refresh, discard that diff, re-baseline and keep the previous list; (3) no snapshot in the cache means an empty list and `as_of` null, never a guess.
- **Honest limits to print in `note`:** the list is empty until two runs exist, undercounts transfers between two pulls, and dates are first-seen dates. This needs a change to the heartbeat workflow (cache restore and save steps): that is a DevOps or Code Engineer item, flagged here, not specced in YAML.

## SoCal: is there any free sale price or usable sale date plus owner name?
Required SoCal metros per Code Engineer's review. Method: the config's own parcel layer (`?f=json` field scan, 2026-12-13) plus ArcGIS Online search for county sales and assessor layers (109 results reviewed, none an assessor sales layer for these counties).

| Metro | Layer checked | Owner names in config? | Sale date / price found | Free source? |
|---|---|---|---|---|
| orangeco_ca | `https://ocgis.com/arcpub/rest/services/LegalLotsAttributeOpenData/FeatureServer/0` | **No** (`no_owner: true`) | `DocNum`, `DocRefNo`, `DocRefDate` (string), `AssdAmt` (assessed amount). No price; meaning of `DocRefDate` unverified. | **None found.** No owner names, so a buyer list is impossible even with a date. |
| losangel_ca | `https://public.gis.lacounty.gov/public/rest/services/LACounty_Cache/LACounty_Parcel/MapServer/0` (92 fields) | **No** (`no_owner: true`) | No sale fields. | **None found.** No owner names. |
| sanberna_ca | `https://services.arcgis.com/aA3snZwJfFkVyDuP/arcgis/rest/services/Parcel_Address_Check/FeatureServer/0` (9 fields) | **No** | No sale fields. | **None found.** |
| sandiego_ca | `https://webmaps.sandiego.gov/arcgis/rest/services/DoIT_Public/DoIT_Public/MapServer/4` (56 fields) | **No** | `DOCTYPE`, `DOCNMBR`, `DOCDATE` (string). No price. | **None found.** No owner names. |
| ventura_ca | `https://maps.venturacounty.gov/arcgis/rest/services/SDs/MyZoning/MapServer/1` (121 fields) | Yes (`NAME_1`) | `DT_SALE`, `SP`, `DOC_DT` all null on the rows sampled. Not an assessor roll. | **None found.** Owner names exist but no usable date. |
| imperial_ca | `https://services1.arcgis.com/fwUrSNrE506Uxp7v/arcgis/rest/services/Assesors_Parcels_Update_2026/FeatureServer/0` (80 fields) | Yes (`Assessee`) | `DocumentNo`, `CurrentDoc` only: no date, no price. | **None found.** |
| riversid_ca | `https://gis.countyofriverside.us/arcgis/rest/services/parcels/Parcels/MapServer/0` | Yes | HTTP 403 (Cloudflare challenge); **parked by the PM, do not pursue**. | n/a |
| Kern, Santa Barbara | No config exists in the repo | n/a | **Not researched.** Nothing is claimed. | n/a |

**Conclusion: SoCal has no free sale-price or sale-date source that fits the engine, and S2 does not help it.** Four of the six SoCal configs have no owner names at all. Fresno and Oakland (S2a) are not SoCal and must never be described as SoCal progress. Any SoCal buyer data would need a county recorder bulk file or a paid deed feed: that is Deaven's wall, nothing was contacted and nothing is priced.

## Tests (Code Engineer)
1. `entity_date_only` unit test: three entity owners (2 changes in window, 1 change in window, 2 changes with one outside 18 months), a bank, a builder and a person-owner; expect only the first owner, sorted by `buys` then name, `last` = newest date.
2. Future date inside a list (`2202-11-20`) is dropped, not counted.
3. Label test: the written file's `label` equals "Recent entity buyers (price not public)" exactly, and neither the file nor the new config strings contain "cash" (case-insensitive).
4. `buyers.json` for every S2 market is `[]` after the run (nothing leaks into the price list).
5. No `typical`, `total` or price keys exist anywhere in `recent_buyers.json`.
6. S2b: first run (no snapshot) gives an empty `buyers` list and `as_of` null; second run with one owner changed to an LLC gives one event dated by the run; owner changed to a person gives none; punctuation-only change gives none; more than 3% changed triggers the roll guard and keeps the previous list; a 15-day-old snapshot is discarded; a snapshot above the 4 MB cap is truncated and the skipped count is recorded.
7. S2b privacy test: the cache payload and the committed file contain no person-name strings (scan against the owner column of a fixture).

## Existing-market safety (acceptance test)
Before and after, one heartbeat on a branch: the 25 non-empty `buyers.json` files are **byte-identical**, every other market's `buyers.json` is identical, and every `leads.json` is identical apart from normal drift. The only new files are `recent_buyers.json` for the markets that set `buyers_mode`.

## Rollout
1. S2a for houston_tx, austin_tx, fresno_ca (after the field check) and sanfranc_ca (after the freshness check). 2. S2b only after the Actions-cache steps are agreed by DevOps. 3. UI display is a separate, later task (paused) and needs a PM decision.
