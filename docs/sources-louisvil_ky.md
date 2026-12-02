# Louisville (Jefferson County, KY) sources

All layers are on Louisville Metro's ArcGIS Online org: `https://services1.arcgis.com/79kfd2K6fskCAkyg/arcgis/rest/services/<name>/FeatureServer/<n>`.

Working, free, unattended:
- Parcels: `Form_Districts_WFL1/FeatureServer/1` (293k). A Metro planning copy of the Jefferson County PVA roll: `PARCELID` (12 chars, block+lot+sublot), `PROP_ADDRESS`, `CUR_FULLNAME`, mailing address (`CUR_ADDRESS1`, `CUR_CITY`, `CUR_STATE`, `CUR_ZIP`), `PROP_CLASS`, `CUR_LAND` / `CUR_IMPROVEMENT` / `CUR_TOTAL`, `CUR_HOMESTEAD` (H homestead, D disability, blank none), last three transfers (`TRANSFER_DATE1`, `CONSIDERATION1`). Single family is `PROP_CLASS = 510` (231k); 500 is vacant residential land, 520 duplex, 405 apartments. Absentee is pulled server side as mailing street different from the situs street with no homestead exemption, or mailing state not KY (about 49k rows, under a minute).
- Code enforcement: `PM_SiteVisit_Violations/FeatureServer/0` (14k rows, refreshed daily, about the last 3 months of property maintenance inspections, one row per violation). `PARCEL_ID` matches the parcel layer. `OccupancyStatus` (Occupied Structure, Vacant Structure, Abandoned Structure, Condemned, Vacant Lot), `G6A_G6_STATUS` (Violation Notice, Hold, Citation, Order to Vacate, Closed), `VIOLATION_CODE` (02A weeds and trash, 05A junk cars, 01A; the rest are structure and interior items). Used for condemned, vacant, housing code and nuisance signals.
- Occupancy: `pm_occupancy/FeatureServer/0` (19k inspections since January, daily). No parcel id, matched by address. Open cases on vacant, abandoned or condemned structures (2.2k) feed the vacant signal.
- Vacant list: `AnnualCutlist2026/FeatureServer/0` (2.3k). Properties the city mows because nobody does. `Property = '2'` is a structure, `'1'` is land. `Propert1` is the condition survey note (boarded up, damaged, burnt). Its `Parcel_ID` has a 2 digit district prefix, so it matches by address only.
- City lien foreclosures: `2021_Present_Metro_Foreclosure/FeatureServer/0` (105; 17 filed and not yet sold).

Gotchas:
- The parcel layer has no situs zip, year built or living area, so the "real house" test is the street number, the 510 class and `CUR_IMPROVEMENT > 0`. Parcels fetched by id because they carry a signal can be apartments or commercial buildings (about 10% of the list).
- Object id fields differ per layer (`OBJECTID_1`, `ObjectId`, `FID`), and most signal layers page at 1000; each entry sets `order` and `page`.
- The parcel layer is a web map copy, not the PVA's own feed. Latest transfers were July 2026 and the layer was last edited 2026-07-17. If it stops updating, the same schema sits in older copies (`Middle_Housing_Map_3_WFL1`, `Urban_Parcels`, 2024).
- Address-only signals (occupancy, cut list) only land on parcels already in the absentee pull.
- Bulk portfolio deeds put the whole purchase price on every parcel, so the biggest buyers show million dollar typical prices.

Dead ends:
- LOJIC (`gis.lojic.org/maps/rest/services`, `OpenDataPVA`, `PvaGis/CamaViewer`): parcel geometry and ids only, no owner or value. The PVA sells the full roll.
- `jeffersonpva.ky.gov` property search: one page per parcel, used only for the lookup link.
- `lien_notification_final_orders` (537 code liens, daily): house number and street are separate fields and there is no parcel id, so the engine cannot match it yet.
- `Louisville_Metro_KY_Property_Foreclosures` (3.6k): mostly old, half the rows have no parcel id or dates.
- `Louisville_Metro_KY_PVA_Report` is a permit list despite the name.

Next: Jefferson County Clerk delinquent tax bill list (posted each summer before the third party sale), Master Commissioner foreclosure sale list (jeffcomm.org), code lien final orders once signals can join address parts, Clark and Floyd County, Indiana parcels (Jeffersonville, New Albany) and Bullitt and Oldham County PVAs.
