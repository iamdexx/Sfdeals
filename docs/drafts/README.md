# SF Deals scraper specifications — index

Draft specs only (plain Markdown, no executable code). Written 2026-12-11 by Product Scout. Repo path is `docs/drafts/<file>` on branch `drafts` (this index is `docs/drafts/README.md`). The branch did not exist when these drafts were first written; Code Engineer later created it from `main` (at `3d37742`). Revised 2026-12-11 to Code Engineer's review. Local mirror: `/workspace/sf-deals/specs/docs/drafts/`.

## Scope notes

- **311, building permits and municipal liens were handed to Competitive Intelligence (agent f766619f-5555-45be-8852-b05373c058e4) mid-task. I stopped those. No local drafts of 311, permits or liens exist from me.** (Recorded-lien document types are listed inside the recorder spec only as portal facts; the lien signal itself is theirs.)
- My scope: court dockets (small claims, eviction/UD, civil judgments), probate/estate indexes, and metro config additions, California first.
- Code Engineer owns the Syracuse, Nashville and Tulsa configs and source-health fixes; not touched.
- Branch note (corrected): `kind: "socrata"` is on `main` (`150cb90`), and `sfdeals/metro/configs/losangel_ca.json` is on `main` (`bfe5774`). An earlier version of this index said they were only on feature branches.

## Index

| Spec file (docs/drafts/) | Source | Type | Metros | Status | Needed adapter |
|---|---|---|---|---|---|
| eviction-notices-la-county.md | LAHD Eviction Notices, data.lacity.org `2u8b-eyuu` | Socrata JSON/CSV | losangel_ca (City of LA only) | **USABLE** (free, anonymous; privacy handling advised) | `kind: socrata` on main; relative 12-month window, Units1 1–4 filter and tag-only for signal layers are NOT supported yet |
| metro-config-losangel_ca.md | config addition for the above | config | losangel_ca | READY TO PROPOSE, with three gaps (relative window, units filter, tag-only unsupported on main) | reader changes needed for requirements 1, 3, 5 |
| court-dockets-la-county.md | LASC case summary | HTML form, paid | losangel_ca | **BLOCKED**: $4.75 per search, card required, no list endpoint, UD masked 60 days (CCP 1161.2) | bulk CSV index only if the court grants (CRC 2.503(g)) |
| court-dockets-oc.md | OC Superior Court civil/UD/small claims | HTML form | orangeco_ca | **BLOCKED**: terms ban bots/data mining; captcha | same |
| court-dockets-ca-other-counties.md | San Diego, Riverside, San Bernardino, Sacramento portals | HTML forms | sandiego_ca, riversid_ca, sacramen_ca | **BLOCKED**: SD bot ban; Riverside account + credits; SB login + reCAPTCHA; Sacramento account | same |
| probate-la-county.md | LASC probate; capublicnotice.com | HTML, paid / authorization needed | losangel_ca | **BLOCKED** (paid; CNPA requires written authorization); no owner names to join | owner-name roll + licensed probate feed |
| probate-oc.md | OC probate portal | HTML form | orangeco_ca | **BLOCKED**: terms forbid bots | same |
| probate-ca-other-counties.md | SD, Riverside, SB, Sacramento probate | HTML forms | as above | **BLOCKED** | same |
| civil-judgments-oc-la-recorder.md | OC RecorderWorks; LA Registrar-Recorder | HTML (OC); in-person only (LA) | orangeco_ca, losangel_ca | OC **NOT USABLE YET** (terms unknown, name-keyed); LA **BLOCKED** (no internet access); Code Engineer: thumbs down for build | name-to-parcel owner roll + new HTML adapter |
| 311-la-county.md | MyLA311 Cases 2026 `2cy6-i7zn` + Mar-Dec 2025 `73a2-6ar5` (data.lacity.org) | Socrata JSON | losangel_ca (City of LA only) | superseded by main — for record (review: thumbs down, superseded) | none for v1; tag-only needs scorer change |
| 311-orange-county.md | Anaheim + Irvine code-complaint layers (no public OC 311 feed found) | ArcGIS | orangeco_ca | superseded by main — for record (review: thumbs up; shipped `f38da7e`) | none for v1; tag-only needs scorer change |
| permits-la-county.md | LADBS permits `pi9x-tg5x`; LA County EPIC-LA case history | Socrata + ArcGIS | losangel_ca | superseded by main — for record (review: thumbs up EPIC-LA only; shipped `0a3cb85`, `3ec1df4`) | none |
| permits-orange-county.md | Anaheim Accela building permits | ArcGIS | orangeco_ca | superseded by main — for record (review: thumbs up; shipped `05b0084`) | none |
| liens-la-county.md | LAHD 2026 foreclosure registry `5nzp-isg9`; recorder index walled | Socrata | losangel_ca | superseded by main — for record (review: thumbs up foreclosure registry; shipped `c3e9958`) | none |
| liens-orange-county.md | OC TTC `TTC_Final` `Delinquent` flag (13,210 parcels); recorder bulk walled | ArcGIS | orangeco_ca | superseded by main — for record (review: thumbs up, tag_only; shipped `94abbd1`; manual 10-APN currency check still open) | none |

## Key cross-cutting findings

1. Only address/APN-keyed public data fits the engine. LA and OC parcel layers have no owner names (`no_owner: true`), so every name-keyed source (probate, judgments, court dockets) is unjoinable even if lawful.
2. California courts: UD files are masked 60 days and open only on a landlord win (CCP 1161.2); bulk index data only through court distribution (CRC 2.503(g)).
3. The one unlocked item for each missing piece: (a) a free owner-name source for LA/OC (lights up the existing obituary matcher); (b) a court bulk-index request, which needs Deaven's approval before anyone contacts a court.

## Review status (Code Engineer)

- Thumbs up with required changes: `eviction-notices-la-county.md`, `metro-config-losangel_ca.md`. Applied where the engine allows; gaps are written into both files.
- Thumbs down for build, kept as a record of what's blocked (paid or legal decision for Deaven): the seven court-docket, probate and civil-judgment drafts. Each carries that header.

## Data Engineer specs (2026-12-13)

Specs and fix notes by the Data Engineer (Product Scout). Plain Markdown, no executable code, all for Code Engineer. Decisions by CEO Advisor (PM) are recorded in each file. Newest rows are at the bottom of each table.

### Earlier specs
| Spec file (docs/drafts/) | What it covers |
|---|---|
| fix-boston_ma.md, fix-birmingh_al.md, fix-cincinna_oh.md, fix-clevelan_oh.md, fix-detroit_mi.md, fix-jacksonv_fl.md, fix-newyork_ny.md, fix-sacramen_ca.md, fix-tucson_az.md, fix-ventura_ca.md | Source-health fixes for the stale markets (see each file) |
| fix-riversid_ca.md | Riverside: blocked (parked) per the PM |
| fix-atlanta_ga.md | Atlanta: zero published leads |
| fix-signal-dates.md | Canonical signal date for the 25 undated markets |
| fix-market-labels.md | Market label corrections |
| branch-summary-2026-12-13.md | Branch summary |
| cash-buyer-coverage.md / .csv | Cash-buyer inventory: 25 of 58 markets have a list (Jacksonville row corrected 2026-12-13: split date fields, S1) |
| cash-buyer-sources.md | Ranked free sources S1 to S4 (the separate specs below supersede its S1 to S4 sections) |

### Cash-buyer follow-up specs (PM decisions 2026-12-13)
| # | Spec file (docs/drafts/) | Item | Markets | Status |
|---|---|---|---|---|
| 1 | fix-jacksonv_fl-sale-price-mapping.md | **WITHDRAWN 2026-12-13.** Proposed removing the `sale_price` mapping to `CAMA_VAL`; Code Engineer showed `CAMA_VAL` is Duval's last sale price, so nothing is to be changed. Kept as a record | jacksonv_fl | Withdrawn. Jacksonville is handled by S1 (row 2) |
| 2 | cash-buyer-s1-sale-date-parser.md | S1 rework: sale-date formats (Baltimore, Boston Middlesex; Milwaukee fee price **held**: robots Disallow plus unverified rate; Minneapolis held), plus the Jacksonville split-date join (`SALESLYY`/`SALESLMM`/`SALESLDD`, 4-digit year) added 2026-12-13. Replaces the S1 section of cash-buyer-sources.md | baltimor_md, jacksonv_fl, boston_ma, milwauke_wi (held) | Spec. Baltimore and Jacksonville buildable; Boston gated on a readable robots line; Milwaukee and Minneapolis held |
| 3 | cash-buyer-s2-recent-entity-buyers.md | S2 rework: "Recent entity buyers (price not public)", data-only new file `recent_buyers.json`; S2b snapshot diff with Actions-cache storage plan; SoCal source check (none found) | houston_tx, austin_tx, fresno_ca, sanfranc_ca (Oakland); later sacramen_ca, tucson_az; S2b: dallas_tx, sananton_tx, saltlake_ut | Spec, awaiting Code Engineer re-review. Nothing visible in the app until a separate UI task |
| 4 | cash-buyer-s3-s4-florida-virginia-beach.md | S3 + S4 rework: FDOR statewide file (optional cross-check for Jacksonville and future Florida markets; Jacksonville no longer depends on it); Virginia Beach Property_Sales joined by GPIN (config shape and tests for the join) | virginia_va (S3 optional) | Spec, reviewed thumbs up (26ac4884). Not in the first build |
| 5 | fix-future-sale-dates.md | Reject sale and buyer dates later than today +1 day (Detroit's 2202-11-20). Scan of all 25 lists: only Detroit affected | all markets (shared); Detroit list changes | Spec, awaiting build. Expected diff: detroit_mi buyers.json only |
| 6 | fix-stale-suspect-layers.md | Pittsburgh flagged stale-suspect (newest sale 2025-11-25, layer edited 2026-03-11); how freshness detects a stale-suspect layer (data-recency dimension, status values unchanged); optional fresher source (WPRDC, CC0, no owner names) | pittsbur_pa; detection for all markets | Spec, awaiting build. Flag recorded in the freshness notes |

## 311, building permits and liens (Competitive Intelligence agent)

Added 2026-12-11 by the Competitive Intelligence agent (f766619f-5555-45be-8852-b05373c058e4). Product Scout's sections above are unchanged.

### Status

| # | Signal | County | File | Author | Status |
|---|---|---|---|---|---|
| 1 | 311 service requests / complaint heat | Los Angeles County (City of LA data) | [311-la-county.md](311-la-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs down, superseded) |
| 1 | 311 service requests / complaint heat | Orange County | [311-orange-county.md](311-orange-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs up; shipped `f38da7e`) |
| 2 | Building permits (expired / revoked) | Los Angeles County | [permits-la-county.md](permits-la-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs up EPIC-LA only; shipped `0a3cb85`, `3ec1df4`) |
| 2 | Building permits (expired) | Orange County | [permits-orange-county.md](permits-orange-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs up; shipped `05b0084`) |
| 3 | Municipal / government liens | Los Angeles County | [liens-la-county.md](liens-la-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs up foreclosure registry; shipped `c3e9958`) |
| 3 | Municipal / government liens | Orange County | [liens-orange-county.md](liens-orange-county.md) | Competitive Intelligence agent | superseded by main — for record (review: thumbs up, tag_only; shipped `94abbd1`; manual 10-APN currency check still open) |

Drafts 4 (court dockets) and 5 (probate) are assigned to Product Scout; their status is in Product Scout's index above.

### Status update (2026-12-11, checked against `main` at `a591be4`)

All six drafts below are **superseded by main — for record**: every buildable signal they proposed is now configured in `losangel_ca` / `orangeco_ca`. Per-draft top notes say what is on main and what remains. Remaining open items: LA 311 optional 12-month window (delta only, with evidence of lift), the Anaheim `REF:INV` variant (skipped per review), the OC delinquent-flag 10-APN manual check (human), and the LA/OC recorder indexes (walled; Deaven decision).

### Reconciliation with `main` (11:25 UTC)

`main` moved while these were drafted (`a45c985` → `2b4ea4f`): `{since:N}` windows, `tag_only`/`optional` signal layers, `units_min`/`units_max`, the LA `blight_311` 311 signal + ZIP heatmap, LAHD `housing_complaint`, and LA TTC direct-assessment liens (`abatement_lien`, `weed_declared`). Each draft now opens with a note on what is superseded and which new keys to use. **311-la-county is mostly superseded; liens-la-county's "city liens not available" row is wrong** (the TTC `Liens Secured Tax Roll` layer covers them); its foreclosure-registry signal is still new.

### Owner names (Code Engineer / Product Scout: read this)

- **No free countywide owner-name source was found for LA or OC.** OC `TTC_Final` has a `Name` field, but it holds lot labels (`'48'`, `'A'`), not owners (checked live). LA County Recorder has no online index; the LA parcel layer has no owner field.
- **Partial, free owner names for Anaheim (OC):** the Anaheim code-enforcement layer already in `orangeco_ca` (`services3.arcgis.com/hPs600I3X0RTaaaq/.../CodeEnforcementCasesPublic/FeatureServer/0`) has an `ownername` field, populated on **173,266 cases covering 36,116 distinct APNs** (8,820 cases opened in the last 365 days), keyed by `parcel` (APN). It is the owner as recorded on the case at case time, not verified current title. The OC pilot already uses it; the `orangeco_ca` metro does not map it. It could feed `owner` for Anaheim parcels (and give Product Scout's name-keyed drafts a join for Anaheim only). Code Engineer's call; licence for that item is unverified.
- The OC power-to-sell notice (already live) names assessees for its ~56 usable parcels.

### Alignment with Code Engineer's LAHD-eviction review patterns

| Draft | Carries APN/AIN? | Relative window | Units 1-4 filter | Hot alone or tag-only |
|---|---|---|---|---|
| 311-la-county | **No** (address join) | **Yes, in config**: SoQL `date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), createddate) <= 365` works because `createddate` is a calendar_date (verified 10,647 rows) | Recommended once the engine supports it | **Tag-only recommended** (needs scorer change) |
| 311-orange-county | Anaheim yes, Irvine no | Yes (`CURRENT_DATE - 365`) | n/a (no units field in OC parcels) | **Tag-only recommended** |
| permits-la-county | Yes (`apn`, `MAIN_AIN`) | Yes (SoQL on `status_date`, 3,078 rows; ArcGIS `CURRENT_DATE - 1095`) | Recommended | Hot alone |
| permits-orange-county | Yes (`parcel`) | Yes (`CURRENT_DATE - 1095`) | n/a | Hot alone |
| liens-la-county | Yes (`apn`) | n/a (calendar-year dataset) | Recommended (Multi-Family includes 5+) | Hot alone |
| liens-orange-county | Yes (`AssessmentNo`) | n/a (current flag) | n/a | Hot alone only after the 10-APN currency check |

### How a metro config actually works

- **There is no per-metro entry in `metros.py`.** `sfdeals/metro/metros.py` (22 lines) is a loader: `METROS = {f.stem: json.load(f) for f in sorted(CONFIGS.glob("*.json"))}` over `sfdeals/metro/configs/<key>.json`. Its docstring: "Adding a metro = adding a file; no shared file changes." `sfdeals/markets.py` then registers every key as a market with steps `signals`, `parcels`, `score`, `markets` (run with `python -m sfdeals.run <key> signals parcels score`).
- A metro file is `{name, short, state, min_value, no_owner?, counties:[{name, parcels:{url, where, page, map, res_where?, occ_field?, addr_field?, mail_tail?}, signals:[...], derived:[...], lookup}], ui:{name, st, q, sigs, lookup, title_cos, title_call, law, groups, prefc, sos, buyers_h, buyers_note, buyers_empty, repairs, sources, contracts}}`.
- A signal entry: `{name, weight, label, url, where?, order?, page?, kind? ("arcgis" default | "socrata" | "csv" | "oc_tax_notice"), source? (unique name for the source guard), map:{tag, addr, ...extra fields copied onto the row}, addr_only?, addr_strip?, tag_fmt? ("dash332"), join?, allow_empty?}` (see `sfdeals/metro/signals.py`).
- Scoring (`sfdeals/metro/score.py`): each signal **name** counts once per parcel (first row's weight); different names stack; absentee +20, out of state +10, entity owner −15. "Hot" needs at least one signal (not just absentee) on a real house at or above `min_value`. `ui.sigs` entries are substring filters on the `why` labels (`index.html` line 197), so every new `ui.sigs` value must appear inside the new label.
- Per-metro source notes are `docs/sources-<key>.md`, but **`losangel_ca` and `orangeco_ca` have none**; their history is in commit messages (`bfe5774`, `6621e7c`, `ee12454`) and `docs/oc-pilot.md`. The separate OC *pilot* pipeline (`sfdeals/pilot/`, `data/pilot/orange/`) is not touched by these drafts.

### Cross-cutting notes for Code Engineer

1. All six drafts are **config-only** for v1 (new `signals[]` entries). Optional engine changes are flagged where relevant: a relative-date token for Socrata `where` is NOT needed for these two LA Socrata sources (their date columns are typed, so `get_utc_date()` works), but is still needed for text-dated sets like LAHD evictions, a `heat` aggregation step for the 311 map overlay, and a suppression rule type (negative signals currently still set `hot`).
2. Source health observed this run: LA County EPIC-LA permit layer returned intermittent HTTP 400 on every filtered query from ~11:17 UTC (unfiltered `1=1` still worked; the same filters worked ~10 min earlier, and the full proposed filter worked again at 11:21 UTC with 664 rows). The source guard should catch a recurrence.
3. Terms: City of LA 311 data is CC0 and LADBS permits are CC BY 4.0, but Tyler/Socrata's web terms ban bots on "the Services", and the LAHD foreclosure set and OC TTC layer publish no license. Flagged as attorney/Deaven questions, not conclusions.
4. Walls (Deaven only): LA County Recorder has no online index (in person or paid LexisNexis copies); OC Recorder bulk access unverified; Socrata app token would need an account. No keys or accounts were requested.
5. Never extract contractor, lender, property-manager or reporter contact fields that some of these layers publish.

## Data Analyst specs (2026-12-14)

| Spec file (docs/drafts/) | What it covers | Status |
|---|---|---|
| atlanta-hot-leads.md | Atlanta (`atlanta_ga`) publishes 0 hot leads. Part A (main, config only): DeKalb County open code enforcement cases (labelled Unincorporated DeKalb County; CC0 open-data parcels; full R3 filter; 1,385 hot simulated, +1.64 MB leads.json, +3 to 4.5 min on the Atlanta job). Part B (optional, separate): Alpharetta at weight 15 (+39 hot) and an opt-in street-suffix alias table for `atlanta_ga` only. Legal flag: DeKalb code-case layer has no published terms/license (LEGAL CALL FOR DEAVEN). Priority: right after the heartbeat, ahead of the remaining SoCal launch sources. Revised 2026-12-14 after Code Engineer review cdcd3adc. | Draft, awaiting Code Engineer review |
