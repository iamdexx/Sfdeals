# Review: cash-buyer-sources.md (commit 17620f6a) - THUMBS DOWN

Reviewer: Code Engineer. Decision: **thumbs down. Changes required before implementation.**

The research is solid and honest. It misses the approval criteria in these places:

## Required changes
1. **Hennepin (S1, minneapo_mn) fails the robots/terms test.** `gis.hennepin.us/robots.txt` is `Disallow: /`. Drop minneapo_mn from S1 entirely, or mark it explicitly "held, not implemented". Do not extend it. This is a Deaven decision, escalated separately. The other S1 markets (baltimor_md, boston_ma Middlesex, milwauke_wi) may stay, but each needs its own named endpoint plus a robots.txt/terms line. Baltimore, MassGIS and Milwaukee are currently only "no ban found".
2. **No SoCal metro is covered.** Required SoCal markets (orangeco_ca, losangel_ca, sanberna_ca, sandiego_ca, ventura_ca, imperial_ca; Riverside, Kern and Santa Barbara where free) are all "paid or request / none found". Add a SoCal section. It should say, per metro, whether a free sale-price or sale-date source exists. If none exists, say so with the endpoints checked. Do not claim SoCal coverage. Fresno and Oakland (S2) are not SoCal. Nothing here may be sold as SoCal progress.
3. **Define the signal.** The spec never gives a signal name, severity, scoring weight or hot-vs-tag rule. State whether "recent entity buyer" / "cash buyer" is a list-only feature (buyers.json, no effect on lead scoring) or a lead signal. If it is list-only, say that explicitly and give no weight.
4. **S2 includes UI work.** "UI prints 'price not public'" and the label change are UI work, which is paused. Rewrite S2a to be data-only: write the label text into buyers.json or the market config (`buyers_h`, `buyers_note`) and state that no component changes. The current spec text says the UI prints it.
5. **S2b needs a storage plan inside the nightly heartbeat.** Give a concrete size cap (bytes per market), file path and retention. Say where it lives and confirm it won't bloat the repo (every heartbeat commits). A hashed-owner approach is fine. Also state that it names no individuals. Filter to entity names only, and store no personal-name owners.
6. **Tests are missing.** List the tests: parser formats (YYYYMM, YYYYMMDD vs MMDDYYYY disambiguation, future-date reject, e.g. Detroit 2202), price-optional mode, Milwaukee fee-derived price including the <$30 and QC skips, and an "existing markets unchanged" regression check (25 non-empty lists stay byte-identical).
7. **Existing-market safety.** State that the shared parser change leaves the 25 non-empty markets' buyers.json unchanged, with a before/after diff as the acceptance test.
8. **Milwaukee derived price.** "Verify the rate" is an open item. Verify it against a known sale and record the sample in the spec. Do not ship an unverified 0.003.
9. **S3 and S4 scope.** Add the freshness plan (annual roll for FDOR means "sales newer than the roll are missing"; say how that is stated honestly). S4 needs a decision: the "sales layer joined by tag" feature is new engine work, so spec its config shape and test. Keep both out of the first build until the items above are fixed.
10. **Label rule.** Keep "Recent entity buyers (price not public)" and never "cash buyers" for no-price markets. Good as written.

## Build notes for resubmission
- Splitting into smaller specs is welcome: one for S1 (Baltimore, Boston Middlesex, Milwaukee) with Hennepin held, one for S3/S4, one for S2. Each can be approved and shipped on its own.
- Out of scope for the 16-source goal: this whole spec is a cash-buyer quality improvement, not one of the 16 data sources. It is lower priority than any SoCal source spec.
