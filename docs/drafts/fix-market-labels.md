# Fix spec: market labels that don't match their data (`sanfranc_ca`, `newyork_ny`, `washingt_va`)

Data Engineer (Product Scout) fix spec. Draft only, no code. For Code Engineer to review and implement on `main`. Requested by CEO Advisor (PM) as a trust bug: relabel each market to what its data actually covers. Do not source new data.

Evidence: `main` at `1191bfa` (heartbeat, 2026-12-13 5:01 AM CT), `data/` from heartbeat `1191bfa` (2026-12-13 5:01 AM CT; lead files for these three markets last changed at `585492c`), the live site https://sfdeals.vercel.app, and live layer queries from the research box on 2026-12-13, about 5:00 AM CT (metadata plus 1–3 grouped count queries per layer).

## Summary

| Key | Live label today (`/m/<key>` title) | Data actually covers | Proposed label |
|---|---|---|---|
| `sanfranc_ca` | San Francisco, CA | City of Oakland parcels (Alameda County roll, 2020 copy published by Oakland). **Confirmed, with a correction:** Oakland only, not Alameda County as a whole | **Oakland, CA** |
| `newyork_ny` | New York, NY | Town of Brookhaven + rest of Suffolk County + Westchester County. **Confirmed.** Nothing from New York City | **Suffolk & Westchester Counties, NY** (PM to confirm; see the listed-leads caveat) |
| `washingt_va` | Washington, VA | District of Columbia only. **Confirmed** | **Washington, DC** |

## How a label reaches users (so the change list is complete)

- `sfdeals/metro/ui.py` `run()` builds `data/markets.json` as `{k: {"key": "sfdeals_" + k, **m["ui"]}}`. The label users see is **`ui.name` + `ui.st`** from the config. The top-level `name`, `short` and `state` are not shown in the UI.
- The nightly commit job rebuilds `data/markets.json` from the registry on `main` (`.github/workflows/nightly.yml`, commit job). So a config change reaches the site on the next heartbeat. Editing `data/markets.json` by hand is optional and gets overwritten by that rebuild.
- Next app: `/m/<key>` title, H1 and meta description use `m.name, m.st` (`web/app/m/[market]/page.tsx` lines 16–17, 29). The same pair shows on the home page, `/m`, `/deals`, the command bar, alerts, tools and lead pages. URLs use the **key**, so labels don't change Next URLs.
- Classic app (`index.html` lines 135, 183): market dropdown and header use `u.name + ', ' + u.st` from `markets.json`. `index.html` has built-in blocks only for `sf` (Sioux Falls) and `stl`, so none of these three is hard-coded there.
- Classic SEO pages (`sfdeals/site.py` lines 104–106): the slug is `slug(ui.name + " " + ui.st)`, e.g. `/metros/washington-va/`. These pages are **not deployed**: live `/metros/washington-va`, `/metros/san-francisco-ca` and `/metros/new-york-ny` return 404 (checked 2026-12-13).
- Saved user data is keyed by the market key, not the label: classic `localStorage` uses `MK.key` (`sfdeals_<key>`, `index.html` lines 139–143), and the Next app stores `sfd_included_market` and pipeline entries by key. **Label-only changes don't orphan saved data.**
- `short` is not read anywhere in code (only listed in the `metros.py` docstring). `state` **is** used for scoring: it decides the "out of state" flag. Don't change `state`.

**Decision: label-only. Do not rename any key, config file, `data/<key>/` folder or docs file.** Renaming keys would break `/m/<key>` URLs, saved markets and pipeline entries, and the heartbeat matrix.

---

## 1. `sanfranc_ca`: "San Francisco" is Oakland data

### Evidence
- Config: one county entry, `"name": "Alameda County"`. Parcels URL `https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/AC_Parcels2020/FeatureServer/0`. No signal layers (`signals: []`); `heirs` and `estate` are derived from `OWNER_NAME` on the same layer.
- Layer metadata: layer name "AC Parcels 2020"; service description "This is Alamed County Parcels data 2020". It sits in the City of Oakland ArcGIS org.
- Live grouped count by `SITUS_CITY`, rows with an owner: OAKLAND 112,382; PIEDMONT 5; BERKELEY 4; EMERYVILLE 4; HAYWARD 2. The other 111,644 rows have no city and no owner, and the `OWNER_NAME <> ''` clause drops them.
- Live grouped count with the config's own `where`: OAKLAND 22,848; PIEDMONT 2; BERKELEY 1; EMERYVILLE 1. That matches `data/sanfranc_ca/sources.json` `parcels:Alameda County` = 22,848.
- `data/sanfranc_ca/leads.json`: 252 listed leads, all `county` = "Alameda County" and `muni` = "Oakland". One lead has ZIP 94705 (a Berkeley ZIP on an Oakland-hills address); its `muni` is still Oakland.
- `ui.q` is already `" Oakland CA"`, and `ui.sources` already says "City of Oakland parcels".
- **Correction to the report:** the data is the City of **Oakland**, not Alameda County as a whole. Berkeley, Fremont, Hayward, San Leandro and the rest of the county are not covered (15 stray rows at most). It is Alameda County assessor data, but only for Oakland parcels. There is no San Francisco data. Note that the key `sf` is Sioux Falls, which adds to the confusion.

### Current values
| File | Line | Field | Current |
|---|---|---|---|
| `sfdeals/metro/configs/sanfranc_ca.json` | 2 | `name` | `"San Francisco-Oakland, CA"` |
| same | 3 | `short` | `"San Francisco"` |
| same | 4 | `state` | `"CA"` (keep) |
| same | 60 | `ui.name` | `"San Francisco"` |
| same | 61 | `ui.st` | `"CA"` (keep) |
| `data/markets.json` | 1 (single line) | `sanfranc_ca.name` / `.st` | `"San Francisco"` / `"CA"` |
| `docs/sources-sanfranc_ca.md` | 1 | heading | `# San Francisco-Oakland (Alameda County) sources` |

### Proposed values
| Field | Proposed |
|---|---|
| `name` | `"Oakland, CA"` |
| `short` | `"Oakland"` |
| `state` | `"CA"` (unchanged) |
| `ui.name` | `"Oakland"` |
| `ui.st` | `"CA"` (unchanged) |
| `data/markets.json` `sanfranc_ca.name` | `"Oakland"` (via the `ui.py` rebuild) |
| docs heading | `# Oakland, CA (Alameda County roll, City of Oakland parcels) (sanfranc_ca) sources` |

Shown to users as **"Oakland, CA"**. I prefer this over the example "Oakland / Alameda County, CA", because the data is not countywide and "Alameda County" would promise Berkeley, Hayward and Fremont leads that aren't there. If the PM wants the county named anyway, use `ui.name` = `"Oakland (Alameda County)"`. Don't use a slash: the lead page builds its place line as `city, st`.

### Files to change
1. `sfdeals/metro/configs/sanfranc_ca.json` lines 2, 3, 60.
2. `data/markets.json`: `sanfranc_ca.name`, through the nightly `ui.py` rebuild or in the same commit.
3. `docs/sources-sanfranc_ca.md` line 1 (docs only).

### Risks
- Search: `web/lib/markets.ts` lines 29–31 keep the aliases `sf`, `san fran` and `the bay` pointing at `sanfranc_ca`, so people who type "San Francisco" still find it. Keep them. Optional: add `"oakland": "sanfranc_ca"` (typing "oakland" already matches nothing by name today, and after the change it matches the new name).
- Classic SEO slug, if those pages are ever deployed: `san-francisco-ca` becomes `oakland-ca`. Not live today (404).
- The roll is from 2020 (`docs/sources-sanfranc_ca.md`). That's a separate freshness issue, not a label issue.

---

## 2. `newyork_ny`: "New York" is Brookhaven, the rest of Suffolk, and Westchester

### Evidence
- Config has three county entries:
  - `"Suffolk County (Brookhaven)"`: `https://gis.brookhavenny.gov/server/rest/services/Town_Website_Map/MapServer/54` ("Assessor Property Information"; service description "Rest Service used in Town Website Map/App (TOWN PORTAL)"). Signal `condition`: layer 55, "Assessor Building Inventory". Derived: `prior_arrears`, `arrears`, `vacant`.
  - `"Suffolk County"`: NYS tax parcels, `where` = `COUNTY_NAME = 'Suffolk' AND CITYTOWN_NAME <> 'Brookhaven' ...`
  - `"Westchester County"`: NYS tax parcels, `where` = `COUNTY_NAME = 'Westchester' ...`
- Brookhaven live, grouped by `PHYS_CITY`: all towns are Brookhaven hamlets and villages (Patchogue, Medford, Shirley, Centereach, Coram, ...). With the config `where`, the same pattern holds (Patchogue 1,977, Shirley 1,721, ...).
- The NYS layer on the old host `gisservices.its.ny.gov` closes every connection (the known NY stale cause). I checked coverage on the replacement host named in `docs/drafts/fix-newyork_ny.md`: `https://nysgeohub.ny.gov/arcgis/rest/services/Parcels/NYS_Tax_Parcels_Public/FeatureServer/1`, "NYS Tax Parcels Public", publication May 2026.
  - Suffolk config `where`: 91,266 rows, all `COUNTY_NAME` = Suffolk. Towns: Southampton, Babylon, East Hampton, Islip, Huntington, Southold, Riverhead, Shelter Island, Smithtown. No Brookhaven, as the `where` intends.
  - Westchester config `where`: 70,961 rows, all Westchester. Towns and cities: Yonkers, Somers, Mount Vernon, New Rochelle, Mount Pleasant, White Plains, ...
- `docs/sources-newyork_ny.md` lines 3–4 say the same: the metro ships on Suffolk (Brookhaven first) plus Westchester, because Kings County has no mailing addresses.
- **Listed leads caveat:** `data/newyork_ny/leads.json` lists 2,500 leads, and **all 2,500 have `county` = "Suffolk County (Brookhaven)"**, in every heartbeat since the market started. That's by design, not only because of the outage. `score.py` marks a lead hot only if it has a signal (`hot = bool(s and house and not cheap)`), and it publishes hot leads only. The Suffolk-minus-Brookhaven and Westchester entries have no signals and no derived rules, so their rows are absentee-only and never listed. `count` 20,647 includes them; `listed` does not. So the deals a user sees are **Town of Brookhaven only**, even after the NYS replacement lands.
- The market is **stale since 2026-12-11 3:55 AM CT** (Suffolk and Westchester parcel pulls failing). That's covered by `fix-newyork_ny.md`, not by this spec.

### Current values
| File | Line | Field | Current |
|---|---|---|---|
| `sfdeals/metro/configs/newyork_ny.json` | 2 | `name` | `"New York, NY"` |
| same | 3 | `short` | `"New York"` |
| same | 4 | `state` | `"NY"` (keep) |
| same | 160 | `ui.name` | `"New York"` |
| same | 161 | `ui.st` | `"NY"` (keep) |
| `data/markets.json` | 1 | `newyork_ny.name` / `.st` | `"New York"` / `"NY"` |
| `docs/sources-newyork_ny.md` | 1 | heading | `# New York, NY (newyork_ny) sources` |

### Proposed values
| Field | Proposed |
|---|---|
| `name` | `"Suffolk & Westchester Counties, NY"` |
| `short` | `"Suffolk & Westchester"` |
| `state` | `"NY"` (unchanged) |
| `ui.name` | `"Suffolk & Westchester Counties"` |
| `ui.st` | `"NY"` (unchanged) |
| `data/markets.json` `newyork_ny.name` | `"Suffolk & Westchester Counties"` |
| docs heading | `# Suffolk & Westchester Counties, NY (newyork_ny) sources` |

Shown as **"Suffolk & Westchester Counties, NY"**. This matches the configured coverage and the PM's description.

**PM decision:** because every listed deal is in Brookhaven, a stricter label for what users actually see would be `ui.name` = `"Brookhaven (Suffolk County)"`, shown as "Brookhaven (Suffolk County), NY". I recommend "Suffolk & Westchester Counties, NY" only if absentee-only leads from the other towns and Westchester are, or will be, visible somewhere. Otherwise the Brookhaven label is the more honest one for the deals list. Either is a label-only change. The "&" character is fine in HTML text and titles.

### Files to change
1. `sfdeals/metro/configs/newyork_ny.json` lines 2, 3, 160.
2. `data/markets.json`: `newyork_ny.name`, through the rebuild.
3. `docs/sources-newyork_ny.md` line 1.

### Risks
- Search: aliases `nyc` and `new york city` (`web/lib/markets.ts` line 29) still resolve to `newyork_ny`. Typing "new york" as a name prefix stops matching after the rename, but "ny" still matches by state. Optional alias: `"long island": "newyork_ny"`.
- `web/tests/markets.test.ts` line 7 uses `"New York"` only as fixture data inside the test. It doesn't read `markets.json`, so no test change is needed.
- `ui.q` = `" NY"` is fine. `ui.sources` already names Brookhaven, Suffolk and Westchester.
- Classic SEO slug, if deployed: `new-york-ny` becomes `suffolk-westchester-counties-ny`. Not live today.
- Copy length: the new name is longer and shows in pills and chips. UI Engineer may want to check wrapping on phones.

---

## 3. `washingt_va`: "Washington, VA" is District of Columbia data

### Evidence
- Config: `name` = `"Washington, DC"`, `state` = `"DC"`. One county entry, `"District of Columbia"`. Parcels and all four signals (`blighted`, `vacant`, `taxsale`, `tax_delinquent`) use `https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Property_and_Land_WebMercator/MapServer/53`.
- Layer metadata: "ITSPE", "The tax assessment roll public extract", copyright "Office of the Chief Financial Officer". 221,980 rows. Live rows by `PRMS_WARD`: wards 1–8 all present (23,888 to 34,499 each), so it's the whole District.
- `PREMISEADD` samples end in "WASHINGTON DC 20020" and similar.
- `data/washingt_va/leads.json`: 1,883 listed leads, all `county` = "District of Columbia". `muni` and `zip` are empty, so the lead page falls back to the market name and shows "Washington, VA" on every lead.
- `docs/sources-washingt_va.md` lines 3–4: the metro runs on DC, `state` is DC, and "`ui.st` stays `VA` as the metro list has it." That's the bug.
- Only `ui.st` is wrong. `name`, `short` and `state` are already correct.

### Current values
| File | Line | Field | Current |
|---|---|---|---|
| `sfdeals/metro/configs/washingt_va.json` | 2 | `name` | `"Washington, DC"` (keep) |
| same | 3 | `short` | `"Washington"` (keep) |
| same | 4 | `state` | `"DC"` (keep) |
| same | 84 | `ui.name` | `"Washington"` (keep) |
| same | 85 | `ui.st` | `"VA"` |
| `data/markets.json` | 1 | `washingt_va.name` / `.st` | `"Washington"` / `"VA"` |
| `docs/sources-washingt_va.md` | 4 | note | "`ui.st` stays `VA` as the metro list has it." |

### Proposed values
| Field | Proposed |
|---|---|
| `ui.st` | `"DC"` |
| `data/markets.json` `washingt_va.st` | `"DC"` |
| docs line 4 | replace the clause with: "`ui.st` is `DC`, matching the data (changed from `VA`; the key `washingt_va` is kept)." |

Shown as **"Washington, DC"**.

### Files to change
1. `sfdeals/metro/configs/washingt_va.json` line 85.
2. `data/markets.json`: `washingt_va.st`, through the rebuild.
3. `docs/sources-washingt_va.md` line 4.

### Risks
- **Region grouping changes.** `web/lib/markets.ts` puts VA in "Southeast" and DC in "Northeast". After the change, Washington moves from the Southeast group to Northeast on `/m` and in the picker. That's correct, but it's a visible change.
- **Nearby markets.** `web/app/m/[market]/page.tsx` line 23 picks nearby markets by same `st`. Today Washington, VA is "nearby" to Virginia Beach (`virginia_va`). After the change it isn't, and Virginia Beach loses that link if Washington was listed there.
- State search: typing "VA" stops returning Washington, and typing "DC" or "District of Columbia" starts returning it. The aliases `dc` and `d.c.` already point here.
- Classic SEO slug, if deployed: `washington-va` becomes `washington-dc`. Not live today.
- Don't rename the key to `washingt_dc`.

---

## Verification after implementation
- `data/markets.json` shows `sanfranc_ca.name` = "Oakland", `newyork_ny.name` = the chosen NY label, `washingt_va.st` = "DC".
- Live `/m/sanfranc_ca`, `/m/newyork_ny` and `/m/washingt_va` titles show the new labels.
- `data/<key>/coverage.json` `market` fields and folder names are unchanged.
- Lead counts are unchanged, because no `where`, `state` or scoring field changes.
