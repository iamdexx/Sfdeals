# Omaha (Douglas County, NE) sources

Run on 2026-11-30: 83.9k parcels pulled in 3.5 minutes, 5,313 signal rows, 3,363 hot leads out of 49,481 scored, median hot value $146k.

Working, free, unattended:
- Douglas County parcels: `gis.dogis.org/arcgis/rest/services/Accela_Dynamic/MapServer/1` "Parcel Info" (217k, `CLASS = 'R'` residential 190k; layers 7 and 35 carry the same table). Every field is a string. `PIN` 10 digits, `PROPERTY_A` situs, `OWNER_NAME`, mailing street in `ADDRESS2` (`ADDRESS1` is a care-of line on 7.5k rows), `OWNER_CITY`, `OWNER_STAT`, `OWNER_ZIP`, `TOTAL_VALU`, `BLDG_SF`, `BLDG_YRBLT`, `BLDG_DESC`, `CONDITION`, `QUALITY`, `DCAACCTYPE`, plus ready made `ASSESSOR` and `TREASURER` links. No sale date, sale price or homestead field.
  Pull filter: mailing street does not start with the situs house number (43k), plus every PIN that starts with 0 (see gotchas), 82k rows in all.
- Derived from the parcel record: `CONDITION` Poor or Worn Out (802 residential, all pulled by the `where`; 355 in the saved hot list).
- Douglas County Treasurer tax lien sale list: `dcgis.org/server/rest/services/Hosted/DC_Tax_Lien_Auction_(View)/FeatureServer/0` (4,006 parcels, `propclass = 'R'` 3,132, `tax_sale_year` 2026, `pin` matches the parcel PIN, `cert_amt2` is the amount owed). 2,121 hot. The county replaces it each January ahead of the sale, so by autumn some owners have paid.
- County held tax liens: `Hosted/DC_Tax_Liens_view/FeatureServer/0` (380, residential 339; liens nobody bought, now sold by the County Attorney; `amt`, `year`). Mostly lots and shells under the value floor, 5 hot.
- City of Omaha open housing code cases: `Hosted/Omaha_Code_Violations_view/FeatureServer/0` (1,175, all "Housing Inspection Case" in violation, updated weekly; `vacant` Yes 286 with `vacate_reason`, `demo_order` Yes 132, `link` to the Accela case). Used twice: every case (411 hot) and ordered vacated (191 hot).
- City of Omaha demolition orders: `Hosted/Omaha_Planned_Demolition_view/FeatureServer/0` (114) and `Hosted/Omaha_Contracted_Demolitions_view/FeatureServer/0` (7). 95 hot.
- County weed nuisance notices, current year: `Hosted/DC_Weed_Nuisance_current_year_view/FeatureServer/0` (261, mostly large lots outside the city, 5 hot).

Gotchas:
- The `dcgis.org` hosted layers return 1,000 rows a page and their id field is lowercase `objectid`, so every signal sets `"page": 1000, "order": "objectid"`. The 1,175 row code case layer is split in two entries on `objectid` so nothing is cut off; the vacated entry is not split and will be cut at 1,000 if `vacant = 'Yes'` ever grows past that (286 now).
- City (Accela) layers drop the leading zero of the PIN: 380 of 1,175 code cases and 34 of 121 demolition rows have 9 digits, so they never match by id. The pull includes every `PIN LIKE '0%'` parcel so those rows can still match by address. Demolition addresses match (`5502 N 37 ST`). Code case addresses put the direction last (`3307 16 ST N`), so 9 digit rows on N/S streets are lost: 240 distinct parcels with a case or demolition order do not match, 94 of them residential. Zero padding the tag to 10 digits in `signals.py` would recover all of them.
- Situs street types are the county's two letter codes (`CR` circle, `PA` plaza, `BD` boulevard, `TR` terrace, `PW` parkway, `LA` lane, `HW` highway) while the mailing address uses postal ones (`CIR`, `PLZ`, `BLVD`). `norm_addr` does not know them, so an owner living on a circle or boulevard is flagged absentee by mistake: about 4,400 pulled parcels, about 118 of the 1,415 hot leads marked absentee. Adding those codes to `util.SUFFIX` would fix it.
- No sale data on the layer, so `buyers.json` is empty.
- `BLDG_DESC` is sometimes `Detached Garage` on a lot with a low value; the 40,000 floor drops those.

Not used: `Hosted/Omaha_Rental_Registration_view` (25k rental registrations, 20k single family; `parcel_number`, status), a landlord list rather than a distress signal. `Hosted/Omaha_Completed_Demolitions_view` (already gone). `Hosted/City_Property_Inventory_public_view` (city owned).

Dead ends: `gis.douglascounty-ne.gov` returns Access Denied to scripts. The assessor record site (Beacon, Schneider) is linked for people only and not scraped.

Next:
- Sale dates and prices for the cash buyer list (Nebraska records sale prices on the deed's Form 521; no open county layer found yet).
- Trustee sale and sheriff sale notices, not searched for this pass.
- Multi-family class `M` (5.4k parcels, 97 unmatched code cases sit there).
- Sarpy County: `services.arcgis.com/OiG7dbwhQEWoy77N/arcgis/rest/services/Sarpy_Parcels_WFL1/FeatureServer/0` (75k; owner, postal address, use, values, building area) with `Parcel_Sales2` and `TaxSale2021Unsold` in the same org. Not verified as the county's current copy. Pottawattamie County, IA (Council Bluffs) not searched.
- City housing cases and demolition orders also sit on commercial, industrial and apartment parcels. Those parcels are fetched by id after the pull, and the score step has no land use check, so 53 of the saved hot leads are not houses (`landuse` Commercial, Multiple Comm or Industrial). The city layers carry no property class to filter on; the fix is a land use check in `score.py`.
