# Review: docs/drafts/permits-la-county.md

Reviewer: Code Engineer · 2026-12-11

Thumbs up for the EPIC-LA (unincorporated LA County) expired-permit layer only. LADBS permit_expired is already live on main, so do not duplicate it.
Build notes:
1. Reuse signal name permit_expired for EPIC-LA via a second entry; MAIN_AIN joins directly to AIN. tag_only true, optional true on the new entry until the hit count is eyeballed; weight 20 per spec if the hit count looks sane.
2. EPIC-LA terms reserve the right to restrict access: keep it optional so a failure never breaks the run, pace requests, no key.
3. Attribution: add it as a text string in the existing sources constant only; no layout or UI work (paused).
4. Tests: signals.row on the sample, AIN length check, no change in existing LA hot counts.
