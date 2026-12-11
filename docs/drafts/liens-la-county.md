# Draft 3: Municipal / government lien scraper, Los Angeles County

Status: **superseded by main — for record** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (fetches run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/losangel_ca.json`


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> **Partly superseded:** `main` now has `abatement_lien` (30) and `weed_declared` (8, tag-only) from the LA County TTC **`Liens Secured Tax Roll`** direct-assessment layer (commit `70d12b9`), which covers City of LA B&S nuisance abatement and County abatement charges on the tax bill. My inventory row saying city nuisance/special-assessment liens are "not available" is **wrong; that layer is the source**. What this draft still adds: the LAHD 2026 foreclosure registry (`5nzp-isg9`) as `foreclosure_registry`, with `"units_max": 4` recommended, and the Recorder wall documentation.


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record.** Code Engineer review `review/liens-la-county.review.md`: thumbs up for the LAHD foreclosure registry only; thumbs down on the UI part (UI paused).
> - **Already on main:** LAHD 2026 foreclosure registry `5nzp-isg9` as `foreclosure_registry` (weight 30, optional, `units_max: 4`), with a catalog lookup for the yearly dataset-id rollover and its test (commit `c3e9958`); LA County TTC direct-assessment liens as `abatement_lien` (30) and `weed_declared` (8, tag_only) (`70d12b9`).
> - **Still new / not built:** nothing buildable. The LA County Recorder lien index stays walled (no online index; in person or paid copies), and recorder/lien-index spending is a Deaven decision.
> The 11:25 UTC reconciliation notes below are kept for history.

## 0. Inventory: what is free, what is already in, what is walled

| Lien / lien-like record | Access | Status in SF Deals |
|---|---|---|
| LA County Treasurer-Tax Collector **secured defaulted tax roll** (`.../Secured%20Defaulted%20Tax%20Roll/FeatureServer/0`) | Free ArcGIS, verified live: 64,843 rows for the repo's `where` | **Already live** as `taxdefault` (35) |
| TTC **2026A / 2026C tax-sale** parcel layers | Free ArcGIS | **Already live** as `taxsale` (45) |
| **LAHD 2026 Registered Foreclosure Properties** (City of LA), Socrata `5nzp-isg9` | Free Socrata, verified | **New in this draft** (`foreclosure_registry`) |
| City of LA nuisance-abatement / code-enforcement fee liens and special assessments placed on the tax roll | No public dataset found (data.lacity.org catalog searched for "lien", "nuisance", "special assessment": nothing relevant) | **Not available.** CPRA request is the human route. |
| LA County Registrar-Recorder lien index (abstracts of judgment, mechanics' liens, city/county liens, notices of default, IRS/state tax liens) | **No online index.** The Recorder states: "This office does not provide online access to our real estate records or indexes via the internet" (https://www.lavote.gov/home/recorder/real-estate-records/viewing-real-estate-records/view-real-estate-records). Index search is in person at Norwalk by appointment; copies are paid through LexisNexis (https://www.lavote.gov/home/records/real-estate-records/real-estate-records-request/online-request). | **Walled: paid / in-person / official access only. Deaven wall (spend + account).** Third-party NETR Online exists but is not the official index and was not evaluated. |

So the only new free, automatable lien-adjacent source for LA this run is the LAHD foreclosure registry. It is not a government lien strictly speaking; it is a **city registry of properties in lender foreclosure** (lender-registered after default/foreclosure), the same signal type as Miami's existing `foreclosure_registry` (weight 30).

## 1. Source

| Item | Value | Verified |
|---|---|---|
| Dataset | **LAHD Property Look-Up for 2026 Registered Foreclosure Properties**, Socrata id `5nzp-isg9`. Description: "2026 Foreclosure Properties registered with the LAHD from January 1, 2026 through December 31, 2026." | Yes |
| Endpoint | `https://data.lacity.org/resource/5nzp-isg9.json` | Yes: 2,761 rows. Single Family 2,084 · Multi-Family 568 · Vacant Residential 67 · Non-Residential 42. `registered_date` 2026-01-02 to **2026-09-30** (about a 10-week publication lag); `rowsUpdatedAt` 2026-10-26. |
| Columns | `apn, registered_date, property_type, propertyaddress, propertycity, propertystate, propertyzip, councildistrict, lender, lendercontact, lendercontactphone, propertymanagement, propertymanagementcontact, propertymanagementaddress, propertymgmtcontactphone, property_map` | Yes |
| Prior years | Not checked; catalog search showed only the 2026 set this run | Unverified |

Request and real response (trimmed; the lender and property-manager contact fields exist but are not extracted):
```
GET https://data.lacity.org/resource/5nzp-isg9.json?$limit=1
```
```json
[{"apn":"2010007002","registered_date":"2026-01-27T00:00:00.000","property_type":"Single Family",
  "propertyaddress":"8730 N FARRALONE AVE","propertycity":"LOS ANGELES","propertystate":"CA","propertyzip":"91304",
  "councildistrict":"12","lender":"Select Portfolio Servicing"}]
```
`apn` is the 10-digit AIN, same format as the parcel layer's `AIN` → direct tag match.

## 2. Access terms

- Dataset metadata has **no license** (`license: None`, `attribution: None`). Unlike the 311 (CC0) and LADBS permit (CC BY 4.0) sets, reuse terms are **unverified**. Same Tyler/Socrata terms conflict as the 311 draft. Attorney/Deaven question.
- Socrata anonymous throttling; no key.
- Contact fields: `lendercontactphone`, `propertymgmtcontactphone` and names are published but **must not be stored or shown**. They are servicer and manager contacts, not the owner, and calling them is not the product.

## 3. Fields: source → SF Deals

| Source field | SF Deals field |
|---|---|
| `apn` | `tag` |
| `propertyaddress` | `addr` |
| `propertyzip` | `zip` |
| `registered_date` | `since` |
| `property_type` | `kind` |
| `lender` | `lender` (servicer name only; useful to the user for a short-sale conversation) |

## 4. Parsing logic

1. Pagination: `socrata()`, `$order=apn`, page 5000 (one page today).
2. Window: the dataset is calendar-year scoped (2026 only). On Jan 1 a 2027 id will appear; same rollover handling as the 311 draft (catalog query + test).
3. Filter: `property_type IN ('Single Family','Multi-Family','Vacant Residential')`.
4. Match: AIN tag; LA parcels are fetched by id for signal parcels, so these parcels get pulled automatically.
5. Dedupe: one per parcel.
6. Signal and weight: `foreclosure_registry`, weight **30**, label `"registered by the lender with the city foreclosure registry (2026)"`. Same as Miami's `foreclosure_registry` 30. Add `foreclosure_registry` to `score.KEEP`? `KEEP = ("taxsale","trustee","recorder","preforeclosure")` keeps those leads past the 2,500 hot cap; Code Engineer's call.
7. Note for the label and UI: a registered property may already be **bank-owned (REO)**, in which case the "owner" is the lender and `GOVBANK` filtering may drop it (the parcel layer has no owner names in LA, so it will not). Card copy should say "check whether the bank already owns it."

## 5. Row schema

| Field | Type | Example |
|---|---|---|
| `sig` | str | `foreclosure_registry` |
| `weight` | int | 30 |
| `label` | str | `registered by the lender with the city foreclosure registry (2026)` |
| `tag` | str | `2010007002` |
| `addr` | str | `8730 N FARRALONE AVE` |
| `zip` | str | `91304` |
| `since` | str | `2026-01-27T00:00:00.000` |
| `kind` | str | `Single Family` |
| `lender` | str | `Select Portfolio Servicing` |

```json
{"sig":"foreclosure_registry","weight":30,"label":"registered by the lender with the city foreclosure registry (2026)","tag":"2010007002","addr":"8730 N FARRALONE AVE","zip":"91304","since":"2026-01-27T00:00:00.000","kind":"Single Family","lender":"Select Portfolio Servicing"}
```

## 6. Metro config entry (exact repo format)

```json
{
 "name": "foreclosure_registry",
 "source": "lahd_foreclosure_2026",
 "kind": "socrata",
 "weight": 30,
 "label": "registered by the lender with the city foreclosure registry (2026)",
 "url": "https://data.lacity.org/resource/5nzp-isg9.json",
 "where": "property_type IN ('Single Family','Multi-Family','Vacant Residential')",
 "order": "apn",
 "map": {"tag": "apn", "addr": "propertyaddress", "zip": "propertyzip", "since": "registered_date", "kind": "property_type", "lender": "lender"}
}
```
UI: add `"foreclosure registry"` to `ui.sigs`; extend `ui.prefc`, `ui.sources`.
Existing `taxdefault` / `taxsale` entries: no change.

**metros.py vs configs:** see README.

## 7. Test plan and acceptance criteria

- Unit: `signals.row()` on the sample → `tag == "2010007002"`, `addr == "8730 N FARRALONE AVE"`, and the output dict contains no key holding a phone number (assert no value matches `\d{3}-\d{3}-\d{4}`).
- Live: `lahd_foreclosure_2026` ≈ 2,700 rows; ≥ 95% AIN match; no guard trip.
- Acceptance: card shows "foreclosure registry · registered <date> · servicer <name>"; no contact fields anywhere in `leads.json`.

## 7b. Alignment with Code Engineer patterns

- Relative window: not needed; the dataset is calendar-year scoped.
- APN: carried (`apn` = 10-digit AIN), tag join; `addr` can be dropped from `map` if tag-only rows are preferred.
- Units 1–4: `property_type` already excludes non-residential; Multi-Family includes 5+ unit buildings, so apply the per-signal units filter once it exists.
- Hot by itself: yes (lender-registered default is an official record).

## 8. Open questions and risks

1. Dataset license missing. Attorney/Deaven question.
2. ~10-week lag (latest record 2026-09-30); some properties will have sold at trustee sale already.
3. LA County Recorder lien index: walled (no online index; paid copies). Any recorder-based lien layer needs Deaven to approve spend and an account with a licensed data vendor.
4. City nuisance/special-assessment liens: no public data. A CPRA request to LADBS/LAHD/Bureau of Street Services for a lien export is possible; Deaven would send it.
5. Attorney question (not a conclusion): any rules on contacting owners identified from a foreclosure registry (California foreclosure-consultant and equity-purchaser statutes) before outreach copy uses this signal.
