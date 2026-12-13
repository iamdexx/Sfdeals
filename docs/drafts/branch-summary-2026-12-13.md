# Branch summary: feat/metro-sources and feat/obituary-signal vs main (2026-12-13)

Data Engineer (Product Scout). Facts only, no recommendation. Compared against `origin/main` at `33b916c` (2026-12-13). Both branch heads were confirmed by `git ls-remote` at about 5:15 AM CT.

## feat/metro-sources (head `fd4010d`, 2026-12-11 4:10 AM CT)
- Merge-base with main: `2ecacd6`. 11 commits ahead.
- Diff vs merge-base: 21 files, +899 / −71.

| Commit | What it does | On main? |
|---|---|---|
| `c15004b` | Lincoln parse fix | no |
| `a3cc4c0` | stop bypassing the Minnehaha bot challenge (removes the `util.via_proxy` / r.jina.ai route in `sfdeals/sheriff.py`) | **no**: main still reads Minnehaha through `via_proxy` |
| `38bb7fc` | Minnehaha delinquent-PDF hook | no |
| `e20d2c5` | St. Louis landtax: empty vs broken | no |
| `1d832ed` | configurable hot-lead cap (Phoenix 6,000) | no; main still uses a fixed 2,500 |
| `beb5512` | St. Louis buyers.json | no |
| `0dc8c80` | Socrata reader | equivalent on main (`150cb90`); `socrata.py` differs by 1 line |
| `196cb6a` | MM-DD-YYYY sale dates; drop land-bank owners | no |
| `3124dea` | Syracuse, Nashville, Tulsa configs | no; these configs aren't on main |
| `d3bb517` | arcgis paging fix | equivalent on main (`807a610`, file identical) |
| `fd4010d` | sync | n/a |

- `git cherry` marks every commit `+`, so none is patch-identical, even the two with equivalents on main.
- Files touched: the 3 new configs, `sfdeals/metro/{parcels,score,signals,socrata}.py`, `sfdeals/util.py`, `sfdeals/sheriff.py`, `lincoln`, `delinquent`, `stl/landtax`, `tests/test_metro_sources.py`.
- A test merge (`git merge-tree`) **conflicts** in `parcels.py`, `score.py`, `signals.py`, `socrata.py` (add/add) and `util.py`.

## feat/obituary-signal (head `40bbc81`, 2026-12-11 5:06 AM CT)
- Merge-base with main: `ee12454`. 7 commits ahead: `1ff1050` Echovita fetch, `35bea93` matcher, `371a00b` score deceased signal, `aa39c29` obituaries workflow, `9363269` UI chip, `6d83543` data seed, `40bbc81` docs.
- Diff: 13 files, +741 / −5. Files: `.github/workflows/obituaries.yml` (new) and `nightly.yml`, `docs/obituary-signal.md`, `index.html`, `sfdeals/metro/score.py`, `sfdeals/obits/*`, `tests/test_obits.py`.
- **None of it is on main.**
- A test merge **conflicts** in `index.html` and `sfdeals/metro/score.py`.
- Signal: `deceased` weight 35 and `deceased_possible` weight 10.
  - Source: Echovita obituaries. Echovita's terms forbid copying content; the branch keeps only facts.
  - First run: Ventura 44 high-confidence matches, Imperial 2, OC/LA 0 (no owner names).

## What Deaven must decide
1. Whether feat/metro-sources merges, in whole or in part. Pieces not on main: the Minnehaha bypass removal, the hot cap, the land-bank filter, the three new markets, and the Lincoln, delinquent and St. Louis fixes. It has 5 conflicting files.
2. The Minnehaha bot-challenge bypass: main still routes `sheriff.py` through `via_proxy` today, and the removal (`a3cc4c0`) is unmerged.
3. Whether feat/obituary-signal merges. It adds a new scraping source (Echovita, terms forbid copying), a new workflow, and a signal weight. It has 2 conflicting files.
