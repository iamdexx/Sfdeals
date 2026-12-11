"""Generic Socrata (SODA 2.x) reader, so metros whose data lives on a Socrata open data portal
(Cook County / Chicago, and many other cities) can be config entries like ArcGIS ones.

A parcel or signal spec is read through Socrata when it says "type": "socrata" or its url is a
.../resource/<4x4>.json endpoint. `where` is a SoQL $where clause (same shape as the ArcGIS where:
=, <>, IN ('a','b'), AND/OR, LIKE); `map` values are column names. No app token or account: anonymous
SODA requests are throttled but free, so pages are modest and paced. Rows come back as dicts of strings,
which parcels.row/num/sale_date already handle."""
import time, urllib.parse
from ..util import fetch_json
from ..stl import arcgis

PAUSE = 1.0   # seconds between pages: anonymous SODA pool, and data.lacity.org robots.txt asks Crawl-delay: 1


def is_socrata(spec):
    return spec.get("type") == "socrata" or "/resource/" in spec.get("url", "")


def socrata(url, where, fields, page=5000, order=":id", limit=2_000_000):
    """Yield row dicts from a SODA endpoint, paging with $limit/$offset on a stable $order."""
    offset = 0
    sel = fields if fields and fields != "*" else None
    while offset < limit:
        q = {"$limit": min(page, limit - offset), "$offset": offset, "$order": order}
        if where and where.strip() not in ("1=1", ""):
            q["$where"] = where
        if sel:
            q["$select"] = sel
        d = None
        for attempt in range(4):
            try:
                d = fetch_json(url + ("&" if "?" in url else "?") + urllib.parse.urlencode(q), timeout=120, retries=1)
                break
            except Exception:  # noqa: BLE001  429/5xx from the shared anonymous pool: back off
                if attempt == 3:
                    raise
                time.sleep(5 * (attempt + 1))
        if isinstance(d, dict) and d.get("error"):
            raise RuntimeError(d.get("message") or d)
        for r in d:
            yield r
        if len(d) < q["$limit"]:
            break
        offset += len(d)
        time.sleep(PAUSE)


def rows(spec, where, fields, **kw):
    """One entry point for parcel and signal pulls: Socrata or ArcGIS, chosen by the spec."""
    if is_socrata(spec):
        order = spec.get("order") or ":id"
        return socrata(spec["url"], where, fields, page=spec.get("page", 5000), order=order)
    return arcgis(spec["url"], where, fields, **kw)
