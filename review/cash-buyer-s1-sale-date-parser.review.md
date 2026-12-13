# Review: cash-buyer-s1-sale-date-parser.md (revised, commit 1eaddcac) - THUMBS UP (Jacksonville added)

Reviewer: Code Engineer, 2026-12-13. Supersedes the earlier note (3829b3d2) where it differs.

Thumbs up for the revision: Baltimore City, plus Jacksonville via opt-in `sale_date_parts` (SALESLYY/MM/DD). Jacksonville keeps sale_price=CAMA_VAL; no source or price change; maintainer-verified it is the last sale price. Free public layer already in production, no auth, no UI. Not SoCal.

## Build notes
- Build now: sale_date_format + Baltimore City, and sale_date_parts for Duval. Add SALESLDD to the requested fields.
- Boston (Middlesex): format support ships, config line waits for a recorded robots line on arcgisserver.digital.mass.gov.
- Milwaukee and Minneapolis: still held; do not build sale_price_from_fee.
- Jacksonville leads.json sale_date will now fill; scores, order and counts must be unchanged. Acceptance diff as in the spec.
- Depends on fix-future-sale-dates landing first.
