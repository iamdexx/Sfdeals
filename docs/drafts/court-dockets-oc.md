# Spec: Court dockets — Orange County Superior Court (civil, small claims, unlawful detainer)

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **BLOCKED.** The court's own terms forbid bots, data mining and harvesting; no bulk feed found. Draft written 2026-12-11.

## 1. Source and query example

- Civil case access: https://www.occourts.org/online-services/case-access (URL returns 200; portal behind it was not scraped). Probate has its own portal (see `probate-oc.md`).
- Terms: https://www.occourts.org/general-information/terms-and-conditions (updated 02/03/2020).
- Search is by case number or party name; no list-by-date/address endpoint was found. Query example (manual): name or case number entered in the portal form; no URL parameter form.

## 2. Fields (portal display; not machine-published)

Case number (text; format not verified this session), case title (text), case type (text), filing date (date), status, register of actions, hearings. No APN.

## 3. Parsing approach

HTML form scraping would be required. **Not done.** No APN/address join; party names cannot be joined to OC parcels (`orangeco_ca` has `no_owner: true`; owners appear only on OC tax-default notices). Needs a new adapter and a lawful source; neither exists.

## 4. Sample record

None (nothing retrievable within the rules).

## 5. Rate limits and access restrictions

- The court terms forbid data mining, web harvesting and bots. Captcha is used on the portal. **Not usable.**
- UD files masked 60 days under CCP 1161.2 (summary in `court-dockets-la-county.md`).
- Lawful bulk path: CRC 2.503(g) request for bulk calendar/register/index copies to the court's records unit. Not made; needs Deaven's approval.
- Another free OC source, the Clerk-Recorder grantor/grantee index (RecorderWorks), covers recorded judgments; see `civil-judgments-oc-la-recorder.md`.

## 6. SF Deals coverage

Metro `orangeco_ca` (config is on `main` as of `3d37742`; see `docs/oc-pilot.md`).

## 7. Signal name and suggested weight

`ud_judgment` weight 20; `civil_judgment` weight 10. Same caveats as LA.

## 8. Expected row schema and sample config

`{sig, weight, label, tag, addr, case, kind, date, status}`. Would need a `kind: "csv"` bulk index from the court. No config block can be given because no feed URL exists. OC's only address-keyed distress feed found so far is Anaheim code enforcement (already configured).

## Unverified

Exact case-number format; whether the OC small-claims calendar is published as a free PDF (not checked).
