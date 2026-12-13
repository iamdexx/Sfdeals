# SF Deals AI agent team

Team definitions for running SF Deals (repo `iamdexx/Sfdeals`, live at https://sfdeals.vercel.app).
This folder is docs only. It defines who owns what, what each role works on, and how reports and escalations flow.
It does not change the app.

Written 2026-12-13 against `main` at `c05dfbe`. Paths below were checked against the repo tree on that commit.
Updated the same day: Deaven decided **not to create new bots**. The seven first-wave roles map onto existing agents, and each agent keeps its current identity and access.

## Roster

### First wave: existing agents, remapped

| # | Role | Existing agent (id) | Access for this role | File |
|---|------|---------------------|----------------------|------|
| 1 | Data Engineer | **Product Scout** (`a096fa48`) | Writes specs only. **Never pushes to `main`.** Fixes go to Code Engineer. | [data-engineer.md](data-engineer.md) |
| 2 | UI Engineer | **App Ops** (`17ed078b`) | Pushes in `web/`. | [ui-engineer.md](ui-engineer.md) |
| 3 | DevOps | **Code Engineer** (`22692070`) | Keeps all code work; pushes pipeline, workflow and other code fixes, including those specced by Product Scout, Sales Engine and Competitive Intelligence. | [devops.md](devops.md) |
| 4 | QA | **QA** (`3f2a49ce`, formerly "New Bot") | Read-only on the repo except `scripts/qa/`. | [qa.md](qa.md) |
| 5 | SEO Engineer | **Sales Engine** (`70449eb4`) | Keeps its free-channel demand work. Template code changes go to App Ops or Code Engineer as specs. | [seo-engineer.md](seo-engineer.md) |
| 6 | Data Analyst | **Competitive Intelligence** (`f766619f`) | Keeps the competitor matrix as a benchmark. Writes specs only. | [data-analyst.md](data-analyst.md) |
| 7 | Product Manager | **CEO Advisor** (`18472e31`) | Also the architecture reviewer; holds the deferred Backend and AI roles. | [product-manager.md](product-manager.md) |

### Deferred until CEO Advisor clears the architecture

These need paid infrastructure or legal review, so they are **not** stood up yet. Per CEO Advisor's review, **CEO Advisor** holds Backend and AI, and **DevOps / Code Engineer** holds Security.

| Role | File | Would own | Why deferred |
|------|------|-----------|--------------|
| Backend Engineer | [backend-engineer.md](backend-engineer.md) | Login wall, server-side token metering, payment processor, market access enforcement (spec: [`docs/specs/auth-and-token-billing.md`](../specs/auth-and-token-billing.md)) | Needs an auth provider, a database and a payment processor (paid infrastructure), plus legal review of billing |
| AI Engineer | [ai-engineer.md](ai-engineer.md) | Real LLM behind the chat, prompt design, token metering | Needs model API spend; metering ties into the billing build |
| Security Engineer | [security-engineer.md](security-engineer.md) | Token and credential protection, secret scanning, review of the auth and billing build | Credential handling and the auth build need architecture clearance; until then every role follows the secrets rules below |

**North star (every role, active and deferred):** the overriding business goal is reaching **$10,000 MRR**. Every decision, suggestion and prioritization is judged by whether it moves toward that number. Building the product correctly is the first step, but revenue impact is the lens. The Product Manager tracks progress toward it in every 6-hour digest; until billing exists, current MRR is $0.

## Shared rules (every role)

1. **No external accounts and no spending** without Deaven's approval. No new bots.
2. **Escalation:** architecture decisions go to **CEO Advisor**. Paid-infrastructure and legal walls go to **Deaven**.
3. **One fix per commit** to `main`, so each Vercel build is traceable to one change. Fetch `main` right before every push; other workers push `web/` changes, and a stale push has already reverted other people's work once (`19a518d` overwrote `5f69583`, restored by `61ad253` and `ce83556`). Only agents whose access allows it push (see the roster).
4. **Nothing is reported done** until QA verifies it on the live URL (https://sfdeals.vercel.app) at **375, 390 and 1440** wide, in **light and dark**. Local checks are not enough. For data and workflow changes, "live" means the deployed data or the workflow run result, checked after the deploy.
5. **Status reports are blunt and honest.** Say what is broken, late or unverified.
6. **The live app stays fully public**: no login and no data masking until Deaven approves the auth build ([`docs/specs/auth-and-token-billing.md`](../specs/auth-and-token-billing.md)).
7. **Never show or commit secrets.** The QWEN key (`QWEN_API_KEY`) stays in Vercel only. Refer to secrets by env var name, never by value.
8. **Never describe Orange County as a "pilot"** (the two-word phrase pairing that county name with that word) in anything public or user-facing.
9. **Light theme is the default; dark is a toggle.** This is Deaven's standing rule and overrides any "dark default" wording anywhere, including the original team brief.
10. **Usability over aesthetics.** A page should be understandable in 3 seconds.
11. **Unbuilt features are never presented as live** (for example, the assistant is labeled as a preview until a real model is connected).

## File-ownership map

Two kinds of ownership:
- **Responsible role**: the agent that watches the area, finds problems and writes the fix spec.
- **Pushes**: the agent allowed to commit that path to `main`.

Rule: **no two agents push the same file at the same time.** Before pushing a file outside your push rights, hand the change to the agent that pushes it. The PM (CEO Advisor) sequences shared files.

| Path | Responsible role (agent) | Pushes to `main` | Notes |
|------|--------------------------|-------------------|-------|
| `sfdeals/markets.py` | Data Engineer (Product Scout) | Code Engineer | Market registry (58 markets) |
| `sfdeals/run.py`, `sfdeals/util.py` | Data Engineer (Product Scout) | Code Engineer | Pull runner and shared helpers |
| `sfdeals/parcels.py`, `citations.py`, `sheriff.py`, `delinquent.py`, `lincoln.py` | Data Engineer (Product Scout) | Code Engineer | Sioux Falls sources |
| `sfdeals/stl/*` except `sfdeals/stl/score.py` | Data Engineer (Product Scout) | Code Engineer | St. Louis sources |
| `sfdeals/metro/parcels.py`, `signals.py`, `socrata.py`, `bulk.py`, `irs.py`, `metros.py` | Data Engineer (Product Scout) | Code Engineer | Generic metro readers and config loader |
| `sfdeals/metro/configs/*.json` | **Shared:** Data Engineer (Product Scout) for source URLs, field maps, `where`, paging, `nonblocking`; Data Analyst (Competitive Intelligence) for signal `weight` values | Code Engineer | Both write specs; PM sequences |
| `sfdeals/status.py` | Data Engineer (Product Scout) | Code Engineer | Writes `data/status.json` and `data/<market>/coverage.json` |
| `sfdeals/metro/score.py`, `sfdeals/score.py`, `sfdeals/stl/score.py` | Data Analyst (Competitive Intelligence) | Code Engineer | Scoring and the `hot[:2500]` cap (`sfdeals/metro/score.py` line 159, `sfdeals/stl/score.py` line 168). Changes need CEO Advisor review. |
| `data/**` | Heartbeat workflow only | `github-actions` | No agent hand-edits `data/`. Everyone reads it. |
| `.github/workflows/*` (today: `nightly.yml`, the heartbeat) | DevOps (Code Engineer) | Code Engineer | Workflow logic, schedules, alerting |
| `.github/scripts/heartbeat_apply.py` | DevOps (Code Engineer) | Code Engineer | Applies heartbeat artifacts to the latest `main` |
| `docs/workflows/*` (today: `oc-pilot.yml`, not active) | DevOps (Code Engineer) | Code Engineer | |
| `vercel.json`, `requirements.txt` | DevOps (Code Engineer) | Code Engineer | |
| `web/**` (app, components, lib, public, tests, scripts, config) | UI Engineer (App Ops) | App Ops | Includes `web/app/icon.svg` and `web/app/globals.css`. Code Engineer also works in `web/`; App Ops and Code Engineer coordinate through the PM so they never push the same `web/` file at once. |
| `web/app/m/page.tsx`, `web/app/m/[market]/page.tsx`, `web/app/m/[market]/[lead]/page.tsx`, `web/app/layout.tsx` | UI Engineer (App Ops) for layout and behavior; SEO Engineer (Sales Engine) for `metadata` / `generateMetadata` (as specs) | App Ops | Future `web/app/sitemap.ts` and `web/app/robots.ts`: SEO spec, App Ops pushes |
| `index.html`, `app.js`, `ui.css`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `offline.html` | UI Engineer (App Ops) | App Ops, or Code Engineer if App Ops does not push root files | Root classic PWA, served at `/classic` |
| `sfdeals/site.py` | SEO Engineer (Sales Engine), as specs | Code Engineer | Builds the static marketing site into `site/` (gitignored) and writes its `sitemap.xml` and `robots.txt` |
| `metro-template.js` | SEO Engineer (Sales Engine), as specs | Code Engineer | Legacy metro page template used by the classic site |
| `sfdeals/seo/**`, `docs/seo-pages.md` | SEO Engineer (Sales Engine) | Code Engineer | **Not on `main` yet.** They exist only on `feat/seo-pages`. |
| `tests/**` | Role responsible for the code under test | The agent that pushes that code | |
| `scripts/qa/**` | QA | QA | Does not exist yet; proposed home for reusable live-check scripts. QA is read-only everywhere else. |
| `docs/agents/**` | Product Manager (CEO Advisor) | CEO Advisor, or Code Engineer on its behalf | |
| `docs/specs/**` | Product Manager (CEO Advisor) | Spec authors write on the `drafts` branch; merges to `main` follow Deaven's review rule | |
| `docs/sources*.md`, `docs/metros.csv`, `docs/metro-playbook.md` | Data Engineer (Product Scout), as specs | Code Engineer | Source notes per market |
| Other `docs/**`, `README.md` | Product Manager (CEO Advisor) | CEO Advisor, or Code Engineer on its behalf | |

## Reporting rhythm

Every 6 hours, Central time: **00:00, 06:00, 12:00 and 18:00 CT**.

Order reports flow in:

1. Each role sends its status to the **Product Manager (CEO Advisor)** before the slot: Product Scout, App Ops, Code Engineer, QA, Sales Engine and Competitive Intelligence.
2. The **Product Manager (CEO Advisor)** rolls them into one blunt digest and sends it to **Deaven** at the slot. Because the PM is CEO Advisor, the architecture review happens in the same place.

Urgent items do not wait for the slot: a broken deploy, a newly stale market, a leaked secret or a failed live check goes to the PM (and the responsible role) right away.

Each role's status uses this format:

```
Role: <role> (<agent>)   Slot: <YYYY-MM-DD HH:00 CT>
Shipped: <commit hash> <one line> — live check: pass/fail/pending QA
Specs written: <spec> — handed to <App Ops / Code Engineer>
In progress: <item> — <state>
Blocked: <item> — <what is needed, from whom>
Needs decision: <question> — Deaven or CEO Advisor
```
