"""Echovita public city listings (https://www.echovita.com/us/obituaries/<st>/<city>).

robots.txt allows these pages (it only disallows PDFs, checkout, add/edit flows). Its terms forbid copying Echovita's
content; we keep facts only (name, city, death date, age) plus a link back, never obituary text or photos.
Polite: one request at a time, DELAY seconds apart, an identifying User-Agent, and we stop (never retry around) on
403/429/challenge pages."""
import datetime as dt
import html
import re
import time
import urllib.error
import urllib.request

BASE = "https://www.echovita.com"
UA = "SFDealsObituaryBot/1.0 (+https://github.com/iamdexx/Sfdeals; public listings, 1 req/s)"
DELAY = 1.0
ITEM = re.compile(r'<a class="text-name-obit-in-list[^"]*" href="(/us/obituaries/([a-z]{2})/([a-z0-9-]+)/([a-z0-9-]+)-(\d+))" title="Read the obituary of ([^"]+)">'
                  r'.*?text-info-obit-in-list[^>]*>(.*?)</p>', re.S)
DATE = re.compile(r'<span class="my-auto">\s*([A-Za-z]+ \d{1,2}, \d{4}|\d{4})\s*</span>')
AGE = re.compile(r'\((\d{1,3}) years old\)')


class Blocked(Exception):
    """The source refused automated access (403/429/challenge). The caller drops the source; we never work around it."""


def slug(city):
    return re.sub(r"[^a-z0-9]+", "-", city.lower()).strip("-")


def parse(page, city=""):
    out = []
    for url, st, cslug, _nslug, oid, name, info in ITEM.findall(page):
        m = DATE.search(info)
        died = None
        if m and "," in m.group(1):
            try:
                died = dt.datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()
            except ValueError:
                died = None
        a = AGE.search(info)
        out.append({"id": int(oid), "name": html.unescape(name).strip(), "city": city or cslug.replace("-", " ").title(), "city_slug": cslug,
                    "state": st.upper(), "died": died, "age": int(a.group(1)) if a else None, "url": BASE + url, "source": "echovita"})
    return out


_last = [0.0]


def get(url, timeout=30):
    wait = DELAY - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        if e.code in (403, 429, 503):
            raise Blocked(f"{url}: HTTP {e.code}") from e
        raise
    if "challenges.cloudflare.com" in body[:5000] or "<title>Just a moment" in body[:2000]:
        raise Blocked(f"{url}: bot challenge page")
    return body


def city_pages(state, city, known_ids, min_id=0, max_pages=60, getter=get, cutoff=None):
    """Newest-first listing pages for one city. Stops at an empty page, a page whose items are all already known
    (incremental nightly run), ids below min_id, a page where every listed death date is before `cutoff`, or max_pages."""
    found = []
    for n in range(1, max_pages + 1):
        url = f"{BASE}/us/obituaries/{state}/{slug(city)}" + (f"?page={n}" if n > 1 else "")
        body = getter(url)
        items = parse(body, city) if body else []
        items = [i for i in items if i["city_slug"] == slug(city)]
        if not items:
            break
        new = [i for i in items if i["id"] not in known_ids and i["id"] >= min_id]
        found += new
        if not new or min(i["id"] for i in items) < min_id:
            break
        dated = [i["died"] for i in items if i["died"]]
        if cutoff and len(dated) * 2 >= len(items) and max(dated) < cutoff:  # whole page died before the window
            break
    return found
