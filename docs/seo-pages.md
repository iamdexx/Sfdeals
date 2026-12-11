# Programmatic SEO pages (branch `feat/seo-pages`)

Code: `sfdeals/seo/`. Hooked into `python -m sfdeals.site <site-url>` through one call (`seo_build.build`) in `site.py`.
No new dependencies, no accounts, $0. Output stays in the gitignored `site/` folder.

## What it builds
| Section | Pages | Source |
|---|---|---|
| Seller hubs `/sell/<metro>/` (5) and `/sell/` index | 6 | `keyword_map.csv` + `local_content.HUB_INTRO` |
| Seller situation pages `/sell/<metro>/<situation>/` | 12 in phase 1 (Sales Engine copy, verbatim from `content/*.md`), 25 in phase 2 | `content/*.md`, `situations.py`, `local_content.py` |
| Situation guides `/situations/<situation>/` and index | 6 (phase 2) | `situations.py` |
| `/privacy/` placeholder (noindex), `/404.html` (noindex) | 2 | `build.py` |
| Investor `/metros/` index, 5 metro hubs, signal pages `/metros/<metro>/<signal>/` | 1 + 5 + up to 22 | `investor.py`, `investor_signals.py`, `investor_map.csv` |

`PUBLISH_PHASE` in `config.py` is 1 or 2 (set to 2 in the second commit: adds the other 13 situation pages and 6 guides; set it back to 1 to ship only the 12 reviewed situation pages + 5 hubs). Foreclosure pages and the Orange County hub are **not built**: `PUBLISH_FORECLOSURE_PAGES` is False and also needs `FORECLOSURE_REVIEWED_BY` set. Orange County does not appear anywhere.

## Config (one file: `sfdeals/seo/config.py`)
`BRAND`, `DOMAIN`, `CONTACT_EMAIL` are placeholders (`[BRAND]`, `[DOMAIN]`, `[CONTACT EMAIL]`). Set `DOMAIN` (e.g. `example.com`) and every canonical URL, sitemap entry, JSON-LD id and robots `Sitemap:` line switches to it; while it is a placeholder, canonicals use the deploy URL passed on the command line. Do not deploy publicly with the literal placeholders: `config.placeholders_left()` lists what is unset.
Also: `CONTENT_DATE` (lastmod for static copy), `SHOW_TRACE_CLAIMS` (default False: no "traces included" statement anywhere).

## Gates (a page that fails is skipped and reported; privacy failures abort the build)
* `gate.py`: 450+ words for seller pages, title ≤60, meta ≤155, banned phrases (`close in N days`, `same day`, `fair cash offer`, guarantees, "we buy houses"...), street-address regex, leftover placeholders, disclaimer present, cross-page 5-word-shingle similarity ≤0.40.
* `investor_gate.py`: 400+ words, 4+ FAQs, no competitor names, disclosure present, dollar amounts only inside the plan card, table cells ≥10, and **`privacy_guard`**, which raises on any address-shaped string, any forbidden JSON key (`addr`, `owner`, `mail*` ...) or any real lead address/owner string from `data/*/leads.json`.
* Signal pages with fewer than 10 properties are not built; fewer than 25 are built as `noindex`.

## Investor data and the privacy boundary
`aggregate.py` is the only code that reads lead files. It keeps counts by signal, ZIP, city and building size and drops every row under 10. Counts are from the capped published `leads.json`, so pages say "published list". If the pipeline later writes `data/<key>/agg.json`, it is preferred automatically.
Plan/pricing card: read from `billing/config.json` if present (absent on main until `feat/billing` merges, so no prices render). CTA label follows `legal_approved`.

## Forms and attribution
The seller form posts to `/api/inbound` with `market`, `src_metro`, `src_situation`, `src_path` and the existing `situation` text field; `inbound.js` stores the three `src_*` fields. `assets/first-touch.js` keeps the first UTM/landing path on investor pages.

## Open items before launch
* Counsel: licensing/disclosure footer (`[FILL: licensing and disclosure lines ...]` kept in the copy), `/privacy/` text, foreclosure pages.
* Three official links flagged for verification (HTML comments `OFFICIAL URL NEEDED`): Arizona landlord-tenant summary (Phoenix rental), Minnehaha probate page (Sioux Falls inherited), St. Louis County Revenue page (St. Louis taxes). One timing claim flagged `VERIFY` (Maricopa lien sale, Phoenix taxes).
* Set `BRAND`, `DOMAIN`, `CONTACT_EMAIL`.
* Deploy needs the `CLOUDFLARE_API_TOKEN` secret (the CI `site` job skips without it).

## Tests
`python -m pytest -q tests/test_seo_site.py` (24 tests): URL sets per phase, uniqueness, address regex, no lead addresses/owner names in output, JSON-LD, sitemap/robots/404, links, form fields, placeholder swap, investor suppression, plan card, trace-claim flag.

## Legacy address-bearing pages
The old template still renders per-signal pages (`/metros/<metro>/<signal>/`) for all ~50 metros. In the five SEO metros this build replaces 22 of them with aggregate-only pages and removes any remaining legacy page that shows a street address (sheriff, estate, trustee-sale). Legacy pages in the other ~45 metros are outside this branch and are not touched.
