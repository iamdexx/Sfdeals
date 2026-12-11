# Spec: Court dockets — Los Angeles County Superior Court (small claims, unlawful detainer, civil judgments)

> **Code Engineer: thumbs down for build. Kept as a record of what's blocked. Paid or legal decision for Deaven.**

Status: **BLOCKED for automated use.** Reasons: paid per-search, no list/bulk endpoint, UD masking, no owner names in our parcel data to search by anyway. Draft written 2026-12-11; portal facts read live that morning. The usable LA eviction-adjacent source is `eviction-notices-la-county.md`.

## 1. Source and query example

- Case Summary / civil access: https://www.lacourt.ca.gov/casesummary/v2web3/ (responds 200, no captcha on the landing page).
- Search is by **case number or party name**. There is no endpoint that lists new filings by date, case type or address. Query example (manual only): enter a name or case number on the page above; there is no URL query form.
- robots.txt: https://www.lacourt.ca.gov/robots.txt returned 404 (no rules published). That is not permission.
- Related: LASC Civil "Case Access"/"Online Case Summary" and the court's free calendar PDFs were not found as a machine-readable feed (unverified beyond the landing page).

## 2. Fields (as shown by the portal for a located case; names/types not machine-published)

Case number (text), case title (text, party names), case type (text), filing date (date), status (text), register of actions entries (date + text), hearing calendar (date, dept). No APN. Property address appears only inside UD case titles/filings and is masked for 60 days (see 5).

## 3. Parsing approach

- Would be HTML form scraping. **Not recommended and not done.** No pagination or address/APN join exists; party names cannot be joined because the LA County parcel layer has no owner names (`no_owner: true` in the `losangel_ca` config).
- Fits existing schema: no. Needs a new adapter and a lawful bulk data source first.
- The only lawful bulk route found: California Rules of Court 2.503(g) allows a court to distribute **bulk copies of calendars, registers of actions and indexes**. That requires a written request to the court (not made; contacting anyone is outside this task and needs Deaven's approval, and the court may charge or refuse).

## 4. Sample record

None. I did not run a paid search, and the landing page shows no sample data. I will not invent one.

## 5. Rate limits and access restrictions

- Name search costs **$4.75 per search** and needs a credit card; documents $1.00 per page for pages 1–5 and $0.40 per page after, capped at $40 per document. Payment is required, so this is **not usable** under the no-spend rule.
- **Unlawful detainer masking, CCP 1161.2:** UD files are masked for the first 60 days after filing. After that they open to the public only if the landlord won judgment against all defendants (within 60 days, or after trial). They stay masked if a defendant prevails or a default is set aside. The clerk can release UD files earlier to parties, to someone who supplies plaintiff, defendant and premises address, to residents, or by court order. So even a lawful list would be incomplete by design, and would lag 60 days.
- CRC 2.503: remote access to indexes/registers/calendars is required "where feasible"; other records are case-by-case; family, juvenile, guardianship/conservatorship, mental health and criminal proceedings are barred from remote access (subd. c). Bulk distribution only for calendars, registers and indexes (subd. g). CRC 2.519 prohibits selling attorney-access records.
- Terms of use for the portal were not found as a separate automation clause for LA; OC and San Diego courts explicitly ban bots (see sibling specs). Treat LASC the same until the court says otherwise.

## 6. SF Deals coverage

Metro `losangel_ca` (config is on `main`, `bfe5774`). No court signal exists or is feasible today.

## 7. Signal name and suggested weight

If a lawful judgment-for-possession index ever becomes available: `ud_judgment` (landlord won possession, 60+ days old), weight 20. Small-claims and civil judgments against owners: `civil_judgment`, weight 10 (weak; amounts are small). Both need owner names or addresses; LA parcels have neither today.

## 8. Expected row schema and sample config

If a bulk register-of-actions index were granted: `{sig, weight, label, tag(apn or ""), addr, case, kind(UD|SC|CV), date(filing), status}`. It would arrive as CSV, so it needs a `kind: "csv"` signal. The existing `csv` reader (`signals.py`) joins by address columns (`join.addr`) and `filter`, so the config could look like the block below. **This block is a placeholder: no such URL exists.**

    {"name": "ud_judgment", "kind": "csv", "weight": 20, "addr_only": true,
     "label": "unlawful detainer judgment for possession (LASC)",
     "url": "<court-provided bulk index URL, not available>",
     "filter": {"case_type": ["UD"], "outcome": ["Judgment for plaintiff"]},
     "join": {"addr": ["street_number", "street_name", "suffix"]},
     "map": {"addr": "_addr", "case": "case_number", "date": "filing_date"}}

## Unverified

Whether LASC publishes any free index download; whether a case-number-only lookup is free (landing page only); LASC terms wording on bots.
