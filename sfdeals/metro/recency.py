"""Data-recency flag for parcel layers that map a sale date (fix-stale-suspect-layers).

A second freshness dimension, separate from pull health: status.json keeps its status values and LAG_HOURS meaning.
After a market's parcel pull the engine already has every row, so the newest valid parcel sale_date (future dates are
already blanked by the shared future-date rule) costs no request. The layer's editingInfo.dataLastEditDate is read with
one metadata call per layer, at most once a day (cached in data/<m>/coverage.json), and only corroborates.

coverage.json (engine-written): newest_sale_date, layer_edited, recency, recency_checked.
status.json: per-market recency, copied by sfdeals.status. Markets without a parcel layer that maps a sale date get
no recency fields at all, so their files stay as they are."""
import datetime as dt
import json

from ..util import market_dir

OK_DAYS, WATCH_DAYS, EDIT_DAYS, MIN_DATED = 120, 270, 180, 50
FIELDS = ("newest_sale_date", "layer_edited", "recency", "recency_checked")


def newest_sale_date(parcels):
    """(newest valid 'YYYY-MM-DD' sale date, number of dated rows)."""
    ds = [p.get("sale_date") for p in parcels if p.get("sale_date")]
    return (max(ds) if ds else None), len(ds)


def _age(d, today):
    try:
        return (today - dt.date.fromisoformat(str(d)[:10])).days
    except (TypeError, ValueError):
        return None


def state(newest, dated, edited=None, today=None):
    today = today or dt.datetime.now(dt.timezone.utc).date()
    if not newest or dated < MIN_DATED:
        return "unknown"
    age = _age(newest, today)
    if age is None:
        return "unknown"
    eage = _age(edited, today) if edited else None
    if age > WATCH_DAYS or (eage is not None and eage > EDIT_DAYS and age > OK_DAYS):
        return "stale_suspect"
    if age > OK_DAYS:
        return "watch"
    return "ok"


def layer_edit_date(url, timeout=30):
    """editingInfo.dataLastEditDate (fallback lastEditDate) as 'YYYY-MM-DD', or None."""
    from ..util import fetch_json
    try:
        d = fetch_json(url + ("&" if "?" in url else "?") + "f=json", timeout=timeout, retries=1)
        e = (d or {}).get("editingInfo") or {}
        ms = e.get("dataLastEditDate") or e.get("lastEditDate")
        return dt.datetime.fromtimestamp(int(ms) / 1000, dt.timezone.utc).date().isoformat() if ms else None
    except Exception:  # noqa: BLE001  corroboration only: never fail a market for it
        return None


def _read(p):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return {}


def record(key, cfg, parcels, fetch_meta=layer_edit_date):
    """Write the recency fields to data/<key>/coverage.json. Returns the state, or None when no parcel layer maps a sale date."""
    specs = [c["parcels"] for c in cfg.get("counties", []) if "sale_date" in c["parcels"].get("map", {})
             or c["parcels"].get("sale_date_format") or c["parcels"].get("sale_date_parts")]
    if not specs:
        return None
    today = dt.datetime.now(dt.timezone.utc).date()
    p = market_dir() / "coverage.json"
    cov = _read(p) if p.exists() else {}
    if not isinstance(cov, dict):
        cov = {}
    newest, dated = newest_sale_date(parcels)
    edited = cov.get("layer_edited") if cov.get("recency_checked") == today.isoformat() and "layer_edited" in cov else "miss"
    if edited == "miss":
        edits = [e for e in (fetch_meta(s["url"]) for s in specs) if e]
        edited = max(edits) if edits else None
    cov.update({"newest_sale_date": newest, "layer_edited": edited, "recency": state(newest, dated, edited, today),
                "recency_checked": today.isoformat()})
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(cov, indent=1, sort_keys=True) + "\n")
    return cov["recency"]
