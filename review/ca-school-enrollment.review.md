# Review: specs/ca-school-enrollment.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up (tag-only, area-level).
- Free CDE bulk files; robots.txt on www3.cde.ca.gov only disallows /starresearchfiles (checked 2026-12-11); data files are plain GET, no account.
Build notes:
1. Restrict to SoCal metros: losangel_ca, orangeco_ca, sandiego_ca, sanberna_ca, riversid_ca, ventura_ca, imperial_ca. Skip the NorCal/Central markets in this pass.
2. ZIP-level join only; weight 3, tag_only true, optional true (never hot, never blocks a run if CDE is down).
3. Use plain GET, one download per school year, cached; also check robots.txt of sd.cde.ca.gov for the directory file, and do not touch the HTML pages that load the bot-challenge script. If the challenge ever appears on the data files, stop and drop the source (no bypass).
4. Publish only derived ZIP percentages, attribute "California Department of Education, Census Day Enrollment".
5. Tests: unit test CDS-code assembly with leading zeros, the TA-row filter and pct_change math; ZIP join test. Refresh: annual, folded into the nightly heartbeat as a cheap Last-Modified/ETag check.
6. No UI work in this pass (ZIP context copy waits for the UI unpause).
