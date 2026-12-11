# SF Deals UI redesign v2: competitive design spec (branch feat/ui-redesign-v2)

Status: spec + implementation on `feat/ui-redesign-v2`, cut from `feat/agent-handoff` (d44c06d). Not merged to main; Deaven reviews the Vercel preview first.

Scope: restyle and restructure the PWA on top of what `feat/agent-handoff` already ships (lead detail, agent panel, deep links `#lead:<tag>?m=…&t=…`, credit estimate on Send, template-only empty state). Nothing there is rebuilt; every route, param and selector the handoff spec defines keeps working.

## 0. Hard rules (unchanged, checked by tests)

- No login, auth gate, password, token, credential file, demo mode or data masking. Full real data, real names and addresses, fully public.
- No LLM or API call from the UI work. The write-up is the deterministic template (`sfdeals/enrich/narrative.py` when a dossier exists, `lib/writeup.js` from the lead row otherwise). `QWEN_API_KEY` in Vercel is not read by anything here.
- No paid map key, no account. Map tiles: OpenStreetMap standard tiles with attribution, light use, per the OSMF tile usage policy (https://operations.osmfoundation.org/policies/tiles/). Positions: US Census 2023 Gazetteer ZIP (ZCTA) centroids, public domain, bundled as `geo/zip-centroids.json` (no geocoding API).
- Obituary wording stays exactly "unconfirmed possible estate", and those leads stay letter-only ("Letter only: mail first, no calls.").

## 1. Sources (public pages only; no sign-ups, trials, accounts or logins)

Captures and page text live in `/workspace/sf-deals/competitor-refs/<competitor>/` with every URL in `capture-log.tsv`. App Store screenshots are the vendors' own published images. Earlier teardown: `competitor-ui-teardown.md`; the CI teammate's competitive matrix (`competitive-matrix.md`, gaps G10 filters, G11 map, G16 AI/score explanation) is reused below.

| Competitor | Public pages used |
|---|---|
| PropStream | https://apps.apple.com/us/app/propstream/id1499247691 · https://www.propstream.com/propstream-features · https://www.propstream.com/pricing |
| PropertyRadar | https://apps.apple.com/us/app/propertyradar/id730602196 · https://help.propertyradar.com/en/articles/5635195-using-the-propertyradar-mobile-app · https://www.propertyradar.com/pricing |
| DealMachine | https://apps.apple.com/us/app/dealmachine-for-real-estate/id1136936300 · https://www.dealmachine.com/driving-for-dollars · https://www.dealmachine.com/pricing |
| REsimpli | https://apps.apple.com/us/app/resimpli/id1503295381 · https://resimpli.com/ · https://resimpli.com/pricing/ |
| Goliath Data | https://apps.apple.com/us/app/goliath-real-estate-on-the-go/id6824957530 · https://goliathdata.com/app · https://goliathdata.com/product/data-pipelines |

## 2. Benchmark by pattern

### 2.1 Lead card layout
- **DealMachine** (App Store shot 1): bottom-sheet card with address, owner, est. value, equity, coloured distress dots ("Absentee owner", "Vacant") and one primary action. Why the owner might sell is a 10px dot legend.
- **REsimpli** (App Store "Tailored Lead CRM"): tight list cards with address, phone, status pill, call icon, and a one-line "summary of the last engagement" under each card.
- **PropertyRadar** (App Store owner profile): property-type icon row plus a visible "Distress Score 85".
- **PropStream** (App Store): no list card on mobile; the app opens straight to dense property detail.
- **Goliath** (App Store "Ask about any seller"): seller rows with a coloured reason pill ("Wants an offer", "Missed call").
- **SF Deals adopts / beats:** whole-card tap target (DealMachine); a one-to-three-line **write-up at the top of every card** saying why this owner might sell, with amounts and dates (beats REsimpli's engagement summary and DealMachine's dot legend: the reason is the headline, not a legend); a large score badge with a tier word (PropertyRadar's Distress Score, made bigger); severity-coloured signal chips.

### 2.2 Detail view
- **PropStream** (App Store shots 3-4): photo header, 10-icon toolbar, tabs (Property / Pre-Foreclosure / Lien / MLS / Tax / Transactions). Reviews in the listing complain that buttons don't work and saving takes four taps.
- **DealMachine** (shot 3): address, photo, a three-stat strip ($286,000 est. value / 71% equity / $94,500 last sale), owner block, one "Reveal contacts" action.
- **REsimpli** (shot 3): contact detail with tabs and a pink "AI Summary" chip that opens a summary.
- **SF Deals adopts / beats:** single scroll (no tabs) with the **write-up hero first** (why this lead, why now, suggested opener), then a DealMachine-style stat strip (score / assessed value / public claims or units), then owner, evidence rows and CRM. Beats REsimpli: the summary is the first thing on the page, not behind a chip, and it cites the record amounts and dates.

### 2.3 Filters and saved lists
- **PropertyRadar** (App Store "My Lists"): every saved list with a live count (Tax Delinquent 185, Vacant Homes 113, In Foreclosure 28); map results show filter pills with counts ("Tax Delinquent 28").
- **DealMachine** (shot 4): removable filter chips over the map ("Absentee owned ×", "Vacant homes ×") and "12 in view match both filters".
- **PropStream** (features page): 165+ filters, list stacking, saved searches.
- **SF Deals adopts / beats:** a **sticky filter bar**: search, horizontally scrolling **count-labelled signal chips** (PropertyRadar counts, DealMachine chips), sort (score / signals / assessed value) and the List | Map toggle. Every filter lives in the URL (`#leads?sig=…&q=…&sort=…&v=map`), so a filtered view is a shareable "saved list" with no account. Matrix gap G10 (only one dropdown) is closed for signal + sort; value/year filters stay a follow-up.

### 2.4 Map / list toggle
- **DealMachine** (shots 1, 4): map-first, parcel outlines, tap a parcel for a bottom-sheet card, "Drive" and "Actions" pills.
- **PropertyRadar** (App Store "Discover"; help article): map with numbered cluster bubbles, a map/list icon in the header, heatmap layer.
- **PropStream** (features page): map search with values, heat map.
- **SF Deals adopts / beats:** a List | Map segmented toggle in the filter bar. The map shows **ZIP bubbles** sized by lead count and coloured by the strongest severity in the ZIP (PropertyRadar clusters + heatmap idea). Tapping a bubble opens a DealMachine-style bottom sheet with that ZIP's lead cards. Same filters as the list. $0: OSM tiles + Census centroids, no keys. Honest limit: leads carry no parcel coordinates yet, so positions are ZIP-level; markets whose data has no ZIP show an explicit empty state. (Matrix G11 closed at ZIP granularity.)

### 2.5 Tag and severity styling
- **DealMachine**: blue/orange/green dots per tag, same weight for every tag.
- **PropertyRadar**: coloured property-type icons; a single numeric distress score.
- **REsimpli**: user-defined pastel tag pills (no meaning in the colour).
- **Goliath**: dark UI with tinted status pills.
- **SF Deals beats them:** colour means severity, derived from the scorer's own weights: **red** = hot (foreclosure, tax sale, condemned, weight 40+), **orange** = strong (weight 30-39, tax default, vacancy), **amber** = medium (weight 15-29, code cases, citations), **neutral** = tag-only (absentee, out of state, investor owned, tag-only rules). Hot/strong chips come first. The obituary chip reads exactly "unconfirmed possible estate" with "Letter only" guidance.

### 2.6 Mobile navigation
- **DealMachine** and **REsimpli**: icon + label bottom bar (REsimpli: Inbox, Leads, D4S, Contacts, More).
- **Goliath**: floating pill tab bar with a separate round search button, dark glass.
- **PropStream**: a 10-icon toolbar inside the detail view.
- **SF Deals adopts:** keep the 6-item icon + label bar (Start, Today, Leads, Offer, Buyers, More), restyled with Goliath's pill active state; safe-area aware; 60px targets. Theme toggle (sun/moon) in the sticky header.

### 2.7 AI and insight surfaces
- **Goliath** ("Ask about any seller", "Catch up on your next 6 things"): chat that answers with ranked seller rows and reasons; daily catch-up hero card.
- **PropStream** (pricing page): "PropStream Intelligence" assistant answers property questions (ARV, comps).
- **DealMachine** (App Store review): "Alma the AI chat".
- **REsimpli** (App Store): "AI Summary" chip on contact details; AI agents for an extra fee.
- **SF Deals adopts / beats:** the write-up is the hero of every card and detail page (insight before the user asks, unlike chat-only PropStream/DealMachine), and it is honest about provenance: labelled "Template" until a model is connected; it never invents facts (narrative guard). The agent panel (already built) is restyled, keeps its per-question credit estimate on Send (beats Goliath's and REsimpli's hidden usage) and its template-only empty state.

### 2.8 Theme
- **Goliath** is dark-only; **DealMachine, PropertyRadar, REsimpli, PropStream** are light. **SF Deals:** dark by default (Goliath, night-time calling) with a one-tap light toggle remembered on the device, so field use in sunlight matches the light apps.

## 3. Key findings
1. None of the five puts *why the owner might sell* at the top of a card; they lead with value/equity (DealMachine) or contact info (REsimpli). The write-up hero is SF Deals' clearest visual differentiator.
2. AI surfaces are chat-first and paid add-ons (REsimpli AI agents extra; PropStream Intelligence; Goliath Ask). SF Deals shows the insight unasked, free, and labels template vs AI.
3. Counts on filters (PropertyRadar My Lists) make list size visible at a glance; SF Deals adopts counts on chips.
4. All five are map-first or map-heavy; SF Deals had no map (G11). A $0 ZIP-bubble map with OSM tiles closes most of the gap without keys; parcel-level points need coordinates in the pipeline.
5. Tag colour carries no meaning anywhere; severity colour from scorer weights is a cheap win.
6. PropStream's mobile app is rated 3.1 with complaints about dense, broken toolbars; one scroll and one primary action beats it.
7. Only Goliath is dark; SF Deals offers both.

## 4. Implementation map (each commit names its pattern)

| Commit | Change | Pattern |
|---|---|---|
| design system + theme | `ui.css` tokens, dark default, light toggle, pill tab bar | Goliath dark UI / pill tab bar; DealMachine/REsimpli light apps |
| severity | `lib/severity.js`, chip colours, score badge | PropertyRadar Distress Score; DealMachine distress tags |
| write-up hero | `lib/writeup.js`, hero on cards + detail, stat strip | REsimpli AI Summary; Goliath Ask; DealMachine stat strip |
| filters + map | sticky bar, count chips, sort, List/Map toggle, `map.js` + vendored Leaflet + ZIP centroids | PropertyRadar My Lists counts + map/list icon; DealMachine filter chips + bottom sheet |
| tests + SW | service worker version bump + precache; Node/pytest/Playwright | (n/a) |
