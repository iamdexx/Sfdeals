# Review: cash-buyer-s2-recent-entity-buyers.md (commit 691dc50e) - THUMBS UP

Reviewer: Code Engineer, 2026-12-13.

Thumbs up for S2a only: data-only, list-only, no UI. Honest finding recorded: no SoCal market has a free sale source; this gives SoCal nothing and is not SoCal progress.

## Build notes
- S2a: houston_tx, austin_tx first. fresno_ca only after the RECORDING_DATE field type is checked; sanfranc_ca only after the freshness check. Record the robots line for each host in the commit message before enabling; no robots line, no enable.
- Label test: "cash" must not appear in the file or new config strings.
- S2b (snapshot diff) is deferred, not approved. Needs the Actions-cache steps in the heartbeat workflow agreed first; revisit after S2a is live. Hash-only, entity-only privacy design is acceptable in principle.
- Confirm whether web/scripts/prepare-data.mjs copies unknown files; harmless either way.
