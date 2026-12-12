# Chat home: ChatGPT-style homepage (spec)

Status: shipped to main on 2026-12-12 at Deaven's direction (skip preview, fix live). Old homepage kept at `/home-classic`.

## Goal
The front door is the assistant. `/` looks and works like chatgpt.com: a plain near-white canvas, a thin left sidebar, a
big centered greeting and composer, and a centered conversation with the input pinned at the bottom. Nothing from the
old homepage is removed. Top deals (score, signals, assessed value, owed), the markets list and the tools stay visible,
arranged under and beside the assistant and inside the conversation as rich cards.

## Layout
- **Sidebar (desktop, lg and up, 256px; phone: ☰ drawer).** From the top: SF Deals logo, **New chat** button,
  **Chats** history (localStorage, grouped Today / Yesterday / Previous 7 days / Older, delete per chat, max 30 kept,
  20 shown), **Markets** (10 largest live markets with deal counts plus "All markets"), **Tools** (Deals, Assistant,
  Offer calculator, Buyers list, Pipeline), then credits and the theme toggle. The sidebar is the same on every page,
  so market pages and tools stay one click away and history is reachable everywhere.
- **Main, empty state.** Large centered greeting ("What deal are you hunting today?"), a one-line pitch with the
  real lead and market counts and the data age, the rounded composer with a send arrow, four prompt cards drawn from
  real data (hottest deals in the largest market, the top signal in the second-largest market, cash buyers in the
  third, top deals everywhere). Below that, separated by a rule: **Top deals right now** (6 deal cards), **Markets**
  (9 tiles) and **Tools** (3 tiles).
- **Main, conversation.** Centered thread (max 768px). User turns are grey pills on the right; assistant turns have a
  ✦ avatar and the "Preview: the assistant isn't connected yet" label on every reply. Suggestion chips sit above the
  composer, which is sticky at the bottom.
- **Phone.** No top search bar on `/`: just ☰, "SF Deals AI" and a ✎ New chat button. The composer is fixed to the
  bottom of the screen in both states (safe-area aware); the sidebar is a drawer.
- **Other pages.** Unchanged header (market picker and Cmd-K search). The assistant side panel and bottom sheet still
  run on market and deal pages; they are hidden on `/` and `/assistant` because those pages are the assistant.

## Cards inside the conversation
| Card | When | Content |
| --- | --- | --- |
| Market summary | a search names or implies a market | name, ranked deal count, top signals, "Open market →" |
| Filter chips | every search | removable chips (market, severity, signals, sort, limit, ZIP…); removing one re-filters |
| Deal card | search results | address, owner, ZIP, score badge, signal chips, assessed value, owed, add to pipeline; under each: **＄ Offer**, **☰ Buyers**, **▤ Pipeline** |
| Offer calculator | /offer, "offer", or ＄ Offer on a deal | inline calculator prefilled with that deal's assessed value |
| Buyers list | /buyers, "buyers in X", or ☰ Buyers | top cash buyers for the market from deed records |
| Pipeline | /pipeline, /add, or ▤ Pipeline | adds the deal (when given) and lists saved deals |
| Top deals | /deals | the 4 best-scored deals across markets |
| Markets | /markets | market chips |

## Behaviour
- No model and no API calls. Replies are keyword-driven (`lib/assistant.ts` parseQuery / applySpec) over the real
  market lists. Deals are never invented.
- History: `lib/threads.ts` (pure, tested) and `lib/history.ts` (localStorage store, synced from the live chat).
- Cmd-K and deal-page "Ask" buttons still feed the same chat; on `/` results render inline.
- Riverside still shows "County records for Riverside aren't available yet" (market page and assistant reply).
- No login, no auth, no masking. Light theme default, `?theme=dark` or the toggle for dark.

## What stayed from the old homepage
Top deals with scores, signals and assessed values; the markets grid; tool access; the data freshness line; search
(now the composer, plus Cmd-K). The old page itself is at `/home-classic`.

## Open questions for Deaven
1. Deal Alerts set-up lives in the Alerts tab on `/assistant` and the side panel, not on `/`. Add an Alerts toggle to the
   home composer?
2. Should the conversation also show a compact top-deals rail once a chat starts (today it is only in the empty state)?
3. History is per browser only (no accounts by rule). OK for beta?
4. When real model wiring is approved (Phase 2), the same cards are the tool outputs; credit cost preview would sit above
   the composer.
