"""Plain bulk-file downloads for area/owner-level sources (IRS revocation list, CDE school enrollment): stream to a
temp file, honour If-Modified-Since, never follow a bot-challenge page. No account, key or cookie jar."""
import datetime as dt
import http.client
import os
import random
import tempfile
import time
import urllib.error
import urllib.request
from email.utils import parsedate_to_datetime
from ..util import UA


class Challenged(RuntimeError):
    """A bot-challenge / WAF page came back instead of the data file: stop, never work around it."""


def download(url, last_modified=None, timeout=600):
    """GET url into a temp file. Returns (path, Last-Modified) or (None, last_modified) on 304."""
    h = {"User-Agent": UA, "Accept": "*/*"}
    if last_modified:
        h["If-Modified-Since"] = last_modified
    req = urllib.request.Request(url, headers=h)
    for attempt in range(3):
        try:
            r = urllib.request.urlopen(req, timeout=timeout)
            break
        except urllib.error.HTTPError as e:
            if e.code == 304:
                return None, last_modified
            raise  # 404 (file not posted yet), 403...: report as is, never retried around
        except (urllib.error.URLError, ConnectionError, TimeoutError, http.client.HTTPException):
            if attempt == 2:  # servers that shed parallel bulk downloads (seven markets start together): back off, then give up
                raise
            time.sleep(20 * (attempt + 1) + random.random() * 20)
    with r:
        ctype = (r.headers.get("Content-Type") or "").lower()
        if "waf" in r.geturl().lower() or "text/html" in ctype:
            raise Challenged(f"{url}: got an HTML/challenge page ({r.geturl()[:80]}) instead of the data file")
        fd, path = tempfile.mkstemp(prefix="sfdeals-bulk-")
        with os.fdopen(fd, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        return path, r.headers.get("Last-Modified") or last_modified


def fresh(cache, max_age_days, **same):
    """True when a cached derived table is young enough and was built for the same parameters."""
    if not cache or any(cache.get(k) != v for k, v in same.items()):
        return False
    try:
        age = dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(cache["fetched_at"])
    except (KeyError, ValueError):
        return False
    return age < dt.timedelta(days=max_age_days)


def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def last_modified_ts(v):
    try:
        return parsedate_to_datetime(v).timestamp()
    except Exception:  # noqa: BLE001
        return 0

