# Spec: Philadelphia rental license lapses (L&I business licenses)

- **Source slug:** `philadelphia-rental-license-lapse`
- **Market:** `philadel_pa`
- **Audit row:** #13, business license lapses ("Philadelphia `RENTAL_LICENSES_` is noted as Next"). A lapsed rental license on a non-owner-occupied house is the closest free, parcel-keyed "business license lapse" signal for residential real estate.
- **Drafted:** 2026-12-11 by Sourcing Agent. Public endpoints only, no account, no key.

## 1. Endpoint (verified live)
| What | URL | HTTP | Checked |
|---|---|---|---|
| Carto SQL API (primary) | `https://phl.carto.com/api/v2/sql?q=<SQL>` table `business_licenses` | 200 | 2026-12-11 ~11:17 UTC |
| ArcGIS mirror | `https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/BUSINESS_LICENSES/FeatureServer/0` | 200 | 2026-12-11 |
| Catalog | `https://opendataphilly.org/datasets/licenses-and-inspections-business-licenses/` | 200 | 2026-12-11 |

`business_licenses` has 438,859 rows; `licensetype='Rental'`: Active 97,426 · Inactive 164,806 · Closed 26,597 · Expired 3,708 · Revoked 308 · Suspended 1.

Either endpoint works. The ArcGIS mirror is the same org (`fLeGjb7u4uXqeF9q`) the `philadel_pa` config already pulls (DEMOLITIONS, UNSAFE, VIOLATIONS), so it fits the existing ArcGIS signal fetcher with no new code path. Carto is easier for ad-hoc SQL.

## 2. Format and pagination
- **ArcGIS (recommended for the pipeline):** `query?where=...&outFields=...&orderByFields=objectid&resultOffset=N&resultRecordCount=1000&f=json` (existing `page` / `order` config keys).
- **Carto:** JSON (`format=csv` also works). Paginate with SQL `ORDER BY cartodb_id LIMIT 5000 OFFSET N`. One query returns everything needed for this filter (1,400 rows).
- Proposed filter:
  ```sql
  licensetype = 'Rental'
  AND licensestatus IN ('Expired','Revoked')
  AND expirationdate >= now() - interval '540 days'
  AND expirationdate <  now() - interval '30 days'   -- 30-day grace so routine renewals don't flag
  AND owneroccupied = 'No'
  ```
  With this exact filter today: **1,400 rows** (Expired 1,344 · Revoked 56). Without the grace/owner filters: 2,816 Expired/Revoked rental licenses with expiry since 2025-01-01.

## 3. Field mapping to parcel / APN
| License field | Lead field | Notes |
|---|---|---|
| `opa_account_num` | `tag` | **Direct join** (verified: `531252600` → OPA `parcel_number 531252600`, `6026 AGUSTA ST`) to `OPA_Properties_Public.parcel_number` (the `philadel_pa` parcel tag). Both are 9-digit strings; keep as string, left-pad to 9 with zeros if a numeric cast drops a leading 0. Skip rows where it is null. |
| `address` | `addr` | fallback join via `addr_matcher` when `opa_account_num` is null |
| `zip` | `zip` | ZIP+4 (`19149-3228`); take first 5 |
| `licensenum` | `case` | |
| `licensestatus` | `status` | |
| `expirationdate` | `date` | |
| `numberofunits` | `units` | |
| `rentalcategory` | `kind` | |

Do **not** pull `legalfirstname`, `legallastname`, `ownercontact*` fields (personal names and mailing addresses). The lead already gets owner and mail from OPA.

## 4. Update cadence
Daily. Latest `mostrecentissuedate` = 2026-12-10T17:19 UTC at check time; licenses expiring 2026-12-11 already show `Expired`. ArcGIS layer `cacheMaxAge` 30 s.

## 5. Terms of use / license
OpenDataPhilly dataset page, quoted:
> "TERMS OF USE: Browsing City data on this site constitutes acceptance of the license, the City's terms of use and your agreement to be bound by them. The City of Philadelphia reserves all rights in the database and any data contained therein, and the end user's use of the data does not constitute a transfer of, nor does the end user receive, any title or interest in the database or any other City data. The City of Philadelphia makes no representation about the accuracy of any specific information in this data and is provided "as is" and without Warranty of any kind. The user of this data will assume complete responsibility for any and all occurrences resulting from its use or display and will hold the City of Philadelphia harmless from any and all claims..."

**Redistribution flag:** "reserves all rights in the database" is not an open license. SF Deals already republishes other City of Philadelphia L&I layers under the same terms, so this adds no new kind of risk, but it is the same open question: commercial redistribution of derived leads from a "reserves all rights" source should be on the attorney list. Do not republish the raw rows; publish only the derived flag + license number.

## 6. Rate limits
- Carto response headers observed today: `carto-rate-limit-limit: 81`, `carto-rate-limit-remaining: 80`, `carto-rate-limit-reset: 0` (a per-window token bucket; anonymous).
- ArcGIS Online hosted layer: no published anonymous limit; `maxRecordCount` governs page size.
- Plan: 1 pull per heartbeat, ≤ 3 requests. Far under either limit.

## 7. Sample record (live, 2026-12-11; owner/contact names not selected)
```json
{"opa_account_num":"531252600","address":"6026 AGUSTA ST","zip":"19149-3228","licensenum":"0995433",
 "licensetype":"Rental","rentalcategory":"Residential Dwellings","numberofunits":1,"owneroccupied":"No",
 "initialissuedate":"2025-12-12T01:33:04Z","mostrecentissuedate":"2025-12-12T01:33:04Z",
 "expirationdate":"2026-12-11T01:33:04Z","inactivedate":null,"licensestatus":"Expired","legalentitytype":"Company"}
```
(This one expired today, which is why the spec adds a 30-day grace window.)

## 8. Distress signal and score weight
Signal `rental_lapsed`, label "rental license expired or revoked, not renewed (city L&I)".
- **Weight 10** on the existing 3–45 scale. Same weight as Dallas `rental_reg` "unregistered single family rental (city)" = 10 and San Antonio `absentee_reg` = 10 — the closest existing analogs (a landlord falling out of compliance, not physical distress).
- `Revoked` alone is stronger (L&I pulls licenses for unresolved violations): **weight 20** for `licensestatus='Revoked'`, matching other "out of compliance with the city" signals (`vacant_viol` 20–25).
- Ordinary signal (can make a lead hot). Philadelphia leads already carry absentee (+20) for most rentals, so a lapsed license moves a tired landlord up the list without dominating code/demo signals (25–45).
