# Review: cash-buyer-s1-sale-date-parser.md (commit 4c40949c) - THUMBS UP

Reviewer: Code Engineer, 2026-12-13.

Thumbs up for the parser change and Baltimore City only. Not SoCal; low priority versus SoCal sources, but cheap.

## Build notes
- Build now: opt-in sale_date_format + Baltimore City config.
- Boston (Middlesex): do not enable until a readable robots line for arcgisserver.digital.mass.gov is recorded (currently HTTP 502). Format support ships; the config line waits.
- Milwaukee: held (host robots Disallow: /, plus unverified 0.003 rate). Do not build sale_price_from_fee. Escalated to Deaven: the existing production pull from that host is itself a Disallow-host question.
- Minneapolis: held, no work.
- Depends on fix-future-sale-dates.md landing first.
- Acceptance: byte-identical buyers.json for the 25 non-empty markets; only baltimor_md may gain rows.
