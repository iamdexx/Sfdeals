# Orange County regional pilot

## Distress-first correction (December 2, 2026)

The default OC list now reads `data/pilot/orange/distress.json`, **not the Anaheim case list**.
It contains 56 tax-notice candidates from 20 OC cities/communities, each with an individual/trust
assessee in the official notice, a unique exact county parcel match, usable situs and county bedroom/year-built
evidence. This is residential evidence, **not verified 1–4-unit use, owner occupancy or current ownership**.
All 56 have published assessee names and county mailing addresses. One also matches the recent Anaheim case feed.
The source amounts total $1,250,691.79 **as of June 30, 2026**, not a current balance.

### Tax sources and audit

- June 2026 impending-power-to-sell notice: 184 entries, parsed by PDF row band and table column;
  amounts as of June 30, 2026, first publication June 1. This is a notice of impending authority, NOT a scheduled auction.
- September 2026 three-year delinquency notice: four tax subaccounts, all with dotted suffixes.
  These cannot be safely mapped by deleting the suffix and are withheld for review. This list only includes
  undeliverable reminders, not all three-year delinquent accounts.
- June 2026 impending-default newspaper page is a general notice, not a parcel roll; not imported as fictitious leads.
- Exact source URLs, notice/amount dates, PDF pages/items and SHA-256 hashes are retained in coverage and signals.
- 128 of 184 parcel entries are excluded. Reasons can overlap: missing building evidence (128),
  missing situs (72), nonstandard/mobile/possessory assessment (48), entity/institution assessee (32),
  ambiguous/unmatched parcel (2). No vacant lots, businesses or unmapped subaccounts are silently promoted.
  Audit is `data/pilot/orange/distress-review.json`.

### Current taxes are NOT verified

The live county tax-bill application uses a CAPTCHA/session-validation gate. No bypass, anonymous token
reuse, or gated endpoint automation is implemented. A June notice does not establish December unpaid status.
Every card and coverage report explicitly says current taxes are unverified and links to the official tax search.
There are **zero verified-current-unpaid records**, not 56 verified distressed households.
Full current OC delinquency coverage requires a permitted current electronic roll/export or manual official-bill
verification, followed by recurring redemption/payment-plan reconciliation. A ready-to-send public-records request
is in `docs/oc-current-tax-records-request.txt`; the Agent has not sent it.

### Ranking and separation

Main-list priority: strongest official tax-default notice only (impending-power 50 or three-year 35),
notice evidence within 120 days +10, APN-matched recent Anaheim feed +15, differing county mailing
and situs ZIPs +10. Evidence older than 365 days is withheld. No dollar-amount/equity/assessed-value heuristic
is treated as motivation or probability of conversion. Code-only properties cannot enter this list.
`/?pilot=oc&research=1` retains the previous code research separately; CRM keys remain unchanged.
Tax notice owners remain explicitly dated assessees, not verified current title. Stale worked tax leads are labeled
as dropped snapshots; old worked code-only leads do not leak into the default distress list.

Run `python -m sfdeals.pilot.run orange_tax` for tax-only refresh. Existing `orange` runs case, tax and
parcel pulls independently and reports failures without replacing last-good output with partial results.
Install requirements first (`pip install -r requirements.txt`); PDF parsing reuses pinned PyMuPDF.
The supplied workflow template now installs these dependencies in collection jobs. If already installed, update
that installed copy too. The integration still cannot publish `.github/workflows` changes.

The remaining sections describe supporting parcel/code research and other counties, not complete distress coverage.


Open `/pilot/` (redirects to `/?pilot=oc`). The original homepage, markets, data and CRM keys are unchanged.
Pilot notes, buyers, follow-ups, inbox/webhook settings and backups use an `ocpilot_` browser-storage namespace.
They are browser-local, not a shared multi-user CRM. There is no authentication or paid service in this pilot.

## Scope and current coverage

Five separate county workspaces: Orange (06059), Los Angeles (06037), Riverside (06065),
San Bernardino (06071), San Diego (06073). The registry in `sfdeals/pilot/counties.json` is the source of truth.
This is **not complete coverage of every city, distress source or property**. Coverage screens explicitly
list disconnected sources and last successful retrievals. No sample/fake property records are shipped.

- **Orange:** OC Public Works LegalLotsAttributeOpenData public parcel attributes. APNs may repeat across legal lots;
  deduplicate within county, keep leading zeroes and preserve apartment numbers. No owner-name field; `Name` is
  a legal-lot label and is NEVER mapped to an owner. General-plan descriptions do not prove residential property use.
  The open-data portal lists no license and an older update date: review reuse/redistribution with the publisher,
  and do not treat a fresh download or service edit date as a fresh assessment roll.
  No confirmed-distress feed is connected yet. Tax-auction page retrieved during discovery described 2025 events;
  do not import it as current distress. Recorder default/sale/rescission indexing remains pending. Anaheim cases now have a separate
  `cases.json` enriched feed and `cases-coverage.json` health report. Its Received/Review statuses are complaints
  under review, not confirmed violations. `ownername` is now imported with the latest case date and an explicit
  case-reported-owner provenance warning; it is not independently verified current title. Blank, protected and
  redacted names stay blank. Conflicting owner names on the same latest date are not guessed.
  Parcel queries retrieve mailing address, situs, ZIP and assessed land/improvement/total values for case APNs.
  The official parcel-outline layer adds year built and positive bedroom counts where unique and published.
  Legal-lot duplicates with identical attributes collapse; conflicting attributes are rejected. Eight-digit APNs
  join exactly; shortened numeric IDs generate query candidates but attach only on an exact normalized situs
  match. Apartment/unit identifiers are preserved. No fabricated owner identities or guessed parcel joins.
  Assessed values are labeled as such, never used as market value or as a distress signal. Missing use/units remain
  unknown. Other city-level code feeds remain unaudited; county enforcement covers only unincorporated areas.
- **Los Angeles:** official public parcel cache, 1-4 units in building 1 with living space. Published use descriptions
  must also indicate residential use before a distress record receives a score. Additional buildings/property-use
  details require manual verification. LADBS open-case CSV covers **City of Los Angeles only**. Join exact
  normalized street AND ZIP only when unique among scanned parcels; never treat LADBS PIN as assessor AIN.
  Preserve unit identifiers, reject ambiguous matches and report unmatched counts. The dataset's open status is
  source-reported, not independent proof of a violation or seller motivation. Other cities, tax and recorder feeds
  are not connected.
- **Riverside:** existing county assessor parcel source and Treasurer tax-sale inventory, joined on `GEO_CD` to APN,
  NOT the collector's `PIN`. Explicit dwelling/condo classes only; HOMESITE lots are excluded. Missing/older-than-90-day
  `AS_OF_DATE` records are research-only. Redemption/sale status needs direct confirmation. Do not infer distress
  from assessed structure values, or claim they are market prices. City code and recorder feeds are pending.
- **San Bernardino:** verified county parcel geometry/APN layer only. Run metadata and count, not a wasteful bulk
  geometry download. No usable situs/owner fields in that layer, so publish no fabricated CRM records. County
  downloadable assessment-roll/characteristics files need a separate importer and layout/use validation. Owner
  information may be protected. Tax and code feeds are not connected.
- **San Diego:** reuses the repository's City-hosted SanGIS county parcel endpoint, but validates the schema each run.
  Single-family, duplex, 2-4-unit and condo use codes with living space. Does NOT inherit the old market's owner=APN,
  no-exemption=absentee, or old-deed=hot shortcuts. Current code, recorder and residential tax signals remain pending.

Official source links and limitations are also shipped in each county's coverage JSON. Source discovery date:
2026-12-02. No CAPTCHA bypass, private data, authenticated scraping, paid data subscriptions or site-block workarounds.
Stop and review a source if it changes its access terms or stops permitting automation. Public API capability is not
an unrestricted redistribution license.

## Collection and deployment

```
pip install -r requirements.txt
python -m sfdeals.pilot.run init
python -m sfdeals.pilot.run orange
# other keys: los_angeles, riverside, san_bernardino, san_diego
python -m pytest -q tests
node --test tests/pilot-ui.test.cjs
```

Install `docs/workflows/oc-pilot.yml` as `.github/workflows/oc-pilot.yml` to enable automation.
The publishing integration cannot write GitHub workflow files; this one-time installation is required.
Once installed, the separate `OC regional pilot` workflow runs per-county jobs in parallel on relevant pushes and daily at 13:25 UTC.
Before merge it also runs on `pilot/oc-regional` for validation. Its write job commits **only** `data/pilot/` to the
triggering branch. It does not alter other markets or deploy to Cloudflare. Standard Vercel Git integration serves
these static files. A PR is not production rollout; merge is required for the main site's `/pilot/` route.

Collectors use only Python's standard library plus existing utility/number parsing. No additional dependencies or
credentials are required. Sandbox egress cannot reach county servers, so live bulk runs must be verified in Actions
or another ordinary-network environment, not misrepresented by mocked tests.

Runtime checks validate mapped fields, source counts, server page limits, stable order, empty/repeated pages and
end-of-scan counts (not a transactionally frozen source snapshot). A shortened page is not end-of-data. If data changes mid-scan, fail rather than publish a partial
snapshot; rerun. If a source fails, preserve last-good county candidates with their ORIGINAL timestamps and publish
failed coverage. Successful empty snapshots clear prior candidates. Current-source reconciliation removes disappeared
signals; browser snapshots of worked records remain marked stale. Check Coverage before using any records.

Full source counts are **not** counts of distressed houses. Scans stream and deduplicate parcel IDs; at most 2,500
parcel records per county plus up to 2,500 independently refreshed Anaheim case groups are published, prioritizing uniquely matched, recent source-backed residential candidates.
Research-only parcels score zero. Anaheim research priority uses active-status code case +25, a case opened
within the last 365 days +10, two or more distinct active case numbers +10, and differing verified source mailing
and situs ZIPs +20. Mailing ZIP difference does not prove absentee ownership. Each component is shown on the
card; ranking is not a probability of distress or seller motivation. Case dates remain visible and old active
cases are not called recent. Highest priorities are published first, up to 2,500 groups.
The collector enriches all case groups before applying the cap, rather than just enriching the first sample.
It refreshes independently of the countywide parcel sample. If enrichment fails, retain the entire last-good
case output and expose the failure instead of publishing a partially enriched result. Standalone unscored
parcel samples remain in source order (shown in
address order), not a searchable countywide property database. Unmatched signals and ambiguous joins are reported.
Phone/email data is not scraped. No automatic buyer feed, market valuations or California contract forms are supplied.
Use local counsel for foreclosure/assignment requirements and verify outreach compliance.

## Before wider launch

- Validate each county's first live run, source timestamps and a sample of APN matches.
- Obtain/confirm reuse terms before externally redistributing source data, especially OC's unlicensed portal item.
- Add current Orange County code/tax/default lifecycle feeds before claiming actionable OC distress coverage.
- Audit city jurisdictions in all five counties, with one registry entry per validated feed.
- Implement San Bernardino's downloadable-roll importer using the published file layouts.
- If users need shared notes or private datasets, add authenticated shared storage as a separate approved change.
