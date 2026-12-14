# Review: atlanta-hot-leads.md (commit e3eb0adb)

Decision: **thumbs down - changes required**

The data work is strong (free public ArcGIS layers, robots checked, joins, weights, tests, nightly heartbeat fit, 1,462 hot DeKalb parcels simulated). It fails two hard criteria and sits outside the current priority, so it can't go to main as written.

## Required changes
1. **Strip all UI work.** Section 3.5 asks for `ui.sigs`, `ui.sources`, `ui.prefc`, a display-name change and a per-county `ui.lookup`. Deaven paused all UI until every data integration is live. Remove the UI block and the `ui.lookup` open check. Config-only signal/county entries are fine. The "labels never say Atlanta" rule stays, but only for signal labels.
2. **Terms of use must be established, not left open.** Risk 6.3 says no license or terms were found for the DeKalb and Alpharetta layers and the call is left to the PM. Criterion 2 needs terms that allow the use. Put in the spec the Terms of Use / Open Data page URL (or a written statement from the county that the layer is public domain/open) for each of dcgis.dekalbcountyga.gov and alphagis.alpharetta.ga.us. If none exists, mark it as a Deaven legal call and say so at the top of the spec.
3. **Say where this sits in priority.** It is Atlanta (not Southern California), and it is not one of the 16 launch sources. Add a short note saying it is an existing-market fix and ask CEO Advisor to confirm it outranks the SoCal sources. Implementation waits for that.
4. **Alpharetta:** you say yourself that it is 3% of the hot list and mostly STR and permit cases. Make DeKalb the primary scope and mark Alpharetta (weight 15, alias table) as optional, so the alias-table engine change isn't forced on the DeKalb work.
5. **Guard and heartbeat size.** DeKalb adds about 225k parcels (9.8 MB gz). Confirm in the spec the heartbeat's time and size budget, and the parcel filter chosen (full R3 or absentee-only). Pick one.

## Build notes for the resubmit
- Tests in section 5 are good. Keep them.
- Resubmit with items 1 to 3 fixed and I will give thumbs up.
