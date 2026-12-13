# Spec: Auth wall and token-based billing (final product)

**Status:** HARD REQUIREMENT for the final product, confirmed by Deaven on Dec 13, 2026. Documentation only. Nothing here is built or deployed.
**Scope guard:** the live app stays public with no authentication, under Deaven's earlier zero-auth rule, until Deaven approves building this. This spec changes no app code, copy or behavior.

## 1. Requirement (HARD REQUIREMENT, Dec 13, 2026)

Deaven confirmed the direction for the final product:

1. **The final product sits fully behind a login and sign-up wall.** Every user is a signed-in account.
2. **Usage is token-based.** Searches cost tokens, and AI output tokens are charged.
3. **No free LLM token usage in production**, beyond whatever free policy Deaven explicitly sets. If Deaven sets no free policy, there is no free LLM usage.
4. **Both search and generation tokens are metered on the server**, from provider-reported usage. The browser never holds or deducts the balance.
5. **Billing is per use or per plan.** Which one, and the numbers, are Deaven's decision (section 6).

## 2. What replaces what

| Today | Why it does not satisfy the requirement | Replaced by |
|---|---|---|
| 100 free credits, browser-only, in `web/lib/local.ts` (`sfd_credits`), spent only by Deal Alerts in `web/lib/alerts.ts` (1 credit per alerted deal, max 10 per run) | Lives in localStorage, so clearing the browser or switching device resets it. No server check. No LLM or search metering. "100 free" is not a policy Deaven has set for LLM use. | Server-side token ledger per account; any free allowance only as Deaven sets it. |
| Branch meter `feat/ai-enrichment` (`lib/credits.js`) | Client-side localStorage counter of actions (dossier views, narratives), 50/month soft limit, `allow()` always true, never blocks, not loaded by the page. | Server-side meter that blocks when the balance is insufficient. |
| Branch meter `feat/agent-handoff` (`lib/credits.js`, `agent.js`) | Client-side; flat 1/2/3 credits per question, not tokens; `meter.charge()` runs in the browser after the answer; "past the 50 free credits... Nothing is blocked." The planned `POST /api/agent` has no credit check, only an IP rate limit. | Server route that pre-checks the balance and charges provider-reported tokens. |
| Deleted `/api/assistant` route (removed in `fe06445`, Dec 12, 2026) | Trusted a `balance` sent by the browser (anyone could send a positive number); the browser did the deduction; rate-limit and daily-cap counters were in instance memory; priced at 1 credit = 1¢ of list cost with no margin. | Same route pattern only if rebuilt with server-held balances, shared-storage limits and Deaven's margin. |
| `feat/billing` (branch only; `docs/billing.md` is not on main) | Zero-auth edition: meter math "nothing enforces it", `canUse()` always true, user store and entitlements removed. | Accounts, entitlements and a server ledger. |

Copy that conflicts once a model is connected should be reviewed at build time (not changed by this spec): the nav tooltip "Free AI credits" (`web/components/Nav.tsx`), and the homepage pitch "The AI that finds off-market deals..." next to "Free. No sign-up." (`web/lib/pitch.ts`).

## 3. Metering rules (server side)

1. **Authenticated request.** Every metered call (search or generation) runs on the server for a signed-in account. Anonymous calls are refused.
2. **Pre-check the balance.** Before any paid work or model call, the server checks the account's balance (or plan allowance) and refuses with a clear "out of tokens" response if it cannot cover the request. Optionally reserve an estimated amount first so concurrent requests cannot overspend.
3. **Charge actual usage.** After the work, charge from provider-reported usage (input and output token counts returned by the model provider) and the server's own record of the search work done, converted at Deaven's price and margin. Estimates shown in the UI are display only.
4. **Server-only ledger.** Balances and every charge live in a server database as an append-only ledger (account, time, request id, action, input tokens, output tokens, tokens charged, balance after). The browser may display the balance the server returns; it never stores, computes or deducts it.
5. **Idempotency.** Each request carries a unique request id. A retry, double-click or network replay with the same id is charged once. Failed calls (provider error, timeout, guard rejection) follow a refund rule to be set by CEO Advisor; nothing is charged twice.
6. **Caps.** Per-request limits (input size, max output tokens), per-account limits (rate and daily spend), a global daily spend cap on our side, and a hard spend cap on the model provider key set in the provider console.
7. **Shared-storage limits.** Rate limits and spend caps live in shared storage, not in instance memory, because serverless instances do not share memory and restart.
8. **Secrets.** The model key stays server-side only, never in the repo, client bundle or logs.

## 4. Search tokens vs generation tokens (PROPOSED, Deaven decides)

These definitions are proposals only. What counts, and what each costs, is Deaven's decision.

- **Generation tokens (proposed):** tokens the model provider reports for an AI answer: input (prompt) tokens sent to the model and output (completion) tokens generated by it. Charged from the provider's reported usage.
- **Search tokens (proposed):** a charge for a search or data lookup the user runs (for example a plain-English or filtered search over market data), counted by the server per search, or from model tokens if the search itself uses a model to interpret the query. Whether a search that uses no model is charged in "tokens", and at what rate, is open.
- **Open:** whether Deal Alerts runs, dossier views, tool runs (offer calculator, buyers list) or exports count as searches, generations or neither.

## 5. Migration note

- The current live app (sfdeals.vercel.app) is still no-auth and fully public, under Deaven's earlier zero-auth rule. It stays that way until Deaven approves building this.
- The current 100-credit browser wallet and Deal Alerts behavior stay as they are until that approval. They are a preview, not billing.
- Moving to the end state also means deciding what happens to public data: lead files are public in the repo and served at `/data/...` today, so a login wall on the UI would not stop direct downloads (see `market-access-unlocks.md`, "Blunt reality check").
- No external accounts are opened and no money is spent to prepare this. Any auth provider, payment processor or database account is Deaven's to open.

## 6. Open decisions

| # | Decision | Owner |
|---|---|---|
| 1 | Server-side metering design and the ledger (schema, reservations, refund rule for failed calls, idempotency) | CEO Advisor (architecture) |
| 2 | Auth and identity provider (login and sign-up) | CEO Advisor (architecture); account opening by Deaven |
| 3 | Payment processor | CEO Advisor (architecture); account opening by Deaven |
| 4 | Database for balances and usage | CEO Advisor (architecture); any paid tier by Deaven |
| 5 | Where to host metered routes and how to move data off public paths | CEO Advisor (architecture) |
| 6 | Price per token or credit, and what one token/credit equals | Deaven (business) |
| 7 | Margin over provider cost | Deaven (business) |
| 8 | Plans: per use vs per plan, plan tiers and included allowances | Deaven (business) |
| 9 | Any free allowance, and whether it covers LLM usage at all | Deaven (business) |
| 10 | Spend caps (provider key, global daily, per account) | Deaven (business) |
| 11 | Definitions of a search token and a generation token (section 4) | Deaven (business) |
| 12 | Legal review of pricing, terms and data use | Deaven (business/legal) |
| 13 | When to approve building this and switch the live app off no-auth | Deaven |
| 14 | Price of an additional market add-on, and whether it is per market per month or one-time (section 8) | Deaven (business) |
| 15 | Where market entitlements are stored and how the server enforces them (section 8) | CEO Advisor (architecture) |

No prices are proposed here. All numbers are placeholders until Deaven sets them: price per token = [TBD], margin = [TBD], plan prices = [TBD], free allowance = [TBD, default none for LLM].

## 7. Risks (from the Dec 13, 2026 billing audit)

- **Bypassable balances.** Any design where the browser holds or reports the balance can be reset or faked (localStorage clearing; the deleted route trusted a client-sent balance).
- **Unmetered routes.** A server route that calls a model without a server-side balance check leaks LLM spend; anyone can call an API route directly. The planned `/api/agent` on `feat/agent-handoff` has no credit check.
- **Free-AI copy.** "Free AI credits" in the nav tooltip and "The AI that finds..." beside "Free. No sign-up." could read as a promise of free AI once a model is connected.
- **Branch meters never block** and count actions, not tokens, so they cannot enforce payment.
- **In-memory limits** on serverless functions reset between instances and do not cap spend reliably.
- **Public data.** Lead data is public in the repo and at `/data/...`; a login wall alone does not protect it.
- **Our own LLM spend.** The enrichment pipeline on `feat/ai-enrichment` can call an LLM per lead in the heartbeat if its env opts in; that is our cost and needs its own budget and cap.
- **Accounts and cost.** Auth, payment and database providers need accounts and may cost money; none exist today.

## 8. Market access model (confirmed Dec 13, 2026)

Deaven confirmed how markets are sold in the final product:

1. **One market is included at sign-up.** Each new account gets exactly one market included: the user's home or work area, chosen at sign-up.
2. **Every additional market is a paid add-on line item** on the account (the "portfolio" add-on). The free tier shows only the included market's deals; all other markets sit behind the add-on.
3. **Enforcement must be server-side, behind auth.** The server decides which markets an account may read, using the signed-in account's entitlements. A hidden or disabled button, a localStorage flag, or a client-side check is not enforcement. Market lists and deal data for a market the account has not bought must not be returned to that account. Because lead data is public today (section 7, "Public data"), this also means moving market data off public paths when the build is approved.
4. **Pricing is TBD by Deaven** (decision 14). No price appears in the app or in copy until he sets one.
5. **Changing the included market** (for example after a move) is a product rule Deaven still has to set: how often, and whether it is free.

**What the live app does today (browser-only preview, no enforcement).** Under the zero-auth rule that stands until Deaven approves this build, the Deals tab only previews the model. It hides, blurs and locks nothing:

- The first market a visitor picks is saved in this browser as their "included market" (`web/lib/portfolio.ts`, localStorage `sfd_included_market`) and is labelled "Your included market". They can change it.
- Opening any other market still shows every deal, with a note that additional markets are a paid add-on in the full product, coming soon, and an inline "Add <market> to your portfolio?" prompt with "Notify me" and "Not now" (localStorage `sfd_addon_interest` and `sfd_addon_dismissed`). It shows no price, takes no payment and needs no login. "Notify me" only records interest on that device; nothing is sent anywhere.
- None of these keys is an entitlement. They must be ignored by the server build and replaced by server-held entitlements.

**Escalations.**

- **CEO Advisor (architecture):** where market entitlements live (an account-level table in the same database as the token ledger, or the payment processor's subscription items), how the server checks them on every read, how a purchase or cancellation of an add-on propagates (webhook, then entitlement row), how the included market is set and changed, and how public data paths are closed for markets an account does not own.
- **Deaven (business):** the add-on price and billing period (per market per month or one-time), whether any free trial of an extra market exists, the rule for changing the included market, and whether "home or work area" means one city or a wider metro.
