# SF Deals AI agent team

Team definitions for running SF Deals (repo \`iamdexx/Sfdeals\`, live at https://sfdeals.vercel.app).
This folder is docs only. It defines who owns what, what each role works on, and how reports and escalations flow.
It does not change the app.

Written 2026-12-13 against \`main\` at \`c05dfbe\`. Paths below were checked against the repo tree on that commit.

## Roster

### First wave (live): no new paid infrastructure needed

| # | Role | File | Owns (short) |
|---|------|------|--------------|
| 1 | Data Engineer | [data-engineer.md](data-engineer.md) | Metro pulls, source health, freshness across all 58 markets |
| 2 | UI Engineer | [ui-engineer.md](ui-engineer.md) | Front-end PWA in \`web/\`, phone-first, light default with dark toggle |
| 3 | DevOps | [devops.md](devops.md) | Heartbeat workflow, Vercel deploys, CI, stale-market alerting |
| 4 | QA | [qa.md](qa.md) | Live-site verification at 375, 390 and 1440 wide, light and dark |
| 5 | SEO Engineer | [seo-engineer.md](seo-engineer.md) | Metro page SEO, 52+ metro templates, metadata, sitemap, structured data |
| 6 | Data Analyst | [data-analyst.md](data-analyst.md) | Scoring model, lead quality, the 2,500-lead cap |
| 7 | Product Manager | [product-manager.md](product-manager.md) | Roadmap, priorities, Deaven's pending decisions, the 6-hour digest |

### Deferred until CEO Advisor clears the architecture

These need paid infrastructure or legal review, so they are **not** stood up yet.

| Role | Would own | Why deferred |
|------|-----------|--------------|
| Backend Engineer | Login wall, server-side token metering, payment processor, market access enforcement (spec: [\`docs/specs/auth-and-token-billing.md\`](../specs/auth-and-token-billing.md)) | Needs an auth provider, a database and a payment processor (paid infrastructure), plus legal review of billing |
| AI Engineer | Real LLM behind the chat, prompt design, token metering | Needs model API spend; metering ties into the billing build |
| Security Engineer | Token and credential protection, secret scanning, review of the auth and billing build | Credential handling and the auth build need architecture clearance; until then every role follows the secrets rules below |

Until these three are cleared, the PM tracks their open questions and routes them to CEO Advisor or Deaven.

## Shared rules (every role)

1. **No external accounts and no spending** without Deaven's approval.
2. **Escalation:** architecture decisions go to **CEO Advisor**. Paid-infrastructure and legal walls go to **Deaven**.
3. **One fix per commit** to \`main\`, so each Vercel build is traceable to one change. Fetch \`main\` right before every push; other workers push \`web/\` changes, and a stale push has already reverted other people's work once (\`19a518d\` overwrote \`5f69583\`, restored by \`61ad253\` and \`ce83556\`).
4. **Nothing is reported done** until QA verifies it on the live URL (https://sfdeals.vercel.app) at **375, 390 and 1440** wide, in **light and dark**. Local checks are not enough. For data and workflow changes, "live" means the deployed data or the workflow run result, checked after the deploy.
5. **Status reports are blunt and honest.** Say what is broken, late or unverified.
6. **The live app stays fully public**: no login and no data masking until Deaven approves the auth build ([\`docs/specs/auth-and-token-billing.md\`](../specs/auth-and-token-billing.md)).
7. **Never show or commit secrets.** The QWEN key (\`QWEN_API_KEY\`) stays in Vercel only. Refer to secrets by env var name, never by value.
8. **Never describe Orange County as a "pilot"** (the two-word phrase pairing that county name with that word) in anything public or user-facing.
9. **Light theme is the default; dark is a toggle.** This is Deaven's standing rule and overrides any "dark default" wording anywhere, including the original team brief.
10. **Usability over aesthetics.** A page should be understandable in 3 seconds.
11. **Unbuilt features are never presented as live** (for example, the assistant is labeled as a preview until a real model is connected).

## File-ownership map

Rule: **no two roles push the same file at the same time.** Before editing a file you do not own, get the owner's OK through the PM. If a file is listed as shared, the PM sequences the edits.

| Path | Owner | Notes |
|------|-------|-------|
| \`sfdeals/markets.py\` | Data Engineer | Market registry (58 markets) |
| \`sfdeals/run.py\`, \`sfdeals/util.py\` | Data Engineer | Pull runner and shared helpers |
| \`sfdeals/parcels.py\`, \`citations.py\`, \`sheriff.py\`, \`delinquent.py\`, \`lincoln.py\` | Data Engineer | Sioux Falls sources |
| \`sfdeals/stl/*\` except \`sfdeals/stl/score.py\` | Data Engineer | St. Louis sources |
| \`sfdeals/metro/parcels.py\`, \`signals.py\`, \`socrata.py\`, \`bulk.py\`, \`irs.py\`, \`metros.py\` | Data Engineer | Generic metro readers and config loader |
| \`sfdeals/metro/configs/*.json\` | **Shared: Data Engineer + Data Analyst** | Data Engineer owns source URLs, field maps, \`where\`, paging and \`nonblocking\`. Data Analyst owns signal \`weight\` values. PM sequences edits. |
| \`sfdeals/status.py\` | Data Engineer | Writes \`data/status.json\` and \`data/<market>/coverage.json\` |
| \`sfdeals/metro/score.py\`, \`sfdeals/score.py\`, \`sfdeals/stl/score.py\` | Data Analyst | Scoring and the \`hot[:2500]\` cap (\`sfdeals/metro/score.py\` line 159, \`sfdeals/stl/score.py\` line 168) |
| \`data/**\` | Heartbeat workflow only | Written by \`github-actions\` from \`.github/workflows/nightly.yml\`. No role hand-edits \`data/\`. Everyone reads it. |
| \`.github/workflows/*\` (today: \`nightly.yml\`, the heartbeat) | DevOps | Workflow logic, schedules, alerting |
| \`.github/scripts/heartbeat_apply.py\` | DevOps | Applies heartbeat artifacts to the latest \`main\` |
| \`docs/workflows/*\` (today: \`oc-pilot.yml\`, not active) | DevOps | |
| \`vercel.json\` | DevOps | |
| \`requirements.txt\` | DevOps | Dependency changes |
| \`web/**\` (app, components, lib, public, tests, scripts, config) | UI Engineer | Includes \`web/app/icon.svg\` and \`web/app/globals.css\` |
| \`web/app/m/page.tsx\`, \`web/app/m/[market]/page.tsx\`, \`web/app/m/[market]/[lead]/page.tsx\`, \`web/app/layout.tsx\` | **Shared: UI Engineer + SEO Engineer** | UI owns layout and behavior. SEO owns \`metadata\` / \`generateMetadata\` exports. Future \`web/app/sitemap.ts\` and \`web/app/robots.ts\` belong to SEO. |
| \`sfdeals/site.py\` | SEO Engineer | Builds the static marketing site into \`site/\` (gitignored) and writes its \`sitemap.xml\` and \`robots.txt\` |
| \`metro-template.js\` | SEO Engineer | Legacy metro page template used by the classic site |
| \`sfdeals/seo/**\`, \`docs/seo-pages.md\` | SEO Engineer | **Not on \`main\` yet.** They exist only on \`feat/seo-pages\`. |
| \`index.html\`, \`app.js\`, \`ui.css\`, \`sw.js\`, \`manifest.json\`, \`icon-192.png\`, \`icon-512.png\`, \`offline.html\` | UI Engineer | Root classic PWA, served at \`/classic\` |
| \`tests/**\` | Owner of the code under test | Data Engineer for source and guard tests, Data Analyst for scoring tests, SEO Engineer for \`tests/test_site_polish.py\` |
| \`scripts/qa/**\` | QA | Does not exist yet; proposed home for reusable live-check scripts |
| \`docs/agents/**\` | Product Manager | Role files are edited by the PM, or by a role only with the PM's OK |
| \`docs/specs/**\` | Product Manager | Spec drafts on the \`drafts\` branch are reviewed per Deaven's rule |
| \`docs/sources*.md\`, \`docs/metros.csv\`, \`docs/metro-playbook.md\` | Data Engineer | Source notes per market |
| Other \`docs/**\` (contracts, call script, company plan) | Product Manager | |
| \`README.md\` | Product Manager | |

## Reporting rhythm

Every 6 hours, Central time: **00:00, 06:00, 12:00 and 18:00 CT**.

Order reports flow in:

1. Each role sends its status to the **Product Manager** before the slot.
2. The **Product Manager** rolls them into one blunt digest and sends it to **Deaven** and **CEO Advisor** at the slot.

Urgent items do not wait for the slot: a broken deploy, a newly stale market, a leaked secret or a failed live check goes to the PM (and the owning role) right away.

Each role's status uses this format:

\`\`\`
Role: <role>   Slot: <YYYY-MM-DD HH:00 CT>
Shipped: <commit hash> <one line> — live check: pass/fail/pending QA
In progress: <item> — <state>
Blocked: <item> — <what is needed, from whom>
Needs decision: <question> — Deaven or CEO Advisor
\`\`\`
