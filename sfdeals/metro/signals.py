"""Pull every signal layer named in the metro config into one list: {sig, weight, label, tag, addr, ...}."""
import re
from ..util import save, norm_addr, source_check
from ..stl import arcgis
from . import metros


def row(a, s):
    m = s["map"]
    addr = str(a.get(m.get("addr")) or "") if m.get("addr") else ""
    if addr and s.get("addr_strip"):
        addr = re.sub(s["addr_strip"], "", addr.strip(), flags=re.I)
    tag = str(a.get(m["tag"]) or "").strip() if m.get("tag") else ""
    if tag and s.get("tag_fmt") == "dash332":  # '3514301' / '03504205' -> '035-143-01' (OC assessor format)
        d = re.sub(r"\D", "", tag)
        tag = "%s-%s-%s" % (d.zfill(8)[:3], d.zfill(8)[3:6], d.zfill(8)[6:8]) if 0 < len(d) <= 8 else tag
    r = {"sig": s["name"], "weight": s["weight"], "label": s["label"], "tag": tag, "addr": norm_addr(addr)}
    for k, f in m.items():
        if k not in ("tag", "addr"):
            r[k] = a.get(f)
    return r


def keep(r, s):
    """A signal needs a parcel id, or an address when the source publishes none (matched by address in score)."""
    return bool(r["tag"] or (s.get("addr_only") and r["addr"] and r["addr"][:1].isdigit()))


def source_rows(s):
    """Rows from one signal source: an ArcGIS layer (default), a CSV download, or a parsed official notice."""
    kind = s.get("kind", "arcgis")
    if kind == "arcgis":
        flds = ",".join(dict.fromkeys(v for v in s["map"].values() if v))
        yield from arcgis(s["url"], s.get("where", "1=1"), flds, page=s.get("page", 2000), order=s.get("order", "OBJECTID"), paging=s.get("paging", "offset"))
    elif kind == "csv":
        import csv, io
        from ..util import fetch_text
        rd = csv.DictReader(io.StringIO(fetch_text(s["url"], timeout=180).lstrip("\ufeff")))
        need = {c for c in s.get("join", {}).get("addr", [])} | set(s.get("filter", {}))
        if not need.issubset(rd.fieldnames or []):
            raise RuntimeError(f"CSV schema changed; missing {sorted(need - set(rd.fieldnames or []))}")
        for a in rd:
            if all(str(a.get(k) or "").strip() in v for k, v in s.get("filter", {}).items()):
                if s.get("join"):
                    a["_addr"] = " ".join(str(a.get(c) or "").strip() for c in s["join"]["addr"] if str(a.get(c) or "").strip())
                yield a
    elif kind == "socrata":  # anonymous SODA reads (no app token), e.g. LADBS code cases on data.lacity.org
        from .socrata import socrata
        cols = list(dict.fromkeys([v for k, v in s["map"].items() if v and v != "_addr"] + s.get("join", {}).get("addr", [])))
        for a in socrata(s["url"], s.get("where", ""), ",".join(cols), page=s.get("page", 5000), order=s.get("order", ":id")):
            if s.get("join"):
                a["_addr"] = " ".join(str(a.get(c) or "").strip() for c in s["join"]["addr"] if str(a.get(c) or "").strip())
            yield a
    elif kind == "oc_tax_notice":
        from ..util import fetch
        from ..pilot import tax
        spec = next(n for n in tax.NOTICES if n["id"] == s["notice"])
        for r in tax.parse_power(fetch(s["url"] if s.get("url") else spec["url"], timeout=120), spec):
            yield r
    else:
        raise RuntimeError(f"unknown signal kind {kind}")


def run(key):
    cfg = metros.METROS[key]
    out, failed = [], []
    for c in cfg["counties"]:
        for s in c.get("signals", []):
            src = f"signal:{c['name']}:{s.get('source', s['name'])}"
            try:
                got = [r for r in (row(a, s) for a in source_rows(s)) if keep(r, s)]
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
