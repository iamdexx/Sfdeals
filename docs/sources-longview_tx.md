# East Texas (longview_tx): Gregg, Upshur, Harrison, Rusk counties (Smith County not loaded yet)

Checked 2026-12-17. Config: `sfdeals/metro/configs/longview_tx.json`. Test: `tests/test_longview.py`.

## Parcels

| County | Layer | Rows | Notes |
| --- | --- | --- | --- |
| Gregg (Longview, Kilgore, Gladewater) | `services7.arcgis.com/GGLRLGImTaR7VQAH/arcgis/rest/services/GreggCADWebService/FeatureServer/0` (ArcGIS Online item 4068a57aa2eb46d0a2f74dc656193245, owner `bis_greggcad`, the CAD's vendor BIS Consultants) | 76,369 total; 20,986 match the pull filter, 15,283 unique prop ids | Owner, mailing address, market value, deed date, prop_id. No state class, year built or living area. Edited daily (last edit 2026-12-14). Page size 2000, offset paging, order `ObjectID_1`. |
| Upshur (Gilmer) | `services5.arcgis.com/uTQe835Qm04W5Cjr/.../UpshurCADWebService/FeatureServer/0` (item ce76cbca3aed4543979d9163a485fb30, owner `bis_upshurcad`) | 29,210 total; 5,533 match | Same BIS schema. `situs_zip` is empty. Street carries a side-of-town code (`W/SID`), stripped with `addr_strip`. |
| Harrison (Marshall) | `services5.arcgis.com/9EzFuq4pvjRgSIO3/.../HarrisonCADWebService/FeatureServer/0` (item 937393740807498cbe461a8549e93196, owner `bis_harrisoncad`) | 51,452 total; 10,172 match | Same BIS schema, but the mailing street is in `addr_line1` and `situs_zip` is malformed (`075670`), so zip is not mapped. Street ends with a city code (`MAR`, `HALL`, `LGVW`...), stripped. |
| Rusk (Henderson) | `gisdata.pandai.com/pamaps03/rest/services/Rusk/RuskCADPublic/MapServer/0` (Pritchard & Abbott, linked from ruskcad.org's Interactive Map page) | 38,317 total; 3,991 match | Owner, mailing address, state category code (A1/A2 used), account number. **Market_Value is empty on every row**, so Rusk leads never pass the value floor and never go hot (absentee and estate tags only). |
| Smith (Tyler) | none usable | | See gaps. |

Tags: Gregg uses the numeric CAD `prop_id` (the Longview lien layers key on it). Upshur and Harrison prop_ids are numeric too and would collide, so they use the CAD `geo_id` (rows without one are filtered out server side). Rusk uses its dashed account number.

Filter: improved (`imprv_val > 0`), 20 acres or less (`legal_acreage` is null on most Gregg rows, so null passes), a street number, and absentee (mailing street does not start with the situs number, or mailed out of state) or an estate/heirs owner name. The residential part is also `res_where` for the by-id backfill. There is no land-use code on the BIS layers, so a few commercial buildings can get through; the $40k value floor and the estate/lien signals keep the hot list to houses in practice. About 2.8% of absentee rows have the same house number in the mailing street (spelling differences such as `PEOPLES RD` / `PEOPLE RD`), so a few owner-occupied homes show as absentee.

## Signals

| Name | Weight | Source | Rows (2026-12-17) | Notes |
| --- | --- | --- | --- | --- |
| `lien` (enforcement family) | 30 | City of Longview `services2.arcgis.com/L4ywDaHbEfVZyfpl/ArcGIS/rest/services/Parcels_With_Liens/FeatureServer/27` (item 0ea3606668ef4e33b3210d366b90e9e8) | 1,579 (1,245 unique prop ids), 395 on parcels that pass the filter | City liens for mowing, clean-up and demolition it paid for. Keyed by Gregg CAD `PROP_ID`; `LF_LIEN_LINK` is the Laserfiche lien document. No date field: `date_fallback: first_seen`. Last edit 2026-07-27. Most liens sit on vacant lots, which the improvement filter drops. |
| `abatement_lien` (enforcement family) | 30 | City of Longview `Delinquent_Accounts_Gregg_County/FeatureServer/20` (item 26f39b1d2f65462ba04c091299023d19) | 403, 42 on parcels that pass | "Delinquent accounts for lien properties", a January 2026 snapshot (last edit 2026-01-12). Same family as `lien`, so a parcel on both lists counts once. |
| `estate` (derived) | 25 | owner name on the parcel layer | 1,204 parcels | Regex `match` on the owner name (`... EST`, `ESTATE OF ...`, `HEIRS`), with `not_match` dropping LLC/LP/INC/LTD/TRUST/REAL ESTATE/ESTATES and life estates. New `match`/`not_match` keys on derived rules (score.py), since the CADs write `SMITH JOHN EST` and a plain `contains` would also hit ESTRADA and WESTERN. |
| `life_estate` (derived) | 15 | owner name | 259 parcels | |

## Dry run (2026-12-17, local)

`python3 -m sfdeals.run longview_tx all`: 30 seconds. 34,003 parcels, 32,678 leads, **476 hot** (Gregg 350, Upshur 81, Harrison 45, Rusk 0). Hot signal split: lien 275, estate 168, abatement_lien 33, life_estate 4. Median hot value $108,670. leads.json 550 KB. buyers.json is empty (Texas has no public sale prices, and `buyers_mode: entity_date_only` is gated to Houston and Austin by tests/test_recent_buyers.py).

## Terms

- BIS-hosted CAD layers (Gregg, Upshur, Harrison): public ArcGIS Online items, no `licenseInfo`, no terms of use found. greggcad.org and upshur-cad.org return 403 to a scripted fetch (not retried, not bypassed). harrisoncad.net has no robots.txt (the SPA answers). **Unclear, not banned.** Appraisal records are public information in Texas, but there is no written license.
- Rusk P&A layer: no license, gisdata.pandai.com and ruskcad.org have no robots.txt. **Unclear.**
- City of Longview layers: item `licenseInfo` is an as-is disclaimer with no use restriction, and the Longview GIS Data Hub says its open data is "freely available to everyone to use and republish as they wish, without restrictions". **OK.**

## Gaps and dead ends

- **Smith County (Tyler): not loaded.** The county's public layer (`smithcountymapsite.org/publicgis/rest/services/Gallery/TaxParcelQuery/MapServer/1`, 142,391 rows, 2026 tax year) has owner, situs, year built and living area but **no mailing address and no value**. Smith CAD publishes its 2026 certified appraisal roll as zip files (`smithcad.org/data/2026/2026_Real_Property_Certifled_AppraisalRoll_cd.zip`), which would need a new loader; smithcad.org's robots.txt (Cloudflare managed) allows `*` but sets `Content-Signal: search=yes, ai-train=no, use=reference`, which needs an owner call for bulk ingestion. The City of Tyler's own parcel copy (`services5.arcgis.com/RmXXW3PwBZGOxlSe/arcgis/rest/services/Parcels/FeatureServer/0`, 134,609 rows, owner, mailing, value, homestead) is a 2021 snapshot (last edit 2021-10-11), too stale.
- City of Tyler signals ready once Smith has parcels: `Unpaid_Liens` (47 rows, keyed by the 18-digit Smith CAD account, last edit 2026-07-28) and `Substandard_Structures` (82 geocoded code cases with case year and number, last edit 2026-07-24). `Tax_Delinquency_2_Years` (17) and `Tax_Delinquency_3_or_More_Years` (49) were last edited 2024-10-10.
- TxGIO StratMap statewide parcels (`feature.geographic.texas.gov/.../stratmap_land_parcels_48_most_recent/MapServer`) have owner and mailing fields, but query is disabled (map only); the bulk download is a zip.
- Longview `CodeCaseAnalysis` (6,252 code cases, address only) covers Oct 2021 to Sep 2024 and has not been edited since Nov 2024: stale, not used. `Vacant_Parcels` is vacant land, not vacant houses.
- No public tax-sale or delinquent-tax layer for Gregg, Upshur, Harrison or Rusk. Gregg County posts a resale PDF of county-owned struck-off property (not a lead source). Linebarger and MVBA tax-sale sites are law-firm pages, not checked for terms, not used.
- Not looked for: Marshall, Henderson, Gilmer, Kilgore code cases (Marshall publishes 2026 parcels and zoning only; Henderson and Kilgore servers have utilities and city info).
