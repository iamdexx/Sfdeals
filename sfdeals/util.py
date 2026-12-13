import json, re, socket, ssl, time, urllib.error, urllib.request, urllib.parse, gzip, os
from pathlib import Path

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MARKET = "sf"


def set_market(m):
    """Select which data/<market>/ directory save() and load() use."""
    global MARKET
    MARKET = m
    reset_host_timeouts(m)  # host skips last for one market run only


def market_dir():
    return DATA / MARKET


# public-record hosts allowed to be read through an expired/invalid TLS cert (read-only, no credentials)
CERT_LENIENT_HOSTS = ("siouxfalls.gov",)


def _cert_lenient(url):
    host = urllib.parse.urlparse(url).hostname or ""
    return any(host == h or host.endswith("." + h) for h in CERT_LENIENT_HOSTS)


def strip_default_port(url):
    """https://host:443/x -> https://host/x (and http :80). Some signed-URL hosts (the AWS S3 links that data.boston.gov
    redirects to) sign the Host header without the port, and urllib sends the port when the redirect Location has one,
    which makes S3 answer 403."""
    p = urllib.parse.urlsplit(url)
    if p.username is None and (p.scheme, p.port) in (("https", 443), ("http", 80)):
        host = p.hostname if ":" not in (p.hostname or "") else "[%s]" % p.hostname
        return urllib.parse.urlunsplit(p._replace(netloc=host))
    return url


class _PortlessRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, strip_default_port(newurl))


# Per-run host skip: once a source on a host ends in a connection or read timeout (after its retries), every later
# request to that host in the same market run fails at once instead of waiting through the same timeouts again.
# Kansas City (maps2.kcmo.org) spent ~6 min per source x 6 sources = 37 min this way. HTTP errors (403, 404, 500, 504)
# are not timeouts and never trigger the skip. Reset when a market run starts (set_market).
TIMED_OUT_HOSTS = {}  # market -> {host: the timeout error text that triggered the skip}


class HostTimedOut(RuntimeError):
    """A later source on a host that already timed out in this run; recorded as a failed source."""


def reset_host_timeouts(market=None):
    TIMED_OUT_HOSTS.pop(market or MARKET, None)


def _is_timeout(e):
    if isinstance(e, urllib.error.HTTPError):  # an HTTP answer came back: not a timeout
        return False
    if isinstance(e, (TimeoutError, socket.timeout)):
        return True
    reason = getattr(e, "reason", None)
    if isinstance(reason, (TimeoutError, socket.timeout)):
        return True
    return "timed out" in str(e).lower()


def _host(url):
    return (urllib.parse.urlsplit(url).hostname or "").lower()


def fetch(url, data=None, headers=None, timeout=60, retries=3):
    host = _host(url)
    prior = TIMED_OUT_HOSTS.get(MARKET, {}).get(host)
    if prior is not None:
        raise HostTimedOut(f"skipped: host {host} already timed out earlier in this run ({prior}); not retried")
    try:
        return _fetch(url, data, headers, timeout, retries)
    except Exception as e:
        if _is_timeout(e):
            TIMED_OUT_HOSTS.setdefault(MARKET, {})[host] = f"{type(e).__name__}: {str(e)[:120]}"
            print(f"::warning title={MARKET} host timed out::{host}: {str(e)[:120]}; later sources on this host are skipped this run", flush=True)
        raise


def _fetch(url, data=None, headers=None, timeout=60, retries=3):
    h = {"User-Agent": UA, "Accept": "*/*"}
    if headers:
        h.update(headers)
    body = urllib.parse.urlencode(data).encode() if isinstance(data, dict) else data
    last = None
    ctx = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, data=body, headers=h)
            with urllib.request.build_opener(_PortlessRedirect, urllib.request.HTTPSHandler(context=ctx)).open(req, timeout=timeout) as r:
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
    """Read-only text proxy for pages behind a bot challenge."""
    return fetch_text("https://r.jina.ai/" + url, headers={"Accept": "text/plain"})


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
GOVBANK = re.compile(r"\b(BANK|CITY OF|COUNTY|STATE OF|USA|UNITED STATES|HOUSING|AUTHORITY|SCHOOL|CHURCH|FEDERAL|CREDIT UNION|MORTGAGE|HUD|FANNIE|FREDDIE|VETERANS|LAND REUTILIZATION|LRA|LCRA|SLDC|LAND CLEARANCE|METROPOLITAN SEWER|MSD|REDEVELOPMENT CORP)\b", re.I)


# ---- source health guards (no more warn-and-carry-on) ---------------------------------------------
# Every source pull records its row count in data/<market>/sources.json. A source that errors, returns 0 rows,
# or drops more than DROP_LIMIT versus its last non-zero count "trips" the market: score keeps the previous
# leads.json (stamped stale_since) and the run exits non-zero so the Actions job goes red.
DROP_LIMIT = 0.5
TRIPPED = {}  # market -> list of problems this run
SEEN = {}  # market -> {source name: times checked this run}; configs may list two layers under one name


def _sources_path():
    return market_dir() / "sources.json"


def source_check(name, rows, error=None, allow_empty=False):
    """Record a source's result and return a problem string (or None). allow_empty=True is for lists that are
    legitimately empty between postings (e.g. a sale list published two weeks before each sale): zero rows
    is logged as a warning, not a failure."""
    import datetime as _dt
    seen = SEEN.setdefault(MARKET, {})
    seen[name] = seen.get(name, 0) + 1
    if seen[name] > 1:  # e.g. two county parcel layers or two 'vacant' layers: give each its own baseline (config order is stable)
        name = f"{name}#{seen[name]}"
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
        try:  # bring an old kept file up to the current scoring contract (clamp, nfam, last_sig, tie-break order)
            import copy
            from .metro.kept import normalize_kept
            prev = normalize_kept(copy.deepcopy(prev), MARKET)
        except Exception as e:  # noqa: BLE001  never lose the stale stamp because normalizing failed
            print(f"{MARKET} kept leads.json not normalized: {str(e)[:200]}", flush=True)
        save("leads.json", prev)
    raise RuntimeError(f"{MARKET} score: {reason}; kept previous leads.json ({prev.get('hot', 0)} hot), marked stale")


SCORE_MAX = 100


def publish_scores(leads):
    """Clamp the published score to 0-100 and keep the raw sum as score_raw (only on leads that were above 100).
    Call AFTER sorting and capping: ranking, the hot[:N] cut and the KEEP rescue all stay on the raw sum, so the
    published set does not change; only the number shown does. Mutates and returns leads."""
    for l in leads:
        if l["score"] > SCORE_MAX:
            l["score_raw"] = l["score"]
            l["score"] = SCORE_MAX
    return leads
