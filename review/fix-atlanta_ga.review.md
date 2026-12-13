# Review: fix-atlanta_ga

Spec: docs/drafts/fix-atlanta_ga.md (commit de3a1be355adaa0592de7c8462ff27d3d8042790, revised)

Decision: **thumbs up**

Build notes:
- Config-only: alpharetta_code_case signal, addr_field "Address" on the Fulton spec, label text and ui.name/ui.sources/ui.prefc config strings saying Alpharetta. Set `tag_only: true` (not hot) until the Data Analyst sets weights.
- No edits to front-end files (metro-template.js, web/lib/labels.ts): UI is paused. Rely on humanize output.
- In-rem list stays rejected. robots.txt 404 and no terms found: unclear, not banned; note it in sources doc.
- Add a test for the config and the address-only match.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
