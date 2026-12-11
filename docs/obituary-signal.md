# Recently deceased owner signal

When an owner dies, probate filings take months; obituaries post within days. This signal cross-references recent
obituaries against owner names on the full parcel roll so investors reach heirs 60 to 90 days before probate lists.

## Pipeline

1. **Nightly fetch** (`.github/workflows/obituaries.yml`, 09:41 UTC; or `python -m sfdeals.obits fetch [metro ...]`)
   reads public Echovita city listings for every city in `sfdeals/obits/config.json` and writes
   `data/<metro>/obituaries.json`: a rolling 90-day window (death date when listed, otherwise first-seen date),
   plus `floor_id` / `ignored_ids` so nightly runs only read new postings (about one page per city).
2. **Match** runs inside the heartbeat's score step (`sfdeals/metro/score.py: deceased_signals`) against the FULL
   parcel roll, not just listed leads, plus owners named on notices (OC tax-default notices). Results:
   - high confidence: signal `deceased` ("recently deceased owner", weight 35). It makes the lead hot and is kept
     past the 2,500 list cap.
   - medium confidence: tag `deceased_possible` ("possible deceased owner", weight 10), ranked but never hot.
   - every match with its evidence: `data/<metro>/obit_matches.json`.
3. **Lead card** (`index.html`) shows the chip, the obituary name, city, age, death date and a link to the obituary,
   with a "deceased owner" filter when a market has matches.

Heartbeat artifacts exclude `obituaries.json`, so a heartbeat never overwrites a fresher obituary file.

## Matching rules (`sfdeals/obits/match.py`, `names.py`)

- Owner strings are parsed in every plausible order: `LAST FIRST MI`, `LAST, FIRST`, `FIRST MIDDLE LAST` (trust names),
  joint owners (`CARTER ARTTICE & MILDRED`), trusts (`SMITH FAMILY TRUST` gives surname SMITH), compound Hispanic
  surnames. Business entities (LLC, INC, ASSN...) are skipped.
- Required: the same surname and the same place. The obituary city must equal the owner's mailing or property city,
  or one of that city's ZIPs must equal the owner's mailing or property ZIP. City-to-ZIP pairs come from the county's
  own roll (mailing city/ZIP, situs city/ZIP), so no outside ZIP database is needed.
- Score: surname 40, place 20 to 25, exact first name (nicknames folded) 30, initial only 10, middle initial
  +10 (or -15 if it differs), rare surname (3 or fewer owners in the roll) +10, common surname (30 or more) -25.
  A first name that conflicts rejects the pair. High is 85 or more and medium is 70 to 84. Below 70 is dropped.
  So a common surname never reaches high, and a surname plus a place with no first name only counts when the surname
  is rare, and then only as medium.

## Sources

| Source | Status | Why |
|---|---|---|
| echovita.com city listings | **used** | robots.txt allows listing pages. Terms forbid copying their content, so we keep facts only (name, city, death date, age) and link back. No text or photos. 1 req/s, identifying User-Agent. A 403, 429 or challenge stops the source for the night. |
| legacy.com (and the OC Register, LA Times, Daily Pilot, VC Star, IV Press, Daily Breeze and Pasadena Star-News obituary sections it hosts) | rejected | robots.txt: `User-agent: * Disallow: /` |
| OC Register, Daily Breeze, Pasadena Star-News (MediaNews) | rejected | robots.txt and terms prohibit commercial use and data mining. Their obituaries are hosted on legacy.com anyway. |
| Ventura County Star (Gannett) | rejected | Obituaries are hosted on legacy.com. |
| Imperial Valley Press | rejected | Obituaries are hosted on legacy.com. The site RSS search returned HTTP 429. |
| Tribute Archive (funeral-home aggregator) | rejected | Cloudflare challenge on every page |
| Dignity Memorial (SCI funeral homes) | rejected | Cloudflare challenge on the obituary sitemaps |
| newspapers.com | rejected | paid |
| County death records | none | California death records aren't published as a public feed. |

## Data reality (first run, 2026-12-11, 90-day window from 2026-09-12)

| Metro | Parcels in the pull | Owners we can match (person names) | Obituaries in the window | High | Medium |
|---|---|---|---|---|---|
| Orange County | 74,038 | 82 (named on tax-default notices; the parcel layer has no owner names) | 864 | 0 | 0 |
| Los Angeles | 54,033 | 0 (no owner names published anywhere we pull) | 2,609 | 0 | 0 |
| Ventura | 138,767 | 133,187 | 429 | 44 | 37 |
| Imperial | 49,757 | 42,345 | 38 | 2 | 14 |

Orange County and Los Angeles obituaries are collected and ready, so a free source of owner names would light them
up with no other changes. Also, the OC pull keeps only owners who mail from outside Orange County, while local
obituaries mostly cover local residents. Echovita's Imperial coverage is thin.

## Run locally

    python -m sfdeals.obits fetch imperial_ca        # writes data/imperial_ca/obituaries.json
    python -m sfdeals.run imperial_ca score          # needs data/imperial_ca/parcels.json.gz from a parcels pull
    python -m pytest -q tests/test_obits.py

Add a metro: add its key and city list to `sfdeals/obits/config.json`.
