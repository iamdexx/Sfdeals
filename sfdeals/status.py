"""python -m sfdeals.status: write data/status.json, one line per market the app or anyone can read.

{markets: {market: {updated, stale_since, stale_reason, hot, count, status, failed_sources:[...]}}}
Also writes data/<market>/coverage.json (that market's record plus its key).
status is "ok", "stale" (last pull tripped a guard; previous leads kept), "missing" (no leads.json) or "blocked"
(the market's config carries a top-level "blocked" flag: parked, e.g. a bot challenge; adds blocked_reason and
blocked_since, and never falls back to stale or ok).
Stdlib only, so the heartbeat commit job can run it without installing anything."""
import datetime as dt
import json
from pathlib import Path

LAG_HOURS = 6
DATA = Path(__file__).resolve().parent.parent / "data"
CONFIGS = Path(__file__).resolve().parent / "metro" / "configs"


def _read(p):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return None


def _blocked(configs, key):
    c = _read(configs / f"{key}.json") or {}
    b = c.get("blocked")
    if not b:
        return None
    return b if isinstance(b, dict) else {"reason": str(b)}


def build(data=None, configs=None):
    data = data or DATA
    configs = configs or CONFIGS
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
        b = _blocked(configs, d.name)
        if b:
            out[d.name].update({"status": "blocked", "blocked_reason": b.get("reason"), "blocked_since": b.get("since")})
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
    top = json.loads(json.dumps(s))
    for k, v in top["markets"].items():  # status.json gets the recency state beside status; status values stay as built
        c = _read(DATA / k / "coverage.json")
        if isinstance(c, dict) and "recency" in c:
            v["recency"] = c["recency"]
    (DATA / "status.json").write_text(json.dumps(top, indent=1, sort_keys=True) + "\n")
    # data/<market>/coverage.json: the same record next to the market's leads, so a page can read freshness
    # without knowing the registry (a page must still render when the file is absent)
    for k, v in s["markets"].items():
        rec = {"market": k, **v}
        prev = _read(DATA / k / "coverage.json")  # keep the engine-written future sale-date count (score step)
        if isinstance(prev, dict) and "future_dates_rejected" in prev:
            rec["future_dates_rejected"] = prev["future_dates_rejected"]
        if isinstance(prev, dict):  # engine-written data-recency fields (fix-stale-suspect-layers); status itself is unchanged
            for f in ("newest_sale_date", "layer_edited", "recency", "recency_checked"):
                if f in prev:
                    rec[f] = prev[f]
        (DATA / k / "coverage.json").write_text(json.dumps(rec, indent=1, sort_keys=True) + "\n")
    bad = {k: v for k, v in s["markets"].items() if v["status"] != "ok"}
    for k, v in bad.items():
        if v["status"] == "blocked":
            print(f"::warning title={k} blocked::since {v.get('blocked_since') or '?'}: {(v.get('blocked_reason') or '')[:200]}")
            continue
        print(f"::warning title={k} not fresh::{v['status']} since {v['stale_since'] or '?'}: {(v['stale_reason'] or '')[:200]}")
    print(f"status.json: {len(s['markets'])} markets, {len(bad)} not fresh")


if __name__ == "__main__":
    main()
