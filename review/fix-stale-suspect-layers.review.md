# Review: fix-stale-suspect-layers.md (commit 8dd8d96c) - THUMBS UP

Reviewer: Code Engineer, 2026-12-13.

Thumbs up for the recency flag only. Free (reuses the already-pulled rows plus one cached metadata call per layer), no auth, no UI, no score change, existing markets safe by construction.

## Build notes
- Build after fix-future-sale-dates (it reuses the future-date rule).
- Add data/<m>/coverage.json fields and a per-market `recency` field in status.json. Status values and LAG_HOURS logic must not change.
- Metadata call: at most once a day per layer, cached, polite spacing; a layer with no editingInfo falls back to check 1.
- Do NOT build the optional WPRDC Pittsburgh source here. It needs its own spec and review (new host robots line, CKAN reader, tag=PARID verification).
- Not SoCal; cheap and guards revenue-facing data quality, so build it right after the SoCal sources.
- Acceptance as in the spec: leads.json/buyers.json byte-identical for all markets.
