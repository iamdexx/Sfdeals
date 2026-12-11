# Chat-to-lead-card handoff (branch feat/agent-handoff)

Status: spec + implementation on `feat/agent-handoff`, cut from `feat/ai-enrichment` (ded442b). Not merged to main. Deaven reviews a preview first.

## 0. What this is, and the hard rules it stays inside

SF Deals has two surfaces on one dataset:

- **The list**: `index.html` Leads tab (search box, signal filter, 300-card list). One tap opens the lead detail (`lead()` in index.html).
- **The agent**: per-lead questions ("why now?", "what do I say first?"), open-dataset questions ("top leads in this market"), credit-metered.

This spec joins them: open a lead from the list, ask the agent about it, hop to another lead (from the list, from a link in an answer, or from the thread's own lead chips), and come back to the list exactly where you left it. One agent conversation spans all of it.

Hard rules (Deaven, standing). Nothing below weakens them, and `tests/agent-handoff.test.cjs` checks the source for them:

1. **No login, accounts, auth gates, passwords, keys or tokens anywhere in the app.** Everything is public, full real data, no masking, no demo mode.
2. **Session state is client-side only** (`localStorage` for threads and credits, `history.state` for scroll). No server session, no cookie, no account.
3. **Credits are display only.** `allow()` stays `true`. No payment, no blocking. Billing remains `feat/billing`'s job.
4. **No LLM key ever reaches the browser.** An LLM, when someone wires one, sits behind a server function that holds `SFD_LLM_API_KEY` / `SFD_LLM_ENDPOINT` (section 8). Until then the agent answers from templates.
5. Obituary-derived wording stays exactly "unconfirmed possible estate", and outreach for those leads stays letter-only.

Every UI choice below cites a competitor pattern from the public captures in `competitor-refs/` (teardown: `competitor-ui-teardown.md`). The citations are collected in section 9 and each implementation commit names the pattern it follows.

## 1. State model (what must survive a switch)

| State | Lives in | Survives lead switch | Survives reload |
|---|---|---|---|
| List context: search text `q`, signal filter `sig`, (reserved) `sort` | URL hash params on the list route | yes | yes |
| List scroll position | `history.state.y` of the list's history entry | yes (back restores it) | yes |
| Open lead | URL hash `lead:<tag>` | n/a | yes |
| Agent panel open/closed | URL hash `agent=1` | yes (panel stays mounted) | yes |
| Conversation (thread id `t`, turns) | `localStorage` `sfdeals_agent_threads` | **yes: one thread across leads** | yes |
| Credit usage | `localStorage` `sfdeals_credits` (`lib/credits.js`) | yes | yes |

The list does not exist in the DOM while a lead is open (the app swaps `<main>`), so "context" means the data needed to rebuild it identically: URL params plus scroll. Nothing relies on DOM nodes surviving.

The agent panel is mounted on `<body>`, outside `<main>`. Route changes never destroy it, so typing state and the transcript survive a lead switch even before anything is persisted.

## 2. URL structure (deep links)

### Chosen scheme

```
https://sfdeals.vercel.app/?m=<market>#<view>[:<arg>][?<params>]
```

Examples:

| Link | Meaning |
|---|---|
| `/?m=stl#lead:15289316000` | lead detail (this form already exists today and keeps working) |
| `/?m=stl#lead:15289316000?t=k3x9q2&agent=1` | lead detail with the agent panel open on thread `k3x9q2` |
| `/?m=stl#leads?sig=tax&q=bollinger` | the list with filters applied |
| `/?m=stl#leads?sig=3%2B%20signals&t=k3x9q2` | list with filters, same thread |
| `#lead:12%2F34%20A` | tags with spaces or `/` are `encodeURIComponent`-encoded (real tags in Baltimore, Washington, Memphis, Boston, Hartford, Buffalo have them) |

- **Market** is the existing `?m=` query parameter (index.html already reads it in `loadMarkets()`). A market switch is already a full reload, so it belongs in the query, which the server sees and the SW can key on. Absolute links also keep any other existing query parameters (for example the Southern California workspace's `pilot=oc`).
- **View + lead** are in the hash as `view:arg`, the exact grammar the app already uses (`go('lead:<tag>')`, `#today`). Old shared links and the service-worker-cached shell keep working with no migration.
- **Params** follow `?` inside the hash (the HashRouter convention): `q`, `sig`, `sort` (reserved), `t` (thread id), `agent` (`1` = panel open), `ask` (a canned-question id to pre-fill, never auto-sent).

### Why this and not `#/m/<market>/lead/<id>`

1. It is what ships today: `?m=` and `#lead:<tag>` already exist, so there is no router rewrite and no broken bookmark or call-script link.
2. Hash changes do not reload. Lead-to-lead hops keep the page, the panel and the in-memory thread. Only a market change reloads, and it already did.
3. Static hosting needs no rewrite rule (Vercel `cleanUrls`, Cloudflare Pages, a `file://` copy all work). A path scheme (`/m/stl/lead/123`) would need a catch-all rewrite to `index.html`.
4. The thread id is per conversation, not per lead, so it is a param that rides across lead hops. Conversation *content* is never in the URL: it would leak notes through shared links and blow past URL limits. A link opened on another device shows the lead and starts a fresh thread with that id (a one-line notice says the earlier messages live in the browser that wrote them).

### Filter state

The list serialises only what differs from default: `q` (search text, trimmed), `sig` (anything other than `all`), `sort` (reserved; omitted while `score`). Defaults give a clean `#leads`. `leadsView()` reads them on entry and the search box / select write them back with `replaceState` (typing never creates history entries).

Today's list has search + signal select only. There is no sort control and no in-app map (the Maps link is external; a map view is "not planned" in the teardown because it needs paid keys). `sort` is reserved in the grammar; a future map viewport would be one more param (`bbox`) with no change to the model.

### Back button

- **History entries (push):** list to lead, lead to lead (including taps on agent links and thread chips), lead to list, tab changes. The browser Back button walks them in order.
- **No entry (replace):** filter edits, agent panel toggling, adopting/creating a thread id, scroll bookkeeping.
- Every entry keeps its own scroll in `history.state.y` and a `from` field naming the view before it. Back to a list entry rebuilds the list from the URL params and scrolls to `y`; the card you just left gets a short outline (`.just-opened`) so you see where you were.
- The detail view's **List** button calls `history.back()` when the previous entry was the list (exact scroll restore), otherwise it navigates to the list with the last known list params (for deep-link arrivals).
- `popstate` (Back/Forward and manual hash edits) re-renders from the URL. `pushState` itself fires nothing, so there is no double render.
- Unknown lead (cleared from the latest pull, or a mistyped link): go to the list and show a one-line notice, never a blank page or an error.

### How the agent writes lead links into answers

Agents (templates now, an LLM later) emit link markers, not URLs:

```
[[lead:<tag>|<label>]]      a lead card
[[list:<params>|<label>]]   the list with filters, e.g. [[list:sig=tax|tax leads]]
```

The client turns them into anchors `#lead:<enc tag>?t=<tid>&agent=1` / `#leads?<params>&t=<tid>&agent=1`. Rules:

- A `lead:` marker whose tag is not in the loaded dataset is rendered as plain text (an LLM cannot invent a clickable lead).
- Text is HTML-escaped first, markers expanded second.
- Clicking a link is an in-app route change (push), so Back returns to the previous lead; the thread and panel persist.
- Each lead header and each turn has **Copy link**, which produces the absolute URL including `?m=` and `t=`.

## 3. The detail view and the agent panel

### Lead detail (existing `lead()` view, plus)

- A sticky action bar under the market header: **List** (back with context), **Ask the agent** (one primary action, accent colour), **Copy link**.
- Everything else on the lead card is unchanged: one scroll, distress stack and score first, then owner, evidence rows, CRM.

### Agent panel

- **Phone (390px):** a bottom sheet over the lead, 78% of the viewport at most, above the tab bar. Collapsed it is a docked pill above the nav ("Agent · 4 messages · asking about 2420 S 2ND AVE"). One tap expands it. Targets are 44px+.
- **Desktop (900px+):** a fixed right-hand column; `<main>` keeps its width and the panel sits beside it.
- **Header:** thread picker ("New conversation", last 5), a "asking about" lead chip, close.
- **Transcript:** user and agent turns. When the lead changes inside a thread, a divider "Now asking about 2420 S 2ND AVE" is inserted, and every turn carries the lead chip it was about. Chips are links (section 2).
- **Composer:** scope chips (**This lead** / **Leads in this thread** / **Whole market**), canned-question chips, a text box, and a Send button that states its cost (section 5).

### Thread persistence across leads

- A thread is `{id, market, created, updated, title, turns[]}`. A turn is `{id, t, role, text, lead, leads, scope, viewing, kind, cost}`:
  - `lead`: the tag the turn was about (scope "this lead"), else null
  - `leads`: tags involved (scope "leads in this thread"), else absent
  - `viewing`: the lead that was open on screen when the turn was sent (context only)
  - `scope`: `lead` | `thread` | `dataset`; `kind`: `template` | `llm`; `cost`: credits charged
- One "current thread" pointer per market. Switching leads never starts a new thread. "New conversation" is the only thing that does.
- Caps so storage stays small: 20 threads, 60 turns each, oldest dropped. Writes are wrapped in try/catch (storage full or disabled: the thread lives in memory for the session).
- A deep link carrying an unknown `t` creates an empty thread with that id.

## 4. Per-lead and dataset scopes: what each can see

| Scope | Context given to the answerer | Link rule |
|---|---|---|
| This lead | the lead row, its dossier (from `data/<market>/dossiers/<shard>.json`), last 6 turns | may link to this lead and others in the thread |
| Leads in this thread | rows and dossiers of the (up to 5) leads touched in this thread, last 6 turns | links to those leads |
| Whole market | summary counts, top leads by score, list filters, last 6 turns | links to leads and list filters |

Dossier shard rule (already in `docs/ai-enrichment.md`): sum of the tag's character codes mod 16, two hex digits. A phone fetches one shard (6 to 26 KB gzipped).

## 5. Credit meter: cost shown before the call fires

Display only. `lib/credits.js` gains an estimate API; `allow()` stays `true`; nothing is ever blocked or charged in money.

### Cost table (credits)

| Kind | When | Credits |
|---|---|---|
| `template` | Any answer built from the dossier/lead row with no LLM (canned question, or free text matched to one) | **0** |
| `lead_question` | LLM answer, scope "This lead" | **1** |
| `thread_question` | LLM answer, scope "Leads in this thread" (2 to 5 leads: compare, rank) | **2** |
| `dataset_question` | LLM answer, scope "Whole market" | **3** |
| link opens, thread switching, copy link, deep links | never | **0** |

Rules:

- Costs are flat per interaction, so the estimate is exact, not a guess. The receipt on the turn ("Used 1 credit") always equals the estimate.
- A failed LLM call (network, 5xx, guard failure) charges nothing and falls back to the template answer when one exists.
- When an LLM is wired, the canned chips still answer from templates for free (instantly); only typed free-text goes to the model. That keeps the common questions at 0 credits.
- A deep link (`ask=<id>`) only pre-fills the composer. A link can never spend credits.

### Where the cost shows

- **On the Send button**: `Send · 1 credit`, `Send · 3 credits`, or `Send · free` (template). The label updates when the scope chip changes, before anything fires.
- **Under the composer**: `This lead · AI answer · 1 credit. Balance 47 of 50 this month.` After the call it reads 46.
- **Scope chips** carry their cost (`This lead · 1`, `Thread · 2`, `Market · 3`).
- Past the monthly allowance the line changes to `Past the 50 free credits this month. Nothing is blocked.` (matches `bannerState()` wording: "Everything stays available").
- The allowance (50/month) mirrors the existing `FREE` plan limit in `lib/credits.js`. Whether it is the right number is a pricing call for Deaven (open question).

### API (lib/credits.js)

```
COSTS = {template: 0, lead_question: 1, thread_question: 2, dataset_question: 3}
meter.estimate(kind) -> {kind, credits, free, used, limit, remaining, after, over, text}
meter.charge(kind, {tag}) -> credits charged   // records action 'agent_credits' with n = cost; 0-cost records nothing
```

`record(action, meta)` accepts `meta.n` (default 1) so one action can add several credits. The new metered action is `agent_credits`. Existing actions and tests are unchanged.

## 6. Empty state: no LLM wired in (template fallback)

"Wired" means a server function answers `GET /api/agent/status` with `{"wired": true}` (or a page registers `window.SFDAgentAdapter`, for tests). Static hosting returns 404 for it, which is the default. Server-side the same switch is the existing `SFD_NARRATIVE_PROVIDER=llm` + `SFD_LLM_API_KEY` + `SFD_LLM_ENDPOINT` trio; the browser never sees them.

When not wired:

1. A plain banner at the top of the panel: **"No AI model is connected yet. Answers here are template-based: they restate this lead's public-record dossier. Template answers cost 0 credits."**
2. **Canned per-lead questions** as tap chips, each answered by the template engine from `data/<market>/dossiers/` (the `narrative` fields `why_this_lead`, `why_now`, `opener`, plus score breakdown, owner, equity and checklist facts from the same dossier):
   Why is this a lead? / Why now? / What do I say first? / What makes up the score? / Who owns it and where do they get mail? / How big are the claims next to the value? / What should I check before reaching out? / (only when the dossier has a match) Is there a possible estate?
3. **Canned dataset questions** answered from `leads.json`, each ending in a list link: Top 5 leads by score / How many leads match my current filters? / Leads with 3+ signals / Show `<signal>` leads (a few of the market's signal filters).
4. **Free text** is matched to a canned question by keyword. No match: "I can't answer that without an AI model. Here is what I can answer:" plus the chips. Still 0 credits.
5. Every template answer is labelled `Template answer · 0 credits`. The Send button says `Send · free`. The scope chips show 0.
6. If the dossier for the market is missing (the dossier step runs in the nightly heartbeat; a market may not have built it yet), the answer is built from the lead row alone and says "Full dossier not built for this market yet; this answer uses the lead row only."
7. Template text is already guard-checked at build time (`sfdeals/enrich/guard.py`). Answers assembled in the browser use only dossier or lead-row values, add no numbers or dates of their own, and never include outreach promises.
8. Obituary leads: the possible-estate answer uses "unconfirmed possible estate", names the source and says letter only, no calls. The opener answer returns the dossier's own mail-first opener.

## 7. Files

| File | Role |
|---|---|
| `lib/agent-route.js` | pure: parse/build hashes, encode list params, link markers to hrefs, absolute URLs |
| `lib/agent-thread.js` | pure: thread store on a storage adapter |
| `lib/agent-template.js` | pure: canned questions, matcher, template answers |
| `lib/credits.js` | extended with COSTS, estimate(), charge() |
| `nav.js` | browser: history push/replace, popstate, scroll restore, thread/panel params carried across routes |
| `agent.js`, `agent.css` | browser: the panel, composer, credit line, template/AI answer paths, `GET /api/agent/status` probe |
| `index.html`, `sw.js` | minimal hooks (`go()` delegates to nav.js, `card()` data attribute, detail action bar, script tags); SW cache version bump and precache |
| `tests/agent-handoff.test.cjs`, `agent-thread.test.cjs`, `agent-credits.test.cjs`, `agent-template.test.cjs` | Node tests (`node --test tests/*.test.cjs`) |
| `tests/test_agent_handoff.py` | pytest: JS shard rule equals `dossier.shard()`; template answers on real market data restate only dossier values; possible-estate wording on the real obit fixture |
| `tests/e2e/agent-handoff.e2e.cjs` | optional Playwright walk-through that produces the phone and desktop screenshots (not part of CI) |

## 8. LLM adapter contract (not built; for whoever funds one)

```
GET  /api/agent/status  -> {"wired": true, "label": "<model label>"}   anything else = not wired
POST /api/agent         {v:1, market, scope, question, lead_tag, lead_tags, history:[{role,text,lead}]}
                        -> {text}   (link markers only from section 2; any other URL is stripped)
```

The function loads the dossier itself from the public data files, applies `guard.py`-equivalent checks to the answer, holds `SFD_LLM_API_KEY` server-side, and rate-limits by IP. A paid LLM account is an infrastructure/spend decision, so it stays with Deaven.

## 9. Competitor patterns cited

| UI choice | Pattern (competitor-refs) |
|---|---|
| One-tap from list card into a single-scroll detail with the agent as the primary action | DealMachine lead card: bottom-sheet card, one primary action (`appstore-shot-*`, teardown `dealmachine-lead-card`); PropStream property detail without a 10-icon toolbar (`propstream-property-detail`) |
| Bottom sheet over the lead on phones, list left in place underneath | DealMachine map plus bottom-sheet card |
| Filters as URL state, counts on signal chips, list restored on Back | PropertyRadar "My Lists" with live counts (`propertyradar-lists`) |
| Agent answers contain tappable lead links into the lead card | Goliath app listing: "Ask Goliath's AI about your sellers, leads and properties, and tap straight into the contacts and deals in its answer" (`goliath/appstore.txt`) |
| Plain-language dataset questions resolve to list filters | PropStream "AI Search ... translates your request into a targeted property search using existing filters" (`propstream/pricing.txt`); DealMachine AI Search (`dealmachine/home.txt`) |
| Question assistant on a property | PropStream Intelligence Assistant: "Ask questions, get instant property insights" (`propstream/pricing.txt`) |
| Cost and balance stated before the action fires | DealMachine export dialog: "You will export 847 records / 4,300 of 20,000 monthly used / Billable this export: 847 credits" (`dealmachine/home.txt`) |
| Monthly AI allowance shown as a number in context | Goliath pricing: "2,500 AI usage tokens per month" (`goliath/pricing.txt`); PropStream "usage meter in context" (`propstream-pricing`) |
| Why-this-answer facts (score parts, sources) in the template answers | PropertyRadar "Why this scored N" (`propertyradar-distress`) |
| Recent-lead chips and canned question pills | Goliath inbox with filter pills and "Catch up" cards (`goliath-today`); REsimpli status tabs (`resimpli-lead-list`) |
| 44px+ targets, bottom-nav-safe docked pill | DealMachine/REsimpli icon tab bar (`dealmachine-mobile-nav`, `resimpli-mobile-shell`) |

## 10. Acceptance (what the tests and screenshots prove)

1. `#lead:<tag>?t=<tid>&agent=1` on a cold load opens that lead with the panel open on that thread.
2. List filters survive a trip to a lead and back (Back button and the List button), and so does scroll.
3. Ask on lead A, open lead B from a link or from the list, ask again: one thread, two lead chips, each turn recorded against its lead; reload keeps it.
4. The Send button shows its cost before sending in every scope; template mode shows free; the meter never blocks.
5. With no LLM, the empty-state banner and canned questions appear, template answers cost 0 and are labelled.
6. No source file contains password, token, key or login handling (checked by a test).

## 11. Open questions for Deaven

1. Monthly free allowance and the 1/2/3 costs: placeholders, display only. Right numbers for the later paywall?
2. Wire an LLM? Needs an LLM account and a serverless function (spend). The client side is ready for it.
3. Should "Copy link" links include the thread id by default? (They do. A recipient on another device sees a fresh thread.)
4. Sort and a map view are reserved in the grammar but not built (no competitor capture to anchor them yet and a map needs paid keys).

## 12. Implementation notes (what differs from the plan above, and why)

- The "leads in this conversation" scope chip (cost 2) only appears when an AI model is wired in. The template engine answers one lead at a time and says so if asked to compare.
- The no-AI banner sits at the top of the transcript, not above it, so the phone sheet keeps room for the conversation. Every template answer also carries its own `Template answer · 0 credits` label.
- Suggested-question pills and scope chips scroll horizontally on phones (Goliath filter pills) and wrap on desktop.
- Opening a different lead resets the scope chip to "This lead" (a new lead is a new subject); dossier shards are fetched once per opened lead and cached for the session.
- Dataset answers (top 5, counts, 3+ signals) use the same lead pool the list shows, so the count in the answer equals the count after tapping its list link.
- The list search box used to lose focus after each keystroke (the whole list re-rendered, input included). `leadsView()` now restores focus and caret; without it filters in the URL could not be typed.
- `sort` and a map viewport are reserved in the URL grammar and not built (see section 2).
