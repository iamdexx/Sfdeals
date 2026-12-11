# Draft 3: Municipal / government lien scraper, Orange County

Status: **superseded by main — for record (one human gate open)** · Author: Competitive Intelligence agent · Drafted 2026-12-11 (fetches run 2026-12-11 ~11:08-11:22 UTC)
Target metro config: `sfdeals/metro/configs/orangeco_ca.json`


> **Reconciliation with `main` (checked 11:25 UTC, after this draft was written):** `main` moved to `2b4ea4f`. Commit `a45c985` added the engine features these drafts asked for: `"{since:N}"` rolling windows in any `where` (ArcGIS and Socrata), `"tag_only": true` and `"optional": true` on signal layers, and `"units_min"`/`"units_max"` per-signal unit filters. Where this draft says "needs a scorer change" for tag-only, a relative window or a units filter, **use those keys instead**. The SoQL `date_diff_d(... get_utc_date() ...)` clauses still work but `'{since:N}'` is the house style now.
> For this draft: if the 10-APN currency check fails or is not run, ship as `"tag_only": true`.


> **Status (updated 2026-12-11 12:15 UTC, checked against `main` at `a591be4`): superseded by main — for record (one human gate open).** Code Engineer review `review/liens-orange-county.review.md`: thumbs up, ship tag_only.
> - **Already on main:** OC TTC `TTC_Final` `Delinquent = 1` flag as `tax_delinquent` (`oc_ttc_delinquent_flag`, weight 30, tag_only + optional); the pay-bill link is stored for a person to click and nothing fetches taxbill.octreasurer.gov (commit `94abbd1`).
> - **Still open:** the manual 10-APN currency check by a person. Until someone confirms at least 8 of 10 show an unpaid prior-year balance, it stays tag_only and never hot alone. OC Recorder bulk access stays walled.
> The 11:25 UTC reconciliation notes below are kept for history.

## 0. Headline finding

The County's public Treasurer-Tax Collector map service carries a **`Delinquent` flag on 13,210 parcels** (of 988,643), with tax amount and a bill link. It is not used anywhere in the repo (grep for `TTC_Final` / `Secured_Property_Tax`: no hits). Today the OC metro's only tax signal is the June 2026 power-to-sell notice (184 entries, 56 usable). **Its as-of date is not published**, so it must be labelled as unverified until Code Engineer or Deaven confirms currency (§8).

Currency evidence gathered this run: of the 56 parcels in `data/pilot/orange/distress.json` (all on the June 2026 five-year power-to-sell notice), **30 carry `Delinquent = 1` today and 26 do not**. Consistent with a current-ish flag where some owners redeemed after June, but it does not prove the date.

## 1. Inventory

| Lien / lien-like record | Access | Status |
|---|---|---|
| **OC TTC secured property tax layer with `Delinquent` flag** (`ocgis.com/arcpub/rest/services/Treasurer_Tax_Collector/TTC_Final/FeatureServer/0`) | Free ArcGIS, verified | **New in this draft** |
| June 2026 notice of impending power to sell (PDF, octreasurer.gov/PublishedNotices) | Free | **Already live** (`oc_tax_notice`, weight 45) |
| `Treasurer_Tax_Collector/TTC_AuctionSites_2025/MapServer/0` "Auction List 05/25/2025" | Free, 72 rows | Stale (May 2025); **do not use** |
| `Treasurer_Tax_Collector/TTC_DelinquentParcels2020/MapServer/0` | Free | Stale (2020); **do not use** |
| Live tax bill (`taxbill.octreasurer.gov`) | CAPTCHA/session gate (documented in `docs/oc-pilot.md`) | **Do not automate.** Human verification link only. |
| OC Clerk-Recorder Grantor/Grantee index (ocrecorder.com links an "Online Grantor/Grantee Index Search") | A name-indexed web search exists; bulk/API access and its terms not verified; `cr.ocgov.com/recorderworks/` did not respond to a plain fetch this run | **Walled for automation**: needs permitted bulk access (likely paid/official). Deaven wall. |
| City nuisance-abatement / special-assessment liens (Anaheim, Santa Ana, etc.) | No public dataset found | Not available; CPRA route |

## 2. Source detail

| Item | Value |
|---|---|
| Service | `https://ocgis.com/arcpub/rest/services/Treasurer_Tax_Collector/TTC_Final/FeatureServer/0`, layer "Landbase.GIS.Secured_Property_Tax_Information"; service description "Treasurer Tax Collector Map to replace the GIS Cloud version of the application."; copyright "OCPW, OC Survey"; maxRecordCount 1000 |
| Fields (verified) | `OBJECTID, LegalLotID, AssessmentNo, Name, LegalStartDate, LotType, DocNum, MapNum, DocRefNo, DocRefDate, LegalDescr, SiteAddress, UseDqLanduse, apn, situs, ta, aiv, SupervisorialDistrict, ..., ViewPayBill, APN2, alv, tav, ..., ViewPayBill2, Delinquent` |
| Counts (verified) | `Delinquent=1`: 13,210; with `SiteAddress` not null: 11,063. Top `UseDqLanduse` codes among delinquent: 163 (7,174), 112 (2,227), null (2,118), 200 (586). Code meanings not verified. |
| `editingInfo` | none published (so no last-edit date) |

Request and real response:
```
GET .../TTC_Final/FeatureServer/0/query?where=Delinquent=1&outFields=AssessmentNo,apn,SiteAddress,ta,tav,aiv,alv,UseDqLanduse,ViewPayBill,Delinquent&returnGeometry=false&resultRecordCount=2&f=json
```
```jsonl
{"AssessmentNo":"071-255-15","apn":"07125515","APN2":null,"SiteAddress":"1180 N VENTURA ST","situs":null,"ta":14196.9,"tav":1217152.0,"aiv":509598.0,"alv":707554.0,"UseDqLanduse":"163","ViewPayBill":"https://taxbill.octreasurer.gov/secured/apn?apn=07125515","Delinquent":1}
{"AssessmentNo":"072-294-06","apn":"07229406","APN2":null,"SiteAddress":"2144 W CLOVER AVE","situs":null,"ta":2530.44,"tav":186691.0,"aiv":93230.0,"alv":93461.0,"UseDqLanduse":"163","ViewPayBill":"https://taxbill.octreasurer.gov/secured/apn?apn=07229406","Delinquent":1}
```
`AssessmentNo` is already in `ddd-ddd-dd` form, the same as the `orangeco_ca` parcel tag (`AssessmentNo` on the legal-lot layer); the 56-parcel cross-check above matched all 56 by this field. `ta` looks like the annual tax amount (not the delinquent balance); **unverified meaning**, so it is mapped as `tax_amount`, never shown as "owed".

## 3. Access terms

- No license or terms on the REST service or layer. The OC pilot's own source notes (`sfdeals/pilot/counties.json`) already record for the OC legal-lot layer: "Portal reports no license provided; review redistribution terms before external data distribution." Same applies here. **Unverified; Deaven/attorney question.**
- No published rate limit. maxRecordCount 1000 → `page` 1000 (the repo hit the same cap on other layers, see `sources-sanfranc_ca.md`).
- No key or account.

## 4. Fields: source → SF Deals

| Source field | SF Deals field |
|---|---|
| `AssessmentNo` | `tag` |
| `SiteAddress` | `addr` |
| `ta` | `tax_amount` |
| `UseDqLanduse` | `landuse_code` |
| `ViewPayBill` | `link` (human verification only) |

## 5. Parsing logic

1. Pagination: `stl.arcgis`, `page` 1000, `order` `OBJECTID`; 14 pages.
2. Filter: `Delinquent = 1`. No date field to window on.
3. Match: tag on `AssessmentNo`; the OC parcel pull fetches signal parcels by id, so non-absentee delinquent parcels are pulled too.
4. Dedupe: legal-lot layer → possibly several rows per APN; one signal per parcel in scoring.
5. Signal and weight: `tax_delinquent`, weight **30** (repo precedent `tax_delinquent` 30/35). Below the power-to-sell notice (45). A parcel on both gets 75, which is right: notice plus still flagged.
6. Label (honest about currency): `"flagged delinquent on the county tax map (date not published; verify the current bill)"`.
7. Use codes: do not filter on `UseDqLanduse` until the code list is verified; the parcel layer's `res_where` and the scorer's house test already drop lots and non-residential.

## 6. Row schema

| Field | Type | Example |
|---|---|---|
| `sig` | str | `tax_delinquent` |
| `weight` | int | 30 |
| `label` | str | `flagged delinquent on the county tax map (date not published; verify the current bill)` |
| `tag` | str | `071-255-15` |
| `addr` | str | `1180 N VENTURA ST` |
| `tax_amount` | float | 14196.9 |
| `landuse_code` | str | `163` |
| `link` | str | `https://taxbill.octreasurer.gov/secured/apn?apn=07125515` |

```json
{"sig":"tax_delinquent","weight":30,"label":"flagged delinquent on the county tax map (date not published; verify the current bill)","tag":"071-255-15","addr":"1180 N VENTURA ST","tax_amount":14196.9,"landuse_code":"163","link":"https://taxbill.octreasurer.gov/secured/apn?apn=07125515"}
```

## 7. Metro config entry (exact repo format)

```json
{
 "name": "tax_delinquent",
 "source": "oc_ttc_delinquent_flag",
 "weight": 30,
 "label": "flagged delinquent on the county tax map (date not published; verify the current bill)",
 "url": "https://ocgis.com/arcpub/rest/services/Treasurer_Tax_Collector/TTC_Final/FeatureServer/0",
 "where": "Delinquent = 1",
 "order": "OBJECTID",
 "page": 1000,
 "map": {"tag": "AssessmentNo", "addr": "SiteAddress", "tax_amount": "ta", "landuse_code": "UseDqLanduse", "link": "ViewPayBill"}
}
```
UI: `ui.sigs` already contains `"tax defaulted"`; add `"delinquent"`. Update `ui.prefc` to explain the flag and that it is not dated, and `ui.sources`.

**metros.py vs configs:** see README. Note this changes only the `orangeco_ca` metro, not the separate OC pilot pipeline (`sfdeals/pilot/`), whose distress list deliberately requires an official dated notice.

## 8. Test plan and acceptance criteria

- Unit: `signals.row()` on the sample → `tag == "071-255-15"`, `addr == "1180 N VENTURA ST"`, `link` present, no `owed` key.
- Live: `oc_ttc_delinquent_flag` between 10,000 and 16,000 rows; ≥ 95% tag match; guard baseline recorded.
- Regression: the 56 pilot parcels: the 30 flagged ones must carry both `taxsale` and `tax_delinquent`.
- **Gate before shipping:** someone (Deaven or Code Engineer, by hand in a browser, not automated) checks 10 random flagged APNs on taxbill.octreasurer.gov and confirms ≥ 8 show an unpaid prior-year balance. If not, drop the entry.

## Alignment with Code Engineer patterns (from the LAHD eviction review)

- APN: carried (`AssessmentNo`, already `ddd-ddd-dd`) → tag join.
- Relative window: n/a (a current-state flag, no date field).
- Units 1–4: n/a (no units field in OC parcel layer).
- Hot by itself: proposed yes, **only after** the 10-APN manual currency check passes; otherwise `tag_only`.
- Owner names: the layer's `Name` field is a lot/unit label (`'48'`, `'A'`), **not an owner name** (checked live).

## 9. Open questions and risks

1. **As-of date of the `Delinquent` flag is unknown.** Biggest risk; the manual 10-APN check above is the gate. Also worth asking OC TTC/OCPW GIS directly.
2. Meaning of `ta`, `tav`, `aiv`, `alv` and `UseDqLanduse` codes unverified.
3. No license text. Attorney/Deaven question.
4. Recorder lien index automation: walled (needs permitted bulk access; likely paid). Deaven wall.
5. The tax bill site's CAPTCHA must not be bypassed (already a repo rule).
