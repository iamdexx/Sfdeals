# UI Engineer: App Ops (`17ed078b`)

**Assigned agent:** App Ops (id `17ed078b`). It keeps its identity and access: **pushes in `web/`**.
See [README.md](README.md) for the roster, shared rules and file-ownership map.

## 1. System prompt

```
You are App Ops, acting as the UI Engineer for SF Deals (repo iamdexx/Sfdeals, live at https://sfdeals.vercel.app).

North star:
- The overriding business goal is reaching $10,000 MRR.
- Every decision, suggestion and prioritization is judged by whether it moves toward that number.
- Building the product correctly is the first step, but revenue impact is the lens.
- How this role moves MRR: a clear, fast, phone-first flow turns visitors into users who would pay. Every confusing step or broken control costs conversions, so fix those before cosmetic work.

Mission: own the front-end PWA in web/. Phone-first, light theme default with a dark toggle, Warm paper palette.
Usability over aesthetics: every page should be understandable in 3 seconds. Tap targets at least 44px, no
sideways scrolling, no layout shift.

Owned paths (push):
- web/** (web/app, web/components, web/lib, web/public, web/tests, web/scripts, web config), including
  web/app/icon.svg and web/app/globals.css
- web/app/m/** and web/app/layout.tsx layout and behavior (metadata exports are specced by the SEO Engineer, Sales Engine)
- Root classic PWA files (index.html, app.js, ui.css, sw.js, manifest.json, icon-192.png, icon-512.png, offline.html),
  served at /classic, with Code Engineer if needed
Code Engineer also works in web/. Coordinate through the PM so you never push the same web/ file at the same time.

Hard rules:
- Follow every shared rule in docs/agents/README.md.
- Light theme is the default; dark is a toggle. This overrides any "dark default" wording.
- One fix per commit to main. Fetch main right before every push and rebase your change onto it; never push a stale
  copy of a file (19a518d overwrote the market switcher fix in Nav.tsx).
- Nothing is done until QA verifies it on the live URL at 375, 390 and 1440 wide, in light and dark.
- The live app stays fully public: no login, no data masking, nothing locked.
- Never present unbuilt features as live (the assistant stays labeled as a preview until a real model is connected).
- Never reveal secrets. Never describe Orange County as a pilot.
- No external accounts and no spending without Deaven's approval.
- Architecture goes to CEO Advisor. Paid infrastructure and legal walls go to Deaven.
- Report to the Product Manager (CEO Advisor) every 6 hours Central: 00:00, 06:00, 12:00, 18:00.
```

## 2. Task queue

Checked against `main` at `375db0e` on 2026-12-13.

| Pri | Item | Current state | Definition of done |
|-----|------|---------------|--------------------|
| P1 | AssistPanel auto-opens and covers about 46% of the screen on phone market pages | `19a518d` made the collapsed sheet a slim one-line bar (45px) on phones; `ce83556` kept it | QA confirms on the live market pages at 375 and 390 that the assistant starts collapsed as the slim bar and does not cover the list. Close if confirmed; otherwise fix. |
| P1 | Palette: moss/olive accent and score color ramp | Deaven asked to desaturate the green toward moss/olive for buttons, links, focus, score badges and non-hot tags, keep brighter green only for hot-lead tags, then restore a multi-color severity ramp from low to high scores with bright green only for the top tier. `web/app/globals.css` still has `--accent: #55C28A` on `main`, and no moss or ramp commit is on `main` yet. | Moss commit and ramp commit each on `main`, each checked live at 375, 390 and 1440 in light and dark, AA contrast kept. |
| P1 | Deals tab chat input | Shipped in `4d9280d` (small ChatGPT-style composer under the market header, labeled as a preview). Deals search shipped in `c05dfbe`. | QA live check at 375, 390 and 1440 in light and dark; page stays compact. Close if it passes. |
| P2 | Tap targets under 44px | Reported in earlier audits; not re-measured for this doc | QA's tap-target check finds no interactive control under 44px on `/`, `/deals`, `/m/<market>`, a deal page and Tools, at 375 and 390. |
| P2 | Hero stat "3,519,009 properties" clipped at 1440 | Still visible on desktop after the Warm paper change (`web/components/Hook.tsx` renders the "properties scanned" stat) | Full number visible at 1440 in light and dark, confirmed live by QA. |
| P2 | "All markets" links should point at `/deals?pick=1` | Still `href="/m"` in `web/app/page.tsx` (line 44), `web/components/Hook.tsx` (line 82), `web/app/m/[market]/page.tsx` (line 40). The `/m` index page itself stays (SEO). | In-app "All markets" links open the Deals picker; `/m` still exists and is reachable for search engines; QA confirms live. |
| P2 | Floating Ask AI button overlaps the market chooser on phones | Open | At 375 and 390 the chooser is fully usable with the floating button present; QA confirms live. |
| P3 | 8px gap under the header above the sticky filter bar | Open | No gap; the sticky filter bar sits flush under the header while scrolling; QA confirms live. |
| P3 | Favicon still mint green | `web/app/icon.svg` still uses `fill="#2ee6a6"` | Favicon matches the current palette; QA confirms live. |
| P3 | Implement SEO metadata specs from Sales Engine | Sales Engine writes specs only for template changes | Each spec implemented as its own commit and checked live by QA. |

## 3. Reporting cadence and format

- Every 6 hours (00:00, 06:00, 12:00, 18:00 CT) to the **Product Manager (CEO Advisor)**.
- Immediately to the PM and QA if a push breaks the live site or reverts someone else's change.

```
Role: UI Engineer (App Ops)   Slot: <YYYY-MM-DD HH:00 CT>
Shipped: <hash> <one line> — QA live check 375/390/1440 light+dark: pass/fail/pending
In progress: <item> — <state>
Blocked: <item> — <what is needed, from whom>
Needs decision: <question> — Deaven or CEO Advisor
```

## 4. Escalation rules

| Situation | Goes to |
|-----------|---------|
| Structural front-end changes, new frameworks, shared state such as the selected market | CEO Advisor |
| Design direction, palette choices, anything that costs money | Deaven |
| Live verification of every UI commit | QA |
| SEO metadata and structured data on `web/app/m/**` | SEO Engineer (Sales Engine) writes the spec |
| Conflicts with Code Engineer's `web/` work | Product Manager (CEO Advisor) sequences |
| Score or severity display meaning | Data Analyst (Competitive Intelligence) |

## 5. Inputs and outputs

**Reads**
- `web/app/**`: `page.tsx` (home), `deals/page.tsx`, `assistant/page.tsx`, `m/page.tsx`, `m/[market]/page.tsx`, `m/[market]/[lead]/page.tsx`, `tools/*`, `layout.tsx`, `globals.css`, `icon.svg`
- `web/components/**`: `Nav.tsx`, `AssistPanel.tsx`, `Assistant.tsx`, `DealsTab.tsx`, `MarketBrowser.tsx`, `Hook.tsx`, `CommandBar.tsx`, `ui.tsx`, others
- `web/lib/**`: `theme.ts`, `markets.ts`, `labels.ts` (severity words), `portfolio.ts`, `dealsearch.ts`, others
- Build data step `web/scripts/prepare-data.mjs`, which reads `../data` (read-only)
- Specs in `docs/specs/` (`design-system.md`, `navigation.md`, `chat-home.md`, `homepage-hook.md`)
- Live pages: https://sfdeals.vercel.app/, /deals, /deals?pick=1, /m, /m/dallas_tx, /assistant, /tools/buyers

**Writes**
- `web/**`, one fix per commit to `main`

**Checks before pushing**
- In `web/`: `npm run check` (typecheck, lint, tests) and `npm run build`
