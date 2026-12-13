# Spec (PARKED): Custom Workstation tab

> **Updated Dec 13, 2026:** The "Credits" section and the no-login storage notes below defer to [auth-and-token-billing.md](auth-and-token-billing.md): the final product is behind a login wall and AI usage is metered on the server in tokens.

**Status:** PARKED. Do not build or deploy. Logged 2026-12-12 at Deaven's request.
**Idea:** a "Workstation" tab where the AI agent builds a custom workspace for each user: their chosen KPIs on a personal dashboard, custom layouts, pinned tools, and a designer-studio feel that's personal to them. Think Notion or Linear-style customization, built for finding real estate deals.

## How it works (user's view)
1. The user opens **Workstation** and tells the assistant what they care about, e.g. "I wholesale in Orange County and San Diego, show me new tax-default leads under $600k, my pipeline, and how many offers I made this week."
2. The assistant proposes a layout of widgets in a live preview. The user says "bigger map", "drop the buyers list", "make it dark" until it's right, then saves.
3. Users can also drag, resize and pin widgets by hand. The assistant and manual editing change the same layout.
4. A user can keep several workstations (e.g. "Morning scan", "Acquisitions", "Dispo") and switch between them from the sidebar.

## Building blocks
The AI composes from a fixed widget library. It never writes or runs code, which keeps it safe, fast and predictable.
| Widget | What it shows |
|---|---|
| KPI tile | One number with its trend: new hot leads today, leads by signal, pipeline count by stage, offers sent, average score, median assessed value |
| Deal feed | Live ranked leads with saved filters (metro, signal, price, ZIP) |
| Map | Leads plotted for the chosen metros and filters |
| Pipeline board | The user's pipeline stages |
| Tool pin | Offer calculator, buyers list, pipeline, Deal Alerts, assistant |
| Market pulse | Which signals are heating up in the chosen metros |
| Notes / checklist | Free text |

A workstation is a JSON document: grid layout, widget list with settings, theme and accent, font size, density. The assistant's job is to turn plain English into a valid document, checked against a schema before it's applied. Invalid output gets rejected and retried, and is never rendered raw.

## KPI rules
- Every KPI is computed from real data (leads.json, status.json, the user's own pipeline and offers). No made-up or estimated numbers without a clear label.
- Each tile shows its definition on hover and the time it was last refreshed.

## Storage under the current no-login rule
- Phase 1: workstations live in the browser (localStorage), with export/import as a JSON file or a shareable link that encodes the layout but no personal pipeline data.
- Later: syncing across devices needs accounts, which is the same decision as paid credits and market unlocks (see `market-access-unlocks.md`). Deaven decides.
- If market unlocks ship, widgets only show metros the user has unlocked.

## Credits
- Building or redesigning a workstation with the AI uses credits, with an estimate shown first (e.g. "about 5 credits").
- Viewing a saved workstation and manual drag-and-drop editing are free.

## Simplicity guard (per the 2026-12-12 simplicity rule)
- New users get a ready-made starter workstation (top deals, today's new leads, offer calculator) so the tab is never blank.
- Every widget has a one-line plain-English subtitle, and every setting uses plain labels.
- Customizing is optional; the default has to be useful as is.

## Dependencies and open questions for Deaven
1. Real AI wiring (today the assistant is a mock). This needs the server-side model and credit ledger.
2. Accounts for cross-device sync (no-auth rule conflict).
3. Whether workstations are a paid tier feature or part of the base product.
4. The widget library v1 scope (recommend KPI tile, deal feed, tool pin, pipeline; the map and pulse can come later).

## Rough build order once approved
1. Widget library and a hand-edited grid layout with localStorage.
2. KPI tiles from real data.
3. The assistant turning plain English into a layout (needs the real model).
4. Multiple workstations, plus export and share.
