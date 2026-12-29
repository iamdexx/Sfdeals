"""Pull every signal layer named in the metro config into one list: {sig, weight, label, tag, addr, ...}."""
import datetime as dt
import re
from collections import Counter, defaultdict
from ..util import save, load, norm_addr, source_check, fetch_json
from .. import util
from ..stl import arcgis
from . import metros
from .dates import parse_date


def since(text):
    """'{since:365}' in a where clause -> the ISO date 365 days ago, so date windows roll instead of going stale."""
    return re.sub(r"\{since:(\d+)\}", lambda m: (dt.date.today() - dt.timedelta(days=int(m.group(1)))).isoformat(), text or "")


CATALOG = "https://api.us.socrata.com/api/catalog/v1"


def resolve_url(s):
    """Calendar-year Socrata datasets (LAHD foreclosure registry: one dataset per year, new id each January) name
    a "catalog": {"domain","name":"... {year} ..."}; the current year's dataset id is looked up in the public Socrata
    catalog, falling back to last year's (a new year's set appears weeks late) and then to the configured url."""
    cat = s.get("catalog")
    if not cat:
        return s["url"]
    import urllib.parse
    year = dt.date.today().year
    for y in (year, year - 1):
        name = cat["name"].format(year=y)
        try:
            d = fetch_json(CATALOG + "?" + urllib.parse.urlencode({"domains": cat["domain"], "q": name, "limit": 20}), timeout=60)
        except Exception:  # noqa: BLE001  catalog down: the configured url still works until the year rolls
            return s["url"]
        for r in d.get("results", []):
            x = r.get("resource", {})
            if x.get("type") == "dataset" and x.get("name") == name:
                return "https://%s/resource/%s.json" % (cat["domain"], x["id"])
    return s["url"]


def slot_rows(a, slots):
    """Layers that list several charges per row in numbered slots (LA County direct-assessment liens: F1_AGENCY_NAME ..
    F25_AGENCY_NAME with F<n>_LIEN_AMT): keep the row when any slot's agency is in the wanted list, with that agency
    name and amount (summed over matching slots) in _agency / _amt."""
    hit, amt = [], 0.0
    for i in range(1, slots["n"] + 1):
        name = str(a.get(slots["name"] % i) or "").strip()
        try:
            v = float(a.get(slots["amt"] % i) or 0)
        except (TypeError, ValueError):
            v = 0.0
        if name in slots["match"] and slots.get("min_amt", float("-inf")) <= v < slots.get("max_amt", float("inf")):
            hit.append(slots["labels"].get(name, name) if slots.get("labels") else name)
            amt += v
    if hit:
        a["_agency"] = "; ".join(dict.fromkeys(hit))
        a["_amt"] = round(amt, 2)
        return a
    return None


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
    if m.get("date"):  # canonical signal date (spec fix-signal-dates C1): always YYYY-MM-DD, or '' when unreadable
        r["date"] = parse_date(a.get(m["date"]))
    if s.get("tag_only"):
        r["tag_only"] = True
    for flag in ("owner_match", "zip_level", "govbank_exempt"):
        if s.get(flag):
            r[flag] = True
    if s.get("units_max"):
        r["units_max"], r["units_min"] = s["units_max"], s.get("units_min", 1)
    return r


def keep(r, s):
    """A signal needs a parcel id, or an address when the source publishes none (matched by address in score)."""
    if s.get("owner_match"):  # joined to parcels by owner name + location in score.run
        return bool(r.get("name"))
    if s.get("zip_level"):  # area-level: applies to every parcel in the ZIP
        return str(r.get("zip") or "").isdigit()
    return bool(r["tag"] or (s.get("addr_only") and r["addr"] and r["addr"][:1].isdigit()))


def csv_urls(s):
    """A CSV url may carry {year}: this calendar year and the previous `years`-1 (default 2)."""
    u = s["url"]
    if "{year}" not in u:
        return [u]
    y = dt.date.today().year
    return [u.replace("{year}", str(y - k)) for k in range(s.get("years", 2))]


def source_rows(s):
    """Rows from one signal source: an ArcGIS layer (default), a CSV download, or a parsed official notice."""
    kind = s.get("kind", "arcgis")
    if kind == "arcgis":
        sl = s.get("slots")
        flds = [v for v in s["map"].values() if v and not v.startswith("_")]
        kw = dict(page=s.get("page", 2000), order=s.get("order", "OBJECTID"), paging=s.get("paging", "offset"), timeout=s.get("timeout", 120))  # "timeout": slow hosted layers (Detroit blight_tickets pages take 15-45 s)
        if not sl:
            yield from arcgis(s["url"], since(s.get("where", "1=1")), ",".join(dict.fromkeys(flds)), **kw)
            return
        # one narrow query per slot: asking for all 50 slot columns (or OR-ing the 25 slots) makes the server take
        # ~10-25 s a page; one slot's two columns take ~2 s for the whole slot. A row with two matching slots yields twice.
        inn = ",".join("'%s'" % x.replace("'", "''") for x in sl["match"])
        for i in range(1, sl["n"] + 1):
            where = "%s IN (%s)" % (sl["name"] % i, inn)
            if s.get("where"):
                where = "(%s) AND %s" % (since(s["where"]), where)
            one = {**sl, "n": i}  # only slot i's columns are on the row; lower slots read as empty
            for a in arcgis(s["url"], where, ",".join(dict.fromkeys(flds + [sl["name"] % i, sl["amt"] % i])), **kw):
                a = slot_rows(a, one)
                if a is not None:
                    yield a
    elif kind == "csv":
        import csv, io, re
        from ..util import fetch_text
        urls = csv_urls(s)
        rx = {k: re.compile(v, re.I) for k, v in s.get("filter_re", {}).items()}
        today = dt.date.today().isoformat()
        got = 0
        for i, url in enumerate(urls):
            try:
                text = fetch_text(url, timeout=180)
            except Exception:  # noqa: BLE001  a calendar-year file that is not posted yet (404) is skipped; the first must exist
                if i == 0 and len(urls) == 1:
                    raise
                continue
            got += 1
            rd = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
            need = {c for c in s.get("join", {}).get("addr", [])} | set(s.get("filter", {})) | set(rx) | set(s.get("empty", [])) | set(s.get("before_today", []))
            if not need.issubset(rd.fieldnames or []):
                raise RuntimeError(f"CSV schema changed; missing {sorted(need - set(rd.fieldnames or []))}")
            for a in rd:
                if not all(str(a.get(k) or "").strip() in v for k, v in s.get("filter", {}).items()):
                    continue
                if not all(r.search(a.get(k) or "") for k, r in rx.items()):
                    continue
                if any(str(a.get(k) or "").strip() for k in s.get("empty", [])):
                    continue  # e.g. an approval with a close date is finished, not abandoned
                if not all(re.fullmatch(r"\d{4}-\d\d-\d\d", str(a.get(k) or "")[:10]) and str(a[k])[:10] < today for k in s.get("before_today", [])):
                    continue
                if s.get("join"):
                    a["_addr"] = " ".join(str(a.get(c) or "").strip() for c in s["join"]["addr"] if str(a.get(c) or "").strip())
                yield a
        if not got:
            raise RuntimeError("CSV: no file could be fetched")
    elif kind == "socrata":  # anonymous SODA reads (no app token), e.g. LADBS code cases on data.lacity.org
        from .socrata import socrata
        cols = list(dict.fromkeys([v for k, v in s["map"].items() if v and v != "_addr"] + s.get("join", {}).get("addr", [])))
        for a in socrata(resolve_url(s), since(s.get("where", "")), ",".join(cols), page=s.get("page", 5000), order=s.get("order", ":id")):
            if s.get("join"):
                a["_addr"] = " ".join(str(a.get(c) or "").strip() for c in s["join"]["addr"] if str(a.get(c) or "").strip())
            yield a
    elif kind == "irs_revocations":  # IRS auto-revocation list (owner-name join; see irs.py)
        from . import irs
        yield from irs.revocations(s)
    elif kind == "oc_tax_notice":
        from ..util import fetch
        from ..pilot import tax
        spec = next(n for n in tax.NOTICES if n["id"] == s["notice"])
        for r in tax.parse_power(fetch(s["url"] if s.get("url") else spec["url"], timeout=120), spec):
            yield r
    else:
        raise RuntimeError(f"unknown signal kind {kind}")


def layer_edit_date(url):
    """The layer's last edit date (ArcGIS editingInfo.lastEditDate, epoch ms) as YYYY-MM-DD, or '' if it has none."""
    try:
        d = fetch_json(url + ("&" if "?" in url else "?") + "f=json", timeout=60, retries=2)
        return parse_date((d.get("editingInfo") or {}).get("lastEditDate"))
    except Exception as e:  # noqa: BLE001  a fallback date never fails the pull
        print(f"::warning title=layer edit date::{url[-70:]}: {str(e)[:120]}", flush=True)
        return ""


def first_seen_key(r):
    return "|".join((r["sig"], r["tag"] or r["addr"], str(r.get("case") or "")))


def date_fallback(s, rows, seen, today):
    """Rows of a layer with no date field of its own (spec C3). "date_fallback": "edit" stamps the layer's last edit date
    (weak: the layer, not the case); "first_seen" stamps the first run a (signal, tag or address, case) pair appeared in,
    kept in data/<market>/first_seen.json (engine-written). Rows that have a date are untouched; fallback rows carry
    date_src so the UI and the analyst can tell them apart."""
    mode = s.get("date_fallback")
    if not mode:
        return
    edit = layer_edit_date(s["url"]) if mode == "edit" and s.get("kind", "arcgis") == "arcgis" else ""
    for r in rows:
        if r.get("date"):
            continue
        d = edit if mode == "edit" else seen.setdefault(first_seen_key(r), today)
        if d:
            r["date"], r["date_src"] = d, mode


def ranged_rows(s, shared):
    """Fetch a shared ArcGIS query once and apply the configured string range locally (Detroit blight_tickets)."""
    spec = s.get("local_range")
    if not spec:
        yield from source_rows(s)
        return
    k = spec["group"]
    if k not in shared:
        try:
            shared[k] = list(source_rows(s))
        except Exception as e:  # noqa: BLE001  every slice of this group fails; do not repeat the same failed query
            shared[k] = e
    data = shared[k]
    if isinstance(data, Exception):
        raise data
    for a in data:
        v = a.get(spec["field"])
        if v is None:
            continue
        if "ge" in spec and v < spec["ge"]:
            continue
        if "lt" in spec and v >= spec["lt"]:
            continue
        yield a


def run(key):
    cfg = metros.METROS[key]
    out, failed = [], []
    shared = {}
    today = dt.date.today().isoformat()
    first_seen = {}                      # "sig|tag or addr|case" -> first run date, only for signals with date_fallback: first_seen
    fs_old, fs_names = load("first_seen.json", {}) or {}, set()
    for c in cfg["counties"]:
        for s in c.get("signals", []):
            src = f"signal:{c['name']}:{s.get('source', s['name'])}"
            n_trip = len(util.TRIPPED.get(util.MARKET, []))
            try:
                got = [r for r in (row(a, s) for a in ranged_rows(s, shared)) if keep(r, s)]
                if s.get("date_fallback") == "first_seen":
                    fs_names.add(s["name"])
                    seen = {k: v for k, v in fs_old.items() if k.split("|", 1)[0] == s["name"]}
                    date_fallback(s, got, seen, today)
                    first_seen.update({first_seen_key(r): seen[first_seen_key(r)] for r in got if r.get("date_src") == "first_seen"})
                else:
                    date_fallback(s, got, {}, today)
                out += got
                print(f"{key} signals: {src} {len(got)} rows", flush=True)
                if source_check(src, len(got), allow_empty=s.get("allow_empty", False)):
                    failed.append(s["name"])
            except Exception as e:  # noqa: BLE001  keep pulling the other layers, but the guard trips the market (no silent partial)
                source_check(src, 0, error=e)
                failed.append(s["name"])
            if s.get("optional") and s["name"] in failed:
                # descriptive (tag-only) layers: the failure stays recorded in sources.json, but it does not hold back
                # the hot list built from the strong layers
                print(f"::warning title={key} optional signal failed::{src}", flush=True)
                failed.remove(s["name"])
                del util.TRIPPED.get(util.MARKET, [])[n_trip:]
    if failed and not out:
        raise RuntimeError(f"{key}: every signal source failed: {failed}")
    save("signals.json.gz", out)
    if fs_names:  # keep other signals' history; this run's first_seen signals are replaced by the pairs still present
        save("first_seen.json", {**{k: v for k, v in fs_old.items() if k.split("|", 1)[0] not in fs_names}, **first_seen})
    for c in cfg["counties"]:
        if c.get("heatmap"):
            try:
                heatmap(c["heatmap"])
            except Exception as e:  # noqa: BLE001  an area-level aggregate never blocks the lead list
                print(f"::warning title={key} heatmap failed::{str(e)[:200]}", flush=True)
    if failed:
        raise RuntimeError(f"{key}: signal sources failed the row guard: {failed} (previous leads.json is kept)")
    return len(out)


def heatmap(h):
    """ZIP-level 311 aggregate (no parcel join, no reporter data): counts by ZIP and request type over the last
    h['days'] days, written to data/<market>/heatmap_311.json. Socrata sources are grouped server-side; CSV sources
    (San Diego Get It Done) are read and counted here."""
    days = h.get("days", 90)
    start = (dt.date.today() - dt.timedelta(days=days)).isoformat()
    counts = defaultdict(Counter)
    if h.get("kind") == "socrata":
        from .socrata import socrata
        types = ",".join("'%s'" % t.replace("'", "''") for t in h["types"])
        where = "%s >= '%s' AND %s IN (%s)" % (h["date"], start, h["type"], types)
        sel = "%s AS z, %s AS t, count(*) AS n" % (h["zip"], h["type"])
        from ..util import fetch_json
        import urllib.parse
        q = {"$select": sel, "$where": where, "$group": "%s, %s" % (h["zip"], h["type"]), "$limit": 50000}
        for r in fetch_json(h["url"] + "?" + urllib.parse.urlencode(q), timeout=180):
            z = str(r.get("z") or "")[:5]
            if z.isdigit():
                counts[z][r["t"]] += int(r["n"])
    else:
        import csv, io
        from ..util import fetch_text
        for url in h["urls"]:
            for r in csv.DictReader(io.StringIO(fetch_text(url, timeout=600).lstrip("\ufeff"))):
                if str(r.get(h["date"]) or "")[:10] >= start and r.get(h["type"]) in h["types"]:
                    z = str(r.get(h["zip"]) or "")[:5]
                    if z.isdigit():
                        counts[z][r[h["type"]]] += 1
    zips = [{"zip": z, "total": sum(c.values()), "by_type": dict(c.most_common())} for z, c in counts.items()]
    zips.sort(key=lambda x: (-x["total"], x["zip"]))
    out = {"as_of": dt.date.today().isoformat(), "window_days": days, "since": start, "source": h["source"],
           "types": h["types"], "total": sum(x["total"] for x in zips), "zips": zips}
    save("heatmap_311.json", out)
    print(f"heatmap_311: {out['total']} requests in {len(zips)} ZIPs since {start}", flush=True)
    return out
