"""python -m sfdeals.run [market] [step ...|all]

  python -m sfdeals.run all             every step of every market
  python -m sfdeals.run stl all         every St. Louis step
  python -m sfdeals.run sf parcels score
"""
import sys, traceback
from . import util
from .markets import MARKETS


def run_market(key, names):
    m = MARKETS[key]
    util.set_market(key)
    if names in ([], ["all"]):
        names = list(m["steps"])
    failed = []
    for n in names:
        try:
            r = m["steps"][n]()
            print(key, n, r, flush=True)
            rows = sum(x for x in r if isinstance(x, int)) if isinstance(r, tuple) else r
            if n != "markets" and isinstance(rows, int) and not isinstance(rows, bool):
                # zero rows is a failure for required steps; optional steps (lists that are often legitimately
                # empty, e.g. a sale list posted two weeks before each sale) are recorded and annotated, not hidden
                if util.source_check(f"step:{n}", rows, allow_empty=n in m["optional"] or n in m.get("allow_empty", ())):
                    failed.append(n)
        except Exception as e:  # noqa: BLE001  keep running later steps; the market still exits non-zero below
            traceback.print_exc()
            print(f"::error title={key} {n}::{str(e)[:300]}", flush=True)
            failed.append(n)
    opt = [n for n in failed if n in m["optional"]]
    if opt:
        print(f"::warning title={key} optional steps failed::{', '.join(opt)} (intentionally non-blocking, listed in markets.py 'optional')", flush=True)
    return [n for n in failed if n not in m["optional"]] + ["guard:" + t for t in util.tripped(key) if not any(t.startswith(f"step:{o}:") for o in m["optional"])]


def summary(lines):
    """Write a per-market summary to the Actions job page when running in CI."""
    import os
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a") as f:
            f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] in MARKETS:
        jobs = [(args[0], args[1:])]
    else:
        jobs = [(k, args) for k in MARKETS]
    bad = []
    for key, names in jobs:
        bad += ["%s:%s" % (key, n) for n in run_market(key, names)]
    summary(["### " + " / ".join(k for k, _ in jobs), *(f"- FAILED {b}" for b in bad)] if bad else ["### " + " / ".join(k for k, _ in jobs), "- all required sources returned rows"])
    if bad:
        sys.exit("failed: " + ", ".join(dict.fromkeys(bad)))
