import json, re, ssl, time, urllib.request, urllib.parse, gzip, os
from pathlib import Path

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MARKET = "sf"


def set_market(m):
    """Select which data/<market>/ directory save() and load() use."""
    global MARKET
    MARKET = m


def market_dir():
    return DATA / MARKET


# public-record hosts allowed to be read through an expired/invalid TLS cert (read-only, no credentials)
CERT_LENIENT_HOSTS = ("siouxfalls.gov",)


def _cert_lenient(url):
    host = urllib.parse.urlparse(url).hostname or ""
    return any(host == h or host.endswith("." + h) for h in CERT_LENIENT_HOSTS)


def fetch(url, data=None, headers=None, timeout=60, retries=3):
    h = {"User-Agent": UA, "Accept": "*/*"}
    if headers:
        h.update(headers)
    body = urllib.parse.urlencode(data).encode() if isinstance(data, dict) else data
    last = None
    ctx = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, data=body, headers=h)
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
            if ctx is None and "CERTIFICATE_VERIFY_FAILED" in str(e) and _cert_lenient(url):
                # public records behind an expired government cert: read anyway, nothing secret is sent
                ctx = ssl._create_unverified_context()
                continue
            time.sleep(2 * (i + 1))
    raise last


def fetch_json(url, **kw):
    return json.loads(fetch(url, **kw).decode("utf-8", "replace"))


def fetch_text(url, **kw):
    return fetch(url, **kw).decode("utf-8", "replace")


def via_proxy(url):
    """Disabled 2026-12-11. This used to route pages that serve a bot challenge (CAPTCHA) through a
    third-party text proxy (r.jina.ai). SF Deals never gets around anti-bot protections: if a public
    page blocks scripts, the source is marked manual/blocked and filled by hand or by a records
    request instead. Kept as a hard error so nothing can quietly re-enable the bypass."""
    raise RuntimeError("via_proxy is disabled: we do not bypass bot challenges (%s)" % url)


def health(name, rows, status="ok", reason="", **extra):
    """Record per-source health in data/<market>/health.json so a 0-row result is never silent.
    status: ok | empty (source says there is nothing right now) | failed (parser or fetch broke)
    | stale (data is older than it should be) | manual (no automated pull; filled by hand)."""
    h = load("health.json", {}) or {}
    h[name] = {"rows": rows, "status": status, "reason": reason,
               "checked": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), **extra}
    save("health.json", h)
    return h[name]


class EmptySource(RuntimeError):
    """A scraper returned 0 rows where rows are expected. Raised so the step counts as failed and
    the previous good file is kept instead of being overwritten with an empty list."""


def save(name, obj):
    d = market_dir()
    d.mkdir(parents=True, exist_ok=True)
    p = d / name
    if name.endswith(".gz"):
        with gzip.open(p, "wt", encoding="utf-8") as f:
            json.dump(obj, f, separators=(",", ":"))
    else:
        p.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
    return p


def load(name, default=None):
    p = market_dir() / name
    if not p.exists():
        return default
    if name.endswith(".gz"):
        with gzip.open(p, "rt", encoding="utf-8") as f:
            return json.load(f)
    return json.loads(p.read_text())


SUFFIX = {
    "STREET": "ST", "AVENUE": "AVE", "AV": "AVE", "DRIVE": "DR", "ROAD": "RD", "LANE": "LN",
    "COURT": "CT", "CIRCLE": "CIR", "PLACE": "PL", "BOULEVARD": "BLVD", "TRAIL": "TRL",
    "TERRACE": "TER", "PARKWAY": "PKWY", "HIGHWAY": "HWY", "WAY": "WAY",
}
_TAIL = re.compile(r"[,.]?\s*(SIOUX FALLS|SFSD|SF|S\.F\.|HARRISBURG|TEA|BRANDON|ST LOUIS|SAINT LOUIS|ST\.? LOUIS|FLORISSANT|FERGUSON|KIRKWOOD|UNIVERSITY CITY|AFFTON|HAZELWOOD|MARYLAND HEIGHTS|CHESTERFIELD)?,?\s*(SD|S\.D\.|SOUTH DAKOTA|MO|MISSOURI)?\s*\d{5}(-\d{4})?\s*$", re.I)
_UNIT = re.compile(r"\s+(APT|UNIT|#|STE|SUITE|LOT)\s*\S+$", re.I)


DIRS = {"NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W"}


def norm_addr(a):
    """Normalise a situs address to the city GIS style: '1400 E 24TH ST'.
    Directionals are only abbreviated right after the house number or at the end,
    so '3008 S WEST AVE' keeps WEST as the street name."""
    if not a:
        return ""
    a = a.upper().replace(".", "").replace(",", " ")
    a = _TAIL.sub("", a)
    a = _UNIT.sub("", a)
    parts = re.sub(r"\s+", " ", a).strip().split(" ")
    if len(parts) > 2 and parts[1] in DIRS:
        parts[1] = DIRS[parts[1]]
    if len(parts) > 2 and parts[1] == "SAINT":
        parts[1] = "ST"
    if len(parts) > 2 and parts[-1] in DIRS:
        parts[-1] = DIRS[parts[-1]]
    if len(parts) > 2 and parts[-1] in SUFFIX:
        parts[-1] = SUFFIX[parts[-1]]
    elif len(parts) > 3 and parts[-1] in DIRS.values() and parts[-2] in SUFFIX:
        parts[-2] = SUFFIX[parts[-2]]
    return " ".join(parts)


ENTITY = re.compile(r"\b(LLC|L\.L\.C|INC|CORP|CO\b|LP|LLP|TRUST|TR\b|BANK|CHURCH|CITY OF|COUNTY|STATE OF|USA|HOUSING|AUTHORITY|ASSOC|PARTNERS|PROPERTIES|HOLDINGS|DEVELOPMENT|HOMES|CONSTRUCTION|BUILDERS)\b", re.I)
GOVBANK = re.compile(r"\b(BANK|CITY OF|COUNTY|STATE OF|USA|UNITED STATES|HOUSING|AUTHORITY|SCHOOL|CHURCH|FEDERAL|CREDIT UNION|MORTGAGE|HUD|FANNIE|FREDDIE|VETERANS|LAND REUTILIZATION|LRA|LCRA|SLDC|LAND CLEARANCE|METROPOLITAN SEWER|MSD|REDEVELOPMENT CORP|LAND BANK|GSPDC|PROPERTY DEVELOPMENT CORP)\b", re.I)


# ---- source health guards (no more warn-and-carry-on) ---------------------------------------------
# Every source pull records its row count in data/<market>/sources.json. A source that errors, returns 0 rows,
# or drops more than DROP_LIMIT versus its last non-zero count "trips" the market: score keeps the previous
# leads.json (stamped stale_since) and the run exits non-zero so the Actions job goes red.
DROP_LIMIT = 0.5
TRIPPED = {}  # market -> list of problems this run


def _sources_path():
    return market_dir() / "sources.json"


def source_check(name, rows, error=None, allow_empty=False):
    """Record a source's result and return a problem string (or None). allow_empty=True is for lists that are
    legitimately empty between postings (e.g. a sale list published two weeks before each sale): zero rows
    is logged as a warning, not a failure."""
    import datetime as _dt
    p = _sources_path()
    hist = json.loads(p.read_text()) if p.exists() else {}
    prev = hist.get(name, {})
    now = _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    last = prev.get("last_nonzero_rows") or 0
    problem = None
    if error is not None:
        problem = f"{name}: error: {str(error)[:200]}"
    elif rows == 0 and not allow_empty:
        problem = f"{name}: 0 rows (last non-zero {last} at {prev.get('last_nonzero_at') or 'never'})"
    elif rows and last and rows < last * (1 - DROP_LIMIT):
        problem = f"{name}: {rows} rows, down more than {int(DROP_LIMIT * 100)}% from {last}"
    rec = {"rows": rows, "error": str(error)[:200] if error is not None else None, "fetched_at": now,
           "allow_empty": allow_empty, "status": "failed" if problem else ("empty-ok" if rows == 0 else "ok"),
           "last_nonzero_rows": rows if rows else last, "last_nonzero_at": now if rows else prev.get("last_nonzero_at")}
    if problem and rows and error is None:  # a sharp drop keeps the old baseline so the next run is compared fairly
        rec["last_nonzero_rows"], rec["last_nonzero_at"] = last, prev.get("last_nonzero_at")
    hist[name] = rec
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(hist, indent=1, sort_keys=True) + "\n")
    if problem:
        TRIPPED.setdefault(MARKET, []).append(problem)
        print(f"::error title={MARKET} source guard::{problem}", flush=True)
    elif rows == 0:
        print(f"::warning title={MARKET} empty source::{name}: 0 rows (allowed empty)", flush=True)
    return problem


def tripped(market=None):
    return TRIPPED.get(market or MARKET, [])


def keep_previous_leads(reason):
    """Keep the last good leads.json, stamp it stale, and fail the step loudly."""
    import datetime as _dt
    prev = load("leads.json", {}) or {}
    if prev:
        prev.setdefault("stale_since", prev.get("updated") or _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
        prev["stale_reason"] = reason[:300]
        save("leads.json", prev)
    raise RuntimeError(f"{MARKET} score: {reason}; kept previous leads.json ({prev.get('hot', 0)} hot), marked stale")
