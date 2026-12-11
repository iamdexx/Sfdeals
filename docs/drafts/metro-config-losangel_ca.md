# Metro config addition: `losangel_ca` — add LAHD eviction-notice signal

> **Review status: Code Engineer: thumbs up, with required changes.** Updated to those six changes on 2026-12-11 (see "Required changes" below). Draft only; not applied to any config.

Status: **READY TO PROPOSE, with three gaps** (the relative 12-month window, the Units1 1–4 filter, and "tag only, never hot" are not supported by the engine on `main` as of `3d37742`; details below). Written 2026-12-11; revised the same morning against `main` = `3d37742`.

## Where the config lives

`sfdeals/metro/configs/losangel_ca.json` **is on `main`** (added in `bfe5774`; the Socrata reader came in `150cb90`). An earlier version of this draft said the config and reader were only on feature branches; that was wrong and is corrected here. Current signals in the config: `taxdefault` (35), `taxsale` 2026A/2026C (45 each), `code` from LADBS via Socrata (25, `addr_only`). Parcels are the LA County layer, join key `AIN` (10 digits), `"where": "1=0"`, so parcels are fetched by id/address backfill from the signals. The parcel `map` includes `"units": "Units1"`, so each parcel record carries `units`. There is no `docs/sources-losangel_ca.md` on `main`; add one when the signal ships.

## Required changes from Code Engineer, and how each is handled

| # | Requirement | Handling | Supported by engine on main? |
|---|---|---|---|
| 1 | Relative 12-month window, not `'2025-12-01'` | See "Relative window" below. | **No.** |
| 2 | At-fault notices only | `where` keeps `eviction_category='At-Fault'`. | Yes |
| 3 | Score only parcels where Units1 is 1–4 | Filter on the joined parcel's `units` (1 to 4). | **No** per-signal units filter exists. |
| 4 | Parcel-level facts only; no unit numbers or tenant data | Do not map `officialaddress` (it carries unit fractions such as `746 1/2 S SAN PEDRO ST`). The dataset has no names. Keep `tag` (APN) only. | Yes, by leaving `addr` out of `map`; the row keeps a parcel id, which `keep()` accepts when `tag` is set. |
| 5 | Weight 15, tag only, never hot by itself | Weight 15. | **Partly.** `tag_only` exists only on `derived` rules (e.g. San Diego `held_pre1990`), not on signal layers. A signal layer with weight 15 still lands in `s`, and `hot = bool(s and house and not cheap)`, so it would make a lead hot by itself. Needs a scorer change (honor `tag_only` on signal layers) or another mechanism. |
| 6 | Mark City of LA only | Stated in `label` and in this file. | Yes (label text) |

## Relative window (requirement 1)

- The Socrata reader on main (`sfdeals/metro/socrata.py`) passes `where` to `$where` unchanged. There is **no relative-date mechanism**: no placeholder such as a "days ago" token is substituted anywhere in `signals.py` or `socrata.py`.
- Server-side alternative tested live on 2026-12-11: SoQL has `get_utc_date()` (works: returned `2026-12-11T11:16:12.000Z`). But every column of this dataset, including `received`, is typed **text**. The documented relative filter `date_diff_d(to_floating_timestamp(get_utc_date(),'UTC'), received) <= 365` returned HTTP 400, and so did variants that convert `received` (`to_floating_timestamp(received)` is not supported, arity 1; with a format string it reports a type mismatch because the argument is text).
- Conclusion: **a relative 12-month window cannot be written in this config today.** Options for Code Engineer, none applied: (a) add a placeholder to the reader that the engine replaces with a date computed at run time; (b) filter by date after the read in code; (c) keep a literal date and re-date it on a schedule (what the earlier draft used). The block below therefore contains a **placeholder token, `<RELATIVE_12_MONTHS>`**, which is not valid SoQL and must not be shipped as written.

## Proposed signal block (append to the county `signals` list)

    {
      "name": "eviction_notice",
      "source": "lahd_evictions",
      "kind": "socrata",
      "weight": 15,
      "label": "landlord served an at-fault eviction notice in the last 12 months (LAHD, City of LA only)",
      "url": "https://data.lacity.org/resource/2u8b-eyuu.json",
      "where": "eviction_category='At-Fault' AND <RELATIVE_12_MONTHS on received>",
      "order": "received",
      "map": {"tag": "apn", "kind": "notice_type", "date": "received"}
    }

Notes on the block:
- `addr` is deliberately absent (requirement 4). `tag` = `apn` joins to parcel `AIN`.
- `tag_only: true` is **not** added, because the scorer ignores it on signal layers; adding it would give a false sense that requirement 5 is met. Code Engineer decides the mechanism.
- Units 1–4 (requirement 3) is not expressible in this block either. `id_filter` on the parcel spec filters the whole county's backfill, so it would also drop large buildings from the tax-default and tax-sale signals; not recommended. A per-signal check on the joined parcel's `units` is the clean route. Caution: `parcels.py` stores `units` as `int(num(g("units")) or 1)`, so a blank or zero `Units1` becomes 1 and would pass a 1–4 test.
- Literal-date fallback for reference only (not proposed): `received >= '2025-12-11'` gives the trailing 12 months as of today, but it ages.
- Duplicate rows: the engine emits one row per notice; `score.py` counts a signal name once per parcel, so duplicates do not inflate the score.

## Verified join

LAHD `apn` 5534026024 = County parcel `AIN` 5534026024 (SitusAddress 6047 BARTON AVE, Units1 3), checked live 2026-12-11.

## Other caveats

- Privacy: keep parcel-level facts only; never publish unit-level addresses (data.lacity.org terms bar collecting third-party private information without City authorization).
- City of LA only; the county layer covers 88 cities.
- Update cadence quarterly; the data lags 5–6 weeks (latest `received` 2026-10-25 at check time).
- Full source details, fields, sample row and access terms: `eviction-notices-la-county.md`.

## Not recommended / no change

- `orangeco_ca`: no court, probate or judgment source is usable; no config addition proposed.
- Syracuse, Nashville, Tulsa configs belong to Code Engineer; untouched.
