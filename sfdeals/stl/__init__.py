"""St. Louis City + St. Louis County pullers."""
import time, urllib.parse
from ..util import fetch_json

CITY = "St. Louis City"
COUNTY = "St. Louis County"


def arcgis(url, where, fields, page=2000, order="OBJECTID", limit=1_000_000, paging="offset", timeout=120):
    """Yield attribute dicts from an ArcGIS layer, paging with resultOffset. POSTs the query so long
    where clauses (id lists) do not hit the GET url limit."""
    if paging == "id":  # keyset paging: servers that 400 on deep resultOffset still answer "id > last"
        yield from _arcgis_by_id(url, where, fields, page, order, limit, timeout)
        return
    offset = 0
    while offset < limit:
        body = urllib.parse.urlencode({"where": where, "outFields": fields, "returnGeometry": "false", "orderByFields": order,
                                       "resultOffset": offset, "resultRecordCount": page, "f": "json"}).encode()
        for attempt in range(4):  # county servers throw sporadic 400/500 pages on heavy where clauses
            d = fetch_json(f"{url}/query", data=body, timeout=timeout)
            if "error" not in d:
                break
            time.sleep(3 * (attempt + 1))
        if "error" in d:
            raise RuntimeError(d["error"])
        feats = d.get("features", [])
        for f in feats:
            yield f["attributes"]
        # a layer whose maxRecordCount is below `page` returns a short page with exceededTransferLimit=true;
        # stopping there silently truncated the pull to the first 1,000 rows
        if not feats or (len(feats) < page and not d.get("exceededTransferLimit")):
            break
        offset += len(feats)
        time.sleep(0.2)


def ms_date(v):
    if not v:
        return ""
    try:
        return time.strftime("%Y-%m-%d", time.gmtime(int(v) / 1000))
    except (TypeError, ValueError, OSError):
        return ""


def _arcgis_by_id(url, where, fields, page, idf, limit, timeout=120):
    flds = fields if fields == "*" or idf in fields.split(",") else f"{fields},{idf}"
    last, n = None, 0
    while n < limit:
        w = where if last is None else f"({where}) AND {idf} > {last}"
        body = urllib.parse.urlencode({
            "where": w, "outFields": flds, "returnGeometry": "false", "orderByFields": idf,
            "resultRecordCount": page, "f": "json"}).encode()
        for attempt in range(4):
            d = fetch_json(f"{url}/query", data=body, timeout=timeout)
            if "error" not in d:
                break
            time.sleep(3 * (attempt + 1))
        if "error" in d:
            raise RuntimeError(d["error"])
        feats = d.get("features", [])
        for f in feats:
            yield f["attributes"]
        n += len(feats)
        if not feats or (len(feats) < page and not d.get("exceededTransferLimit")):
            break
        last = feats[-1]["attributes"][idf]
        time.sleep(0.2)
