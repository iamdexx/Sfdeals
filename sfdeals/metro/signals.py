"""Pull every signal layer named in the metro config into one list: {sig, weight, label, tag, addr, ...}."""
import re
from ..util import save, norm_addr, source_check
from ..stl import arcgis  # noqa: F401
from .socrata import rows as pull
from . import metros


def row(a, s):
    m = s["map"]
    addr = str(a.get(m.get("addr")) or "") if m.get("addr") else ""
    if addr and s.get("addr_strip"):
        addr = re.sub(s["addr_strip"], "", addr.strip(), flags=re.I)
    r = {"sig": s["name"], "weight": s["weight"], "label": s["label"], "tag": str(a.get(m["tag"]) or "").strip(),
         "addr": norm_addr(addr)}
    for k, f in m.items():
        if k not in ("tag", "addr"):
            r[k] = a.get(f)
    return r


def run(key):
    cfg = metros.METROS[key]
    out, failed = [], []
    for c in cfg["counties"]:
        for s in c.get("signals", []):
            flds = ",".join(dict.fromkeys(s["map"].values()))
            src = f"signal:{c['name']}:{s['name']}"
            try:
                rows = pull(s, s.get("where", "1=1"), flds, page=s.get("page", 2000), order=s.get("order", "OBJECTID"), paging=s.get("paging", "offset"))
                got = [r for r in (row(a, s) for a in rows) if r["tag"]]
                out += got
                print(f"{key} signals: {src} {len(got)} rows", flush=True)
                if source_check(src, len(got), allow_empty=s.get("allow_empty", False)):
                    failed.append(s["name"])
            except Exception as e:  # noqa: BLE001  keep pulling the other layers, but the guard trips the market (no silent partial)
                source_check(src, 0, error=e)
                failed.append(s["name"])
    if failed and not out:
        raise RuntimeError(f"{key}: every signal source failed: {failed}")
    save("signals.json.gz", out)
    if failed:
        raise RuntimeError(f"{key}: signal sources failed the row guard: {failed} (previous leads.json is kept)")
    return len(out)
