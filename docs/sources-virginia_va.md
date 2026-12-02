# Virginia Beach (Virginia Beach city) sources

Working, free, unattended:
- City address and owner layer `geo.vbgov.com/mapservices/rest/services/Basemaps/Property_Information/MapServer/3` (212,669 address points, max 2000 per page).
  Owner (`CRNT_OWNER`), mailing address split into street, city, state, zip (`OWNER_MAIL_*`), assessed value (`TOTAL_VALUE`), year built, land use, property class, keyed by `GPIN` (14 digit text).
  - Houses are `PROP_CLASS IN ('101','103','107','114')`: 101 single family (96k), 103 townhouse (20k), 107 and 114 smaller single family and duplex groups. 104 and 105 are condos, 301 apartments; not pulled.
  - `IS_PRIMARY = '-1'` keeps one point per lot (117,978 rows, about 1 minute). There is no server-side absentee filter in the config because the code cases have no parcel id:
    the whole house file is pulled so cases can join by address, and the scorer flags absentee by comparing the mailing street to the house address.
- City code enforcement cases `services2.arcgis.com/CyVvlIiUfRBmMQuu/arcgis/rest/services/Code_Enforcement_Cases_/FeatureServer/0` (50,727 rows from 2015, most from the last 2 years).
  Address only, no GPIN, so it joins by address. Signals: `106 UNSAFE STRUCTURE` (last 2 years), fire damage (last 2 years), other `BUILDING_MAINT` violations (last year, fences, sheds and house numbers left out),
  `PROPERTY MAINTENANCE` weeds, trash and junk (last year). Date windows use `CURRENT_TIMESTAMP - INTERVAL 'n' DAY`, which the hosted layer accepts.
- City Treasurer delinquent real estate taxes `.../Delinquent_Real_Estate_Taxes_view/FeatureServer/0` (13,640 bill rows, 2,735 lots). `GPIN` matches the owner layer (some rows have trailing spaces, stripped by the reader).
  One row per unpaid installment, with tax year and total due. Signals: any bill of $250 or more, plus a second signal for bills from 2023 or earlier.
- Test run: 19,403 signal rows, 118,389 parcels, 5,545 hot of 23,388 leads, median assessed value of the top hot leads $299,350, about 100 seconds end to end.
- Tax signals map no address on purpose: a bill whose GPIN is not in the owner layer is dropped instead of being pinned on another parcel at the same street address.
- The parcel pull fetches tax-bill GPINs by id without the property class filter, so some commercial, office and land parcels with back taxes show up as leads (up to about 160 of the top 2,500). Needs an engine change to fix.
  Hot leads by signal (top 2,500): back taxes 1,422, weeds/trash/junk 1,008, housing code 334, unsafe structure 219, old back taxes 172, fire damage 51.

Gotchas:
- No sale date or price on the owner layer, so `buyers.json` is empty. Sales are in a separate table (`Property_Sales_/FeatureServer/0`, 598k rows by GPIN, no buyer name) that the engine cannot join yet.
- Every code case has a closing date (none are open), so the labels say "case in the last year", not "open case".
- About 40% of housing code rows do not match a house: they sit on condos, apartments and commercial addresses outside the pulled classes.
- Signal `tag` for code cases is the address (the reader drops rows with an empty tag); the parcel pull then looks those up by GPIN and finds nothing, which costs a few seconds and is harmless.
- `RED_TAG` cases (4.6k) are gas appliance and equipment tags, not house condition; not used. `INOPERABLE VEHICLES` and waste collection cases not used.
- `propertysearch.virginiabeach.gov` did not answer from the build machine, so the lookup link opens the search page and the card shows the GPIN to type in; no deep link was verified.
- No homestead field in Virginia. A few absentee flags are spelling differences between the two address fields (`ARCH` vs `ARC`, `MT` vs `MOUNT`): 9 of 1,674 in the test run.

Dead ends:
- `gismaps.vbgov.com`, `gis.vbgov.com`, `gis.virginiabeach.gov`: no DNS or no answer. The live server is `geo.vbgov.com/mapservices`.
- `Basemaps/Property_Information/MapServer/12` (parcel polygons) and `Residential_Address_Points_w_Housing_Structure` have no owner fields.
- `virginia_beach_city_va_parcels` on services6.arcgis.com needs a token.
- No vacant building registry, demolition order or foreclosure layer on the city servers.

Next:
- Chesapeake, Norfolk, Newport News, Hampton and Portsmouth were not searched; each city runs its own assessor and GIS.
- Join `Property_Sales_` for sale date and price (cash buyer list), and `Building_Permits` for recent work.
- Trustee sale notices (non-judicial state) run in the Virginian-Pilot legal notices; City Treasurer tax sale list is posted as a PDF.
