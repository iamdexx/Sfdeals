# SF Deals scraper specifications — index

Draft specs only (plain Markdown, no executable code). Written 2026-12-11 by Product Scout. Repo path is `docs/drafts/<file>` on branch `drafts` (this index is `docs/drafts/README.md`). The branch did not exist when these drafts were first written; Code Engineer later created it from `main` (at `3d37742`). Revised 2026-12-11 to Code Engineer's review. Local mirror: `/workspace/sf-deals/specs/docs/drafts/`.

## Scope notes

- **311, building permits and municipal liens were handed to Competitive Intelligence (agent f766619f-5555-45be-8852-b05373c058e4) mid-task. I stopped those. No local drafts of 311, permits or liens exist from me.** (Recorded-lien document types are listed inside the recorder spec only as portal facts; the lien signal itself is theirs.)
- My scope: court dockets (small claims, eviction/UD, civil judgments), probate/estate indexes, and metro config additions, California first.
- Code Engineer owns the Syracuse, Nashville and Tulsa configs and source-health fixes; not touched.
- Branch note (corrected): `kind: "socrata"` is on `main` (`150cb90`), and `sfdeals/metro/configs/losangel_ca.json` is on `main` (`bfe5774`). An earlier version of this index said they were only on feature branches.

## Index

| Spec file (docs/drafts/) | Source | Type | Metros | Status | Needed adapter |
|---|---|---|---|---|---|
| eviction-notices-la-county.md | LAHD Eviction Notices, data.lacity.org `2u8b-eyuu` | Socrata JSON/CSV | losangel_ca (City of LA only) | **USABLE** (free, anonymous; privacy handling advised) | `kind: socrata` on main; relative 12-month window, Units1 1–4 filter and tag-only for signal layers are NOT supported yet |
| metro-config-losangel_ca.md | config addition for the above | config | losangel_ca | READY TO PROPOSE, with three gaps (relative window, units filter, tag-only unsupported on main) | reader changes needed for requirements 1, 3, 5 |
| court-dockets-la-county.md | LASC case summary | HTML form, paid | losangel_ca | **BLOCKED**: $4.75 per search, card required, no list endpoint, UD masked 60 days (CCP 1161.2) | bulk CSV index only if the court grants (CRC 2.503(g)) |
| court-dockets-oc.md | OC Superior Court civil/UD/small claims | HTML form | orangeco_ca | **BLOCKED**: terms ban bots/data mining; captcha | same |
| court-dockets-ca-other-counties.md | San Diego, Riverside, San Bernardino, Sacramento portals | HTML forms | sandiego_ca, riversid_ca, sacramen_ca | **BLOCKED**: SD bot ban; Riverside account + credits; SB login + reCAPTCHA; Sacramento account | same |
| probate-la-county.md | LASC probate; capublicnotice.com | HTML, paid / authorization needed | losangel_ca | **BLOCKED** (paid; CNPA requires written authorization); no owner names to join | owner-name roll + licensed probate feed |
| probate-oc.md | OC probate portal | HTML form | orangeco_ca | **BLOCKED**: terms forbid bots | same |
| probate-ca-other-counties.md | SD, Riverside, SB, Sacramento probate | HTML forms | as above | **BLOCKED** | same |
| civil-judgments-oc-la-recorder.md | OC RecorderWorks; LA Registrar-Recorder | HTML (OC); in-person only (LA) | orangeco_ca, losangel_ca | OC **NOT USABLE YET** (terms unknown, name-keyed); LA **BLOCKED** (no internet access); Code Engineer: thumbs down for build | name-to-parcel owner roll + new HTML adapter |

## Key cross-cutting findings

1. Only address/APN-keyed public data fits the engine. LA and OC parcel layers have no owner names (`no_owner: true`), so every name-keyed source (probate, judgments, court dockets) is unjoinable even if lawful.
2. California courts: UD files are masked 60 days and open only on a landlord win (CCP 1161.2); bulk index data only through court distribution (CRC 2.503(g)).
3. The one unlocked item for each missing piece: (a) a free owner-name source for LA/OC (lights up the existing obituary matcher); (b) a court bulk-index request, which needs Deaven's approval before anyone contacts a court.

## Review status (Code Engineer)

- Thumbs up with required changes: `eviction-notices-la-county.md`, `metro-config-losangel_ca.md`. Applied where the engine allows; gaps are written into both files.
- Thumbs down for build, kept as a record of what's blocked (paid or legal decision for Deaven): the seven court-docket, probate and civil-judgment drafts. Each carries that header.
