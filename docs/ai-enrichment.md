# AI enrichment layer (branch feat/ai-enrichment)

Back-end and data only. No UI changes are in this branch (Deaven: no UI work until data integrations are done).
Nothing here calls a paid API, opens an account, or adds any login, token or gate.

## 1. Dossiers: `sfdeals/enrich/dossier.py`
- Pipeline step `dossiers` runs after `score` for every market (`sfdeals/markets.py`). It is listed as optional, so a
  failure warns in the heartbeat summary but never fails the run or touches leads.json.
- Input: only `data/<market>/leads.json` (plus metro config weights for tag-only signals). No new fetches.
- Output: `data/<market>/dossiers/index.json` and 16 shard files `00.json`..`0f.json` (`{tag: dossier}`).
  Shard = sum of the tag's character codes mod 16, two hex digits (JS: `[...tag].reduce((a,c)=>a+c.charCodeAt(0),0)%16`).
  A phone opening one lead fetches one shard (about 6 to 26 KB gzipped), never the whole market.
- Schema: `sfdeals/enrich/dossier.schema.json`, version `1.0` (`SCHEMA_VERSION`, also in index.json). Bump on breaking changes.
  Fields: parcel (APN, situs, ZIP, county, city, units, sqft, year built, land use), owner (name or null where the county
  withholds names, entity flag, mailing, absentee, out of state), signals (every distress record normalised to
  category / label / points / dates / amounts / ids / detail / source_url), first and latest signal dates, hold length
  (last recorded sale, or the long-held tag), equity proxy (assessed value, last sale price, largest public claim,
  claims-to-value; assessed, not market), score breakdown (parts always sum to the published score; anything the
  scorer added that we cannot attribute is shown as `unattributed`, never invented), `possible_deceased_owner`, narrative.
- `possible_deceased_owner`: optional slot filled from `data/<market>/obit_matches.json`, the canonical file written by the
  obituary signal's score step (`sfdeals.metro.score.deceased_signals`, see `docs/obituary-signal.md`). That file is
  `{updated, obits_updated, stats, matches: [{tag, addr, confidence, score, owner, obit_name, died, seen, age, obit_city, url,
  source, evidence: [..]}]}`. `dossier.deceased_slots()` maps each high or medium match to
  `{obit_name, obit_city, died, seen, age, source, source_url, match_basis (the evidence joined with "; "), confidence, score}`
  and the dossier for that lead gets it (all other leads: `null`). A missing file means no slot. The narrative calls it an
  unconfirmed possible estate (with the obituary name, city and death date), and the opener switches to a letter-only,
  mail-first text with no call. Fixture: `tests/fixtures/obit_matches_ventura_sample.json` (real records).
  The old name `obituary_matches.json` was never written by anything and is not read.

## 2. Narratives: `sfdeals/enrich/narrative.py` + `guard.py`
- Three fields per lead: `why_this_lead`, `why_now`, `opener`. Default provider is a deterministic template (free, CI-safe).
- LLM provider is pluggable and OFF. It turns on only if the environment has all of `SFD_NARRATIVE_PROVIDER=llm`,
  `SFD_LLM_API_KEY` and `SFD_LLM_ENDPOINT` (OpenAI-compatible chat completions; optional `SFD_LLM_MODEL`). No key is
  committed and the heartbeat sets none. Any LLM error or guard failure falls back to the template.
- Guard (every narrative): rejects outreach promises (same-day callbacks, closing timelines, "two weeks",
  guarantees, "cash in", "fair offer", "any condition", "no fees", grief phrasing) and any number, date, case id or
  all-caps name that is not in the dossier. A template that fails the guard raises, and the tests run it on real data.

## 3. Credits: `lib/credits.js`
- Client-side meter for `view_dossier` and `generate_narrative`, with localStorage or in-memory backends (pluggable).
- `allow()` is always true: credits never lock data (zero-auth rule). `bannerState()` and `planState()` return plain
  data for the existing `#sfd-paywall-banner` and `#sfd-plan-screen` slots. Wiring them into index.html is UI work and is deferred.
- feat/billing plugs in a `BillingAdapter` `{getPlan() -> {id, name, monthly: {action: limit}}}`. Payment stays there.
- Not loaded by index.html yet.

## Tests
`python -m pytest -q tests` (tests/test_enrich.py, including real OC, LA, Ventura and Sioux Falls data) and
`node --test tests/credits.test.cjs`.
