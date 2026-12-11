# Spec: Court dockets — other California counties (San Diego, Riverside, San Bernardino, Sacramento)

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **ALL BLOCKED** for automated, free, no-account use. Draft written 2026-12-11; each portal's landing page and terms were read that morning. Per-county sections below; split into separate files later if one becomes usable.

Common law: CCP 1161.2 (UD masked 60 days, opens only on landlord win) and CRC 2.503 (bulk index copies only by court distribution, subd. g). Summaries in `court-dockets-la-county.md`.

| County | Portal | Free? | Account / captcha | Automation terms | Verdict |
|---|---|---|---|---|---|
| San Diego | https://courtindex.sdcourt.ca.gov/CISPublic/enter (Court Index) | Yes, free | no account | Terms https://www.sdcourt.ca.gov/sdcourt/termsofuse **ban bots and data mining** | BLOCKED (terms). Metro `sandiego_ca` exists. |
| Riverside | https://epublic-access.riverside.courts.ca.gov | Name searches cost credits | **Account required** | not reviewed in full | BLOCKED (account + fees). Metro `riversid_ca` exists. |
| San Bernardino | https://cap.sb-court.org | Case-number search free and anonymous | Name/business search needs a login; **reCAPTCHA** for guests; documents $0.50/page; UD search needs plaintiff, defendant and full address | not reviewed in full | BLOCKED (captcha, login). |
| Sacramento | https://services.saccourt.ca.gov/publiccaseaccess (new portal on prod-portal-sacramento-ca.journaltech.com) | Free | **Account required**; UD search needs plaintiff, defendant and address; robots.txt returned 403 | not reviewed | BLOCKED (account). Metro `sacramen_ca` exists. |

## Per-spec elements common to all four

1. Source/query: manual name or case-number search through each form; none has a list-by-date, list-by-address or download endpoint (not found). San Diego case numbers look like `37-YYYY-########-CC-TT-LLL`; its index also lists probate from 1974 and registers of actions from 2008.
2. Fields (display only): case number, title (party names), case type, filing date, status, register of actions. No APN.
3. Parsing: HTML forms; no pagination or APN join. Fits existing config: no. Needs new adapter plus lawful access first.
4. Sample record: none retrievable under the rules (no account, no payment, no bot access).
5. Restrictions: as in the table. San Diego's free index is the only truly free one, and its terms forbid exactly the automation we would need.
6. Coverage: SF Deals metros `sandiego_ca`, `riversid_ca`, `sacramen_ca` have configs (Sacramento's parcel layer was found silently broken in the source-health audit); San Bernardino has a config on `main` (`sanberna_ca`, `e23dc78`).
7. Signals and weights if ever lawfully fed: `ud_judgment` 20, `civil_judgment` 10 (see LA spec).
8. Row schema: `{sig, weight, label, tag, addr, case, kind, date, status}`; config would be `kind: "csv"` with an address join. No config block can be offered because there is no feed URL.

## Unverified

Terms text for Riverside, San Bernardino and Sacramento court portals regarding bots (blocked earlier by account/captcha anyway); whether any of these courts offers bulk index copies on request (CRC 2.503(g)).
