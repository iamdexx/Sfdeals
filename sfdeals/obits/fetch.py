"""Nightly obituary refresh: python -m sfdeals.obits fetch [metro ...]

State lives in data/<metro>/obituaries.json: {"updated", "window_days", "sources": {...}, "obits": [...]}.
Each obit keeps "seen" (first ingested) and "died" when the listing shows it; entries leave the window when both the
death date (if known) and the first-seen date are older than WINDOW days."""
import datetime as dt
import json
import sys
from pathlib import Path

from . import echovita
from ..util import DATA

WINDOW = 90
CONFIG = json.loads((Path(__file__).parent / "config.json").read_text())
METROS = {k: v for k, v in CONFIG.items() if not k.startswith("_")}


def path(metro):
    return DATA / metro / "obituaries.json"


def load_state(metro):
    p = path(metro)
    return json.loads(p.read_text()) if p.exists() else {"obits": []}


def in_window(o, today, window=WINDOW):
    cut = (today - dt.timedelta(days=window)).isoformat()
    if o.get("died"):
        return o["died"] >= cut
    return (o.get("posted") or o.get("seen") or "") >= cut


def id_floor(state):
    """Lowest Echovita id worth reading. Ids are sequential by posting date, so the first backfill records the id of
    the oldest in-window death it saw; anything posted before that is never re-read or re-counted as new."""
    return int(state.get("floor_id") or 0)


def refresh(metro, today=None, getter=echovita.get, max_pages=None):
    today = today or dt.date.today()
    cfg = METROS[metro]
    state = load_state(metro)
    old = {o["id"]: o for o in state.get("obits", [])}
    first_run = not old
    floor = id_floor(state)
    ignored = set(state.get("ignored_ids") or [])  # listed in our cities but out of window (e.g. 2025 deaths posted late)
    status = {"source": "echovita", "cities": 0, "new": 0, "error": None}
    for city in dict.fromkeys(cfg["cities"]):
        try:
            items = echovita.city_pages(cfg["state"], city, set(old) | ignored, min_id=floor,
                                        max_pages=max_pages or (40 if first_run else 8), getter=getter,
                                        cutoff=(today - dt.timedelta(days=WINDOW)).isoformat())
        except echovita.Blocked as e:  # refused: stop this source for the night, keep what we have, record why
            status["error"] = f"blocked: {e}"
            break
        except Exception as e:  # noqa: BLE001  one bad city page never sinks the run
            status.setdefault("city_errors", []).append(f"{city}: {str(e)[:120]}")
            continue
        status["cities"] += 1
        for i in items:
            i["seen"] = today.isoformat()
            old[i["id"]] = i
            status["new"] += 1
    obits = [o for o in old.values() if in_window(o, today) and o.get("state", "CA") == cfg["state"].upper()]
    if first_run:  # a first backfill cannot date undated listings: keep those posted after the oldest in-window death
        cut = (today - dt.timedelta(days=WINDOW)).isoformat()
        dated = [o["id"] for o in obits if o.get("died") and o["died"] >= cut]
        est = min(dated) if dated else 10**12
        obits = [o for o in obits if o.get("died") or o["id"] >= est]
        floor = est if dated else floor
    kept = {o["id"] for o in obits}
    ignored = sorted(i for i in ignored | (set(old) - kept) if i >= floor)[-20000:]
    obits.sort(key=lambda o: -o["id"])
    out = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "window_days": WINDOW,
           "sources": {"echovita": status}, "count": len(obits),
           "floor_id": floor, "ignored_ids": ignored, "obits": obits}
    path(metro).parent.mkdir(parents=True, exist_ok=True)
    path(metro).write_text(json.dumps(out, indent=0, separators=(",", ":")) + "\n")
    return out


def main(argv):
    metros = argv or list(METROS)
    bad = []
    for m in metros:
        r = refresh(m)
        s = r["sources"]["echovita"]
        print(f"{m}: {r['count']} obituaries in window, {s['new']} new, {s['cities']} cities read, error={s['error']}", flush=True)
        if s["error"] or not s["cities"]:
            bad.append(m)
    if bad:
        print(f"::warning title=obituaries::source refused or empty for {bad}; previous state kept", flush=True)
    return 0
