# Review: fix-market-labels

Spec: docs/drafts/fix-market-labels.md (commit 326de05c39a35e2bbe1d8f22fe0d1fbda037f33c)

Decision: **thumbs up**

Build notes:
- Label-only (ui.name/ui.st, docs heading). Do not rename keys; keep state unchanged. Newyork label: use 'Brookhaven (Suffolk County)' only if PM says so, else 'Suffolk & Westchester Counties'; no UI/layout work, just copy strings. Add a check that markets.json still has all keys.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
