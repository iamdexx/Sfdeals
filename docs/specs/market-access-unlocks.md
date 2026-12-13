# Spec (PARKED): Market access unlocks for SF Deals (geo-segregated access)

> **Updated Dec 13, 2026:** Deaven confirmed the final product sits fully behind a login and sign-up wall with token-based billing. The no-auth assumptions below are superseded for the end state. The live app stays no-auth until Deaven approves that build. See [auth-and-token-billing.md](auth-and-token-billing.md).

**Status:** spec only. Not built, not deployed. Logged 2026-12-12 at Deaven's request.
**Goal:**
- Sell markets separately, either as single metros or bundles such as SoCal, NorCal and Texas.
- A user only sees leads, data and outreach tools for the metros they've unlocked.
- Example: a Florida user can't pull or call California leads unless they unlock a California metro.

## Blunt reality check (read first)
1. **The data is public today.** Lead files sit in a public GitHub repo (`iamdexx/Sfdeals`, `data/<market>/leads.json`) and are served as static files from `sfdeals.vercel.app/data/...`. As long as that's true, any gate in the UI is cosmetic, because anyone can fetch the JSON directly. Real segregation needs:
   - lead data moved out of the public repo (a private repo or object storage);
   - lead files no longer served as public static files;
   - an API on the server that returns leads only for metros the caller has unlocked.
2. **It conflicts with the no-auth rule.** The app is fully public with zero authentication by standing rule. Paid unlocks need to know who the buyer is, so this needs at least a minimal identity. Options are listed below, and **Deaven has to choose one**.
3. **Billing needs a processor.** For example a Stripe account opened by Deaven. No account exists today.

## Access model
### What an "unlock" grants for a metro
- Ranked deals list and lead detail pages: owner name, address, signals, score, assessed value.
- Buyers list, coverage data and pipeline entries for that metro.
- Outreach tools (offer calculator with deal context, outreach drafter if built, skip-trace if built).
- Deal Alerts and the assistant's answers about that metro.

### What stays free in every metro (the teaser)
- The markets list with counts per metro: hot leads, top signals, last refresh.
- Market pulse headlines without addresses.
- A sample of about 3 redacted deal cards per metro: score, signal types, ZIP and price band, with no name, no street address and no contact tools. *Note: this only applies to locked metros of a paying model; it doesn't change the current free public app unless Deaven switches models.*

### Bundles (initial proposal)
| Bundle | Metros |
|---|---|
| SoCal | Orange County, San Diego, Riverside (when data lands), LA if added |
| NorCal | Sacramento, plus Bay Area metros if added |
| Texas | Texas metros in `metros.py` |
| Midwest / Northeast / Southwest | grouped from `markets.json` |
| All markets | everything |

The final bundle lists are generated from `markets.json` by region, so new metros fall in automatically.

## Pricing options (numbers are placeholders for Deaven, not researched prices)
| Model | How it works | Pros | Cons |
|---|---|---|---|
| A. One-time metro unlock (credits) | Spend N credits to unlock a metro for 30 days (or forever) | Fits the existing credit system; low commitment | One-time-forever kills recurring revenue; data goes stale, so expiry is needed |
| B. Monthly subscription per metro | $X/metro/month, bundles discounted | Recurring revenue; matches PropStream/DealMachine style | Needs billing, renewals and dunning |
| C. Hybrid (recommended) | Monthly subscription per metro or bundle includes a monthly credit grant; credits still pay for metered actions (skip-trace, AI research) | Predictable base plus usage upside; reuses credits | Most to build |

The recommendation is **C**, with unlocks lasting 30 days and renewing. Leads refresh several times daily, so a permanent unlock undervalues fresh data.

## Geo-segregation: "a Florida user can't access California"
There are two different meanings. Deaven needs to pick one.
1. **Purchase-scoped (recommended):** users access only what they bought, wherever they are. This is enforceable on the server.
2. **Location-scoped:** block users based on where they physically are. IP geolocation is unreliable (VPNs, mobile carriers), annoys legitimate remote investors, and adds little protection. Not recommended unless a data license or legal reason requires it. If it does, document that reason here.

## UI behavior
### Sidebar
- Unlocked metros are listed first with a normal style and a fresh-lead count badge.
- Locked metros show a small lock icon, greyed count and an "Unlock" pill. Clicking opens an unlock card (price, bundle upsell, what you get).
- A "My markets" section at the top, plus an "Explore markets" section.

### Search / Cmd-K
- Results from locked metros appear as one grouped row ("12 matches in San Diego, unlock to view") rather than individual leads, so nothing about a locked metro's leads leaks.
- Filter chips work the same. A chip for a locked metro shows the lock icon.

### Market pages `/m/[market]`
- Locked: the market summary, the teaser cards and the unlock card. No lead detail routes; `/m/<locked>/<lead>` returns the unlock card on the server (no data in the payload).

### AI assistant
- **Redirect, don't refuse.** A query about a locked metro gets a short, helpful answer with only free info, e.g. "San Diego has 75 ranked deals this week, mostly tax-default. Unlock San Diego or the SoCal bundle to see them." This comes with an inline unlock card.
- The assistant never returns names, addresses or contact details for locked metros, even if asked indirectly ("the owner on Elm St"). The server enforces this: the assistant's data tools only query unlocked metros.
- Outreach tools (offer calculator with deal context, drafter, skip-trace) refuse to run against a lead in a locked metro and show the unlock card instead.
- Deal Alerts only match unlocked metros. A preference for a locked metro shows "paused, unlock to receive".

## Technical sketch (when approved)
1. **Data move:** stop publishing lead files to the public repo and public static path. The heartbeat writes to private storage instead. This is tied to the R2 migration that's on hold until after beta.
2. **Entitlements:** an `entitlements` table (user_id, metro_or_bundle, source: sub|credits, starts_at, expires_at).
3. **API:** `/api/leads?market=` and `/api/lead/:id` check entitlements on the server. Bundles expand to metros on the server.
4. **Identity (pick one):**
   - email magic link;
   - Stripe Customer Portal email as identity;
   - device-bound purchase token (weak; lost when storage is cleared).
   All but the last need a login of some kind, which breaks the current no-auth rule.
5. **Billing:** Stripe Checkout for subscriptions and credit packs; webhook writes to `entitlements`.
6. **Caching:** per-user responses must not be cached on the CDN (`Cache-Control: private`).

## Decisions needed from Deaven
1. Is it OK to drop or relax the no-auth rule for paid markets, and if so with which identity option?
2. Approve moving lead data off public GitHub and off public static paths.
3. Pricing model A, B or C, and actual prices.
4. Purchase-scoped vs location-scoped segregation (and any license or legal reason for the latter).
5. Does the current free public app stay free during beta, with gating starting after?
6. Open a Stripe account (Deaven's).
