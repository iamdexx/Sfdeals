# Dropped data sources

Sources SF Deals decided not to use. Do not pursue anything on this list, open an account for it, or spend money on it unless Deaven reverses the decision.

| Source | Status | Reason | Date | Reference |
|--------|--------|--------|------|-----------|
| School enrollment (California Census Day enrollment, area-level decline signal) | Dropped permanently | Dropped by Deaven. The data is aggregate, not parcel-level, and was rated a weak signal. | 2026-12-11 | `drafts` branch commits `19dd432` and `15c9b00` ("Drop CA school enrollment spec/review permanently (Deaven's decision, 2026-12-11)") |
| Nextdoor / local group mining | Dropped | Dropped; never started, and no code exists for it. | Recorded as dropped by 2026-12-11 (data integration audit); exact decision date not recorded in the repo | Not written down elsewhere in the repo |
| mopublicnotices.com (Missouri trustee's sale notices) | Dropped | Its Terms of Use forbid automated collection, and detail pages are CAPTCHA gated. St. Louis uses the public SouthLaw sale report instead. | Date not recorded in the repo | [`docs/company-plan.md`](company-plan.md) ("we dropped mopublicnotices.com for exactly this"), [`docs/sources-stl.md`](sources-stl.md) |
| Cuyahoga County parcels for Cleveland (`gis.cuyahogacounty.gov/server/rest/services/Open_Data_Parcels/MapServer/1`) | Skipped and deferred indefinitely | The layer returns 499 "Token Required", which means an ArcGIS sign-in. Deaven decided to skip it; no account, no spend. Cleveland runs on the public City of Cleveland ArcGIS layers only (parcels, violations, condemnations, board-up permits). | 2026-12-13 | [`docs/agents/data-engineer.md`](agents/data-engineer.md), [`docs/agents/product-manager.md`](agents/product-manager.md) |
