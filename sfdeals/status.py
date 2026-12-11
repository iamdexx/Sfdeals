"""python -m sfdeals.status: write data/status.json, one line per market the app or anyone can read.

{markets: {market: {updated, stale_since, stale_reason, hot, count, status, failed_sources:[...]}}}
Also writes data/<market>/coverage.json (that market's record plus its key).
status is "ok", "stale" (last pull tripped a guard; previous leads kept) or "missing" (no leads.json).
Stdlib only, so the heartbeat commit job can run it without installing anything."""
import datetime as dt
import json
from pathlib import Path

LAG_HOURS = 6
DATA = Path(__file__).resolve().parent.parent / "data"


def _read(p):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return None


def build(data=None):
    data = data or DATA
    out = {}
    for d in sorted(x for x in data.iterdir() if x.is_dir() and x.name != "pilot"):
        leads = _read(d / "leads.json")
        if leads is None:
            continue
        if isinstance(leads, list):  # older markets write a bare list
            leads = {}
        src = _read(d / "sources.json") or {}
        failed = sorted(k for k, v in src.items() if isinstance(v, dict) and v.get("status") == "failed")
        stale = bool(leads.get("stale_since"))
        out[d.name] = {"updated": leads.get("updated") or leads.get("as_of"), "stale_since": leads.get("stale_since"),
                       "stale_reason": leads.get("stale_reason"), "hot": leads.get("hot"), "count": leads.get("count"),
                       "status": "stale" if stale else ("ok" if leads.get("updated") or leads.get("as_of") else "missing"),
                       "failed_sources": failed}
    # age check without a wall clock (an unchanged pull must not create a data commit): a market whose last good
    # pull is more than LAG_HOURS behind the freshest market is stale even if no guard stamped it
    def ts(v):
        try:
            return dt.datetime.strptime(v, "%Y-%m-%dT%H:%M:%SZ")
        except (TypeError, ValueError):
            return None
    newest = max((t for t in (ts(v["updated"]) for v in out.values()) if t), default=None)
    for v in out.values():
        t = ts(v["updated"])
        if newest and v["status"] == "ok" and (t is None or (newest - t).total_seconds() > LAG_HOURS * 3600):
            v["status"] = "stale"
            v["stale_reason"] = v["stale_reason"] or f"last good pull {v['updated']} is over {LAG_HOURS} h behind the newest market"
    return {"markets": out}


def main():
    s = build()
    (DATA / "status.json").write_text(json.dumps(s, indent=1, sort_keys=True) + "\n")
    # data/<market>/coverage.json: the same record next to the market's leads, so a page can read freshness
    # without knowing the registry (a page must still render when the file is absent)
    for k, v in s["markets"].items():
        (DATA / k / "coverage.json").write_text(json.dumps({"market": k, **v}, indent=1, sort_keys=True) + "\n")
    bad = {k: v for k, v in s["markets"].items() if v["status"] != "ok"}
    for k, v in bad.items():
        print(f"::warning title={k} not fresh::{v['status']} since {v['stale_since'] or '?'}: {(v['stale_reason'] or '')[:200]}")
    print(f"status.json: {len(s['markets'])} markets, {len(bad)} not fresh")


if __name__ == "__main__":
    main()
