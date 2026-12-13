# Review: fix-atlanta_ga

Spec: docs/drafts/fix-atlanta_ga.md (commit 2232b3794f6fb5a1680b9cb21eee6e8750d9aab3)

Decision: **thumbs up**

Build notes:
- Implement layer 1 (Alpharetta open code-enforcement, config-only) and the norm_addr rule with a unit test. EXCLUDE layer 2 (in-rem list on personal account pthomas7285, unlicensed, SITE_NOT_INITIALIZED): needs a Deaven terms decision, not built. Weights are placeholders: tag-only, not hot, until Data Analyst sets weights.

All builds: no auth added, no UI work, existing markets must not regress; one commit per fix; verify on the next nightly heartbeat and the live site.
