# PWA redesign (feat/pwa-redesign)

## 1. Audit of the previous UI (index.html, deals-v2 service worker)

Data the app consumes (unchanged by this redesign):
- `data/markets.json`: per-metro UI blocks (`key, name, st, q, sigs, lookup, law, title_cos, ...`). sf/stl are built into index.html.
- `data/<mk>/leads.json`: `{as_of, updated, count, hot, absentee_only, leads:[{tag, cid, addr, zip, county, muni, owner, mail, mail_city, mail_state, mail_zip, units, sqft, year, value, score, why[], signals{<kind>:[...]}, phones[], emails[]}]}`. Config-driven metros (phx/tpa/clt/...) put `weight` + `label` on each signal item.
- `data/<mk>/buyers.json`; pilot: `data/pilot/markets.json`, `<county>/coverage.json`, `orange/distress.json|cases.json|*-coverage.json`.
- CRM state: `localStorage[MK.key] = {crm:{tag:{status,log[],next,notes,phone,lead}}, buyers[], calc{}, held[], heldAt, seen}` (pilot scoped with `ocpilot_` prefix).

| Screen / frame | What it did | Pain points |
|---|---|---|
| Header + metro switcher | Native `<select>` of 50+ metros, one status line | Tiny tap target at the top of the screen (not thumb-reachable); no way to see core metros at a glance; no theme or account entry |
| Bottom nav | 6 text-only tabs (Start, Today, Leads, Offer, Buyers, More) | No icons, 6 cramped tabs, no pipeline tab, onboarding "Start" occupies a permanent slot |
| Today | Follow-ups due + next 25 | No daily progress (20-dial rule is text only), no one-tap call from the list |
| Leads list | Search box, signal `<select>`, Export/Refresh buttons, 300 cards | Filter is a dropdown (two taps + scroll), no score filter, no metro chips, cards have no actions: every call/note needs open detail -> scroll -> act |
| Lead card | Address, score number, owner, tags, status | Score is a bare number with no tier, no explanation; no tap-to-call/text/note |
| Parcel detail | One long card: facts, phones, owner, signals, links, coach, CRM form | Status is a `<select>`; call button only after typing a phone; CRM form at the very bottom; no "why this scored"; Back button top-left (hard to reach) |
| Scoring | `why[]` tags only | Users cannot see points per signal or what drives the rank |
| CRM pipeline | Only a tag cloud of status counts in More | No pipeline board; cannot see who is at Offer / Contract |
| Notes + call log | Text field + 6 log buttons + Log, history list | Fine, but only reachable deep inside detail |
| Offer calculator | Table of 4 inputs, MAO | Cramped table on phones |
| Buyers | Add buyer form + list + public sheriff buyers | OK; unstyled delete "x" is a small target |
| More | KPIs, seller inbox, webhook, pipeline tags, data freshness, backup, docs | Long scroll with no hub; no account/plan entry |
| Seller inbound | Inbox key + "Check for new sellers" in More | Works; buried |
| Map | None in-app (Google Maps link per lead) | Kept as a link (no keyed map SDK, $0 rule) |
| Settings | Webhook/inbox key/backup in More | No theme setting |
| Pilot (?pilot=oc) | Coverage, tax-notice leads, provenance | Must stay intact (tests pin wording) |
| Service worker | `deals-v2`, caches every GET by full URL | Data URLs carry `?<timestamp>` so every refresh stored a new 1-2.5 MB copy (unbounded cache growth); offline fallback for data did not match because of the query string |

## 2. What changed
- Design system: CSS tokens, dark + light themes (system default, toggle in header/More), WCAG AA contrast, focus rings, reduced-motion, safe areas, inline SVG icons, no external fonts/CDNs.
- Fast first paint: inline CSS, skeleton cards in the HTML, theme set before paint.
- Bottom tab bar with icons: Today, Leads, Pipeline, Offer, More (Guide/Coverage and Buyers live in More and in the desktop rail).
- Lead cards: score badge with tier colour, signal chips, status pill (tap = status sheet), action row: Call / Text / Note. Swipe right = advance status, swipe left = log "No answer" (+3 day follow-up), both with Undo.
- Filter chips: metro (core metros + "All metros" sheet), signal, score (100+/75+/50+), status.
- Lead detail: big action dock (Call, Text, Log, +3d), status chips, "Why this scored" explainer with points per signal, owner/contact with skip-trace hook, then signals, research links, coach, CRM.
- New Pipeline board (called -> talking -> offer -> contract -> closed, plus dead) with one-tap advance.
- Desktop (>= 1000 px): left rail nav, two-pane list + detail.
- Service worker `deals-v3`: app shell precache, network-first for `/data/*` stored under a query-less key (bounded cache, works offline), stale-while-revalidate for static files, offline banner in app.

## 3. Hook points for feat/billing (no billing logic here)
- `#sfd-paywall-banner` (hidden container under the header) + `renderPaywallBanner()`; called after every data load.
- `#sfd-account-root` inside the Account & plan screen (`go('account')`, also `#sfd-account-entry` header button) + `renderAccountScreen(el)`.
- `#sfd-skiptrace-slot-<tag>` on lead detail + `requestSkipTrace(tag)`.
- `canUse(feature)` gate (returns true by default) called before `'export'` and `'skiptrace'`.
- `billingCtx()` returns `{market, pilot, leads, metroName}`.
- All delegate to an optional `window.SFDBilling = {renderBanner(el,ctx), renderAccount(el,ctx), canUse(feature,ctx), skipTrace(tag,lead,ctx)}`; load it with a `<script src>` where the `sfd:billing-script` comment sits in `<head>`.
