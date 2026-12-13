# Spec (PARKED): OpenHands agent tools for SF Deals

> **Updated Dec 13, 2026:** The "Credit metering" section below defers to [auth-and-token-billing.md](auth-and-token-billing.md): server-side metering of search and generation tokens, no free LLM usage in production beyond a policy Deaven sets, accounts behind a login wall. Browser-only credits do not satisfy it.

**Status:** PARKED. Do not build or deploy. Logged 2026-12-12 at Deaven's request.
**Blocker:** the droplet is unpaid. Nothing starts until Deaven clears the bill and gives the go-ahead.
**Scope guard:** no changes to the live app (`web/`) and no deploys tied to this spec.

## Idea
- Run [OpenHands](https://github.com/All-Hands-AI/OpenHands) on Deaven's paid droplet. OpenHands is MIT-licensed and model-agnostic, and it comes with a browser-use toolset.
- Power it with the Qwen API key already stored server-side, referenced only by the env var name `QWEN_API_KEY`.
- The key never goes in the repo, the client bundle or logs.
- The SF Deals app calls the droplet through a thin server route. The agent runs the tool chain and streams results back into the assistant panel.

## Tools

### 1. Parcel research (dossier)
- **Input:** a parcel (market and APN/AIN, or an address).
- **What it does:** pulls everything we hold or can fetch from permitted public sources: liens, permits, code cases, tax status and obituary matches. It then narrates the result in plain English: what's going on with this property and why it scored.
- **Output:** a dossier card with a narrative, a list of signals with dates and amounts, and source links.
- **Rules:** only free or permitted sources. Never get past captchas, bot checks or ToS walls. Obituary matches follow the guardrails in `docs/` and the obituary eval: high-confidence only, no cause of death, no obituary text, hedged "possible estate" wording.

### 2. Skip-trace executor (SkipReach)
- **Input:** an owner name and parcel, run on demand only.
- **What it does:** calls SkipReach and returns the owner's contact info as a structured card (phones with line type, emails, mailing address, confidence).
- **Needs:** a SkipReach account and API key (Deaven opens it; paid per hit).
- **Legal review before launch:** FCRA permissible-purpose terms, TCPA and DNC scrubbing before any calls or texts, state telemarketing rules and two-party-consent recording laws (CA). Results are cached per parcel so repeat views don't pay twice.

### 3. Comp analyzer
- **Input:** a subject parcel.
- **What it does:** geocodes nearby recent sales (radius and time window are configurable) and computes price per square foot for the comps against the subject property. It shows the median, the range and an implied ARV band.
- **Output:** a comp table, a small map and the ARV band. It can prefill the offer calculator.
- **Open question:** a free and permitted source for sales data per county. Recorder/assessor sales files vary; MLS data is not available.

### 4. Outreach drafter
- **Input:** a dossier from tool 1, plus contact info from tool 2 if present.
- **What it does:** drafts the first-call script and an opening letter tailored to the owner's situation.
- **Rules:** compliant and respectful. No pressure tactics, no claims about the owner's distress, death or finances beyond what is public and verified, and no mention of a sensitive signal (e.g. probate or obituary) in the first contact. The user reviews and edits the draft, and the tool never sends anything.
- **Note:** the standalone call script tool was removed from the UI on 2026-12-12. This tool is the agent-generated replacement, and it only appears if Deaven approves this spec.

### 5. Market pulse
- **Input:** none or a list of metros, run weekly.
- **What it does:** summarizes which distress signals are heating up across metros this week: week-over-week change in hot leads by signal, new sources coming online and notable clusters by ZIP.
- **Data:** our own `data/<market>/leads.json` and `status.json` history; no outside calls needed.
- **Output:** a digest card. It can also feed Deal Alerts.

## Credit metering
- **Shown before running.** Every tool call shows an estimate before it runs, e.g. "This will use about 30 credits", and the user confirms. A chained research run (tools 1, 3 and 4) may use about 20-50 credits.
- **Charged after running.** The actual cost is charged from the model's returned token usage, plus pass-through fees per call (e.g. a SkipReach hit), converted at 1 credit = 1¢ of list cost with a margin set by Deaven.
- **Shown in the panel.** Each result shows its actual cost, and the ledger keeps every charge.
- **Guards:** a per-run hard cap (stop and ask before going over the estimate by more than 25%), a per-user daily cap, a global daily spend cap on the droplet, and timeouts per tool.
- **Accounts:** credits are browser-only today (no login, per the no-auth rule). Paid tools like skip-trace need a real balance on the server and a payment flow. That needs Deaven's decision on accounts versus the no-auth rule, and a Stripe account he opens.

## Prerequisites (all Deaven's)
1. Pay the droplet bill and confirm its size and region.
2. Open a SkipReach account, if tool 2 is wanted.
3. Get a legal read on skip-trace use, outreach and the obituary signal.
4. Decide on accounts and payments for paid credits.
5. Confirm the Qwen spending limits (Free Quota Only, monthly cap).

## Rough build order once unblocked
1. Market pulse (no outside cost, only our data).
2. Parcel research.
3. Comp analyzer.
4. Outreach drafter.
5. Skip-trace.
