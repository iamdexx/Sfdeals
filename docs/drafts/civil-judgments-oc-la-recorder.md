# Spec: Civil judgments via county recorder (abstracts of judgment, lis pendens, probate letters) — Orange and Los Angeles

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **OC: NOT USABLE YET (terms unknown, name-keyed, no bulk). LA: BLOCKED (no internet access at all).** Draft 2026-12-11.

Background: a civil money judgment becomes a lien on a debtor's California real property when an *abstract of judgment* is recorded in the county. The recorder's index is therefore the practical "civil judgments" source. It is indexed by **name** (grantor/grantee), not by APN.

## 1. Sources and query examples

### Orange County — RecorderWorks (checked live 2026-12-11)
- https://cr.occlerkrecorder.gov/RecorderWorksInternet/ (200, about 440 KB HTML; alias https://cr.ocgov.com/recorderworks/ timed out for me).
- Tabs: Name, Document Number, Document Type, Map, Recording Date. The page says the Grantor/Grantee index covers property documents recorded since **1982**; "Documents may be viewed free of charge or copied at a cost of $1.00 per page" at a branch or by mail.
- Document type list on the page includes `JUDGMENT`, `LIS PENDENS`, `NT LIS PENDENS`, `LETTERS ADMN`, `LETTERS REP`, `LTRS TESTMTRY`, `NT DEATH/TR CTF`, `NOTICE OF LEVY`, `FED TAX LIEN`, `LIEN STATE`, `MECHANICS LIEN`, `NOTICE DEFAULT`, `NT TRUSTEE SALE` (as spelled on the portal; some are lien types that belong to Competitive Intelligence's scope).
- Query example: manual only (Document Type + Recording Date range tab). I did not submit any search, so I cannot confirm that a type+date-range listing returns results without a name.
- robots.txt: https://cr.occlerkrecorder.gov/robots.txt returned 404. No terms-of-use link was found on the page. No API, bulk file or captcha marker found in the HTML.

### Los Angeles County — Registrar-Recorder/County Clerk
- https://www.lavote.gov/home/recorder/real-estate-records/viewing-real-estate-records/view-real-estate-records states: "This office does not provide online access to our real estate records or indexes via the internet" (citing Gov. Code 6254.21). Records are viewed in person by appointment at Norwalk. A third-party portal reported by a search summary charges $0.50 per name per year (unverified; not opened). **BLOCKED.**

## 2. Fields (OC, as the portal presents them; names/types not machine-published)

Document number (text), document type (text code), recording date (date), grantor/grantee names (text), page count; the document image is a separate view. No APN field on the index page I read (unverified for image/detail pages).

## 3. Parsing approach

HTML form flow (RecorderWorks is a .NET page). **Not tested, not recommended** until terms are confirmed. Joining is by debtor name to owner name; OC parcels have no owner names (`no_owner: true`), so there is no join. An abstract of judgment image shows debtor address, which would need OCR or reading. Fits existing config: no. New adapter plus a name source needed.

## 4. Sample record

None. I did not run a search on a name or type listing.

## 5. Restrictions

OC: free to view; no ToS found; no account; no captcha seen on the home page; no bulk/API. Gov. Code recorder rules and the county's disclaimer were not found. Pacing and polite use would be mandatory; but the join problem makes this low value. LA: no internet access. Judgments against *owners* are weak signals; amounts are often small.

## 6. SF Deals coverage

`orangeco_ca`, `losangel_ca` (no feed for LA).

## 7. Signal and weight

`civil_judgment` (recorded abstract of judgment against the owner) suggested 10; `probate_letters` (letters of administration/testamentary recorded) suggested 25. Not buildable until a join to owner names exists.

## 8. Row schema and config

`{sig, weight, label, tag:"", addr:"", doc_no, doc_type, date, party_name_hash}` — needs name-to-parcel resolution (a new "owner roll" source). No config block; no feed URL.

## Unverified

RecorderWorks terms of use and whether automated queries are tolerated (needs a human read or a question to the Clerk-Recorder, which I will not send); whether Document Type + date range works without a name; whether details expose APN.
