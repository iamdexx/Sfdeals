"""Lincoln County SD sheriff sales (CivicPlus calendar, category 27).

The plain list view (calendar.aspx?CID=27&view=list) now renders only the current month's widget and
leaves the event list empty, which is why this step silently saved 0 rows. The calendar's own date-range
search (calendar.aspx?startDate=..&enddate=..&CID=27) still renders every event server side:
title "Sheriff's Sale - <address>", date, and for finished sales the winning bidder. Case number,
parties and judgment are on each event's detail page (Calendar.aspx?EID=n), fetched one at a time
with the 10 s crawl delay the county's robots.txt asks for.

0 rows is treated as a failure (EmptySource): the county posts sales weeks ahead, so an empty
120-day window almost always means the page changed. The previous lincoln.json is kept."""
import datetime as dt, html, re, time
from .util import fetch_text, save, norm_addr, health, EmptySource

BASE = "https://www.lincolncountysd.gov"
SEARCH = BASE + "/calendar.aspx?Keywords=&startDate={start}&enddate={end}&CID=27"
DETAIL = BASE + "/Calendar.aspx?EID={eid}"
CRAWL_DELAY = 10          # robots.txt Crawl-delay for *
BACK_DAYS, AHEAD_DAYS = 30, 120
MAX_DETAILS = 25

EVENT = re.compile(r'id="eventTitle_(\d+)"[^>]*>\s*<span>(.*?)</span>.*?<div class="date">(.*?)</div>(.*?)(?=id="eventTitle_|\Z)', re.S | re.I)
DATE = re.compile(r"([A-Z][a-z]+)\s+(\d{1,2}),\s+(\d{4})")
TOWNS = r"SIOUX FALLS|SF|CANTON|LENNOX|TEA|HARRISBURG|WORTHING|BERESFORD|HUDSON|FAIRVIEW"
TOWN_TAIL = re.compile(r"[\s,.]+(?:(?:%s)\b[\s,.]*)?(?:SD|S\.D\.|SOUTH DAKOTA)?[\s,.]*(?:\d{5})?\s*$" % TOWNS, re.I)
CASE = re.compile(r"(41CIV\d{2}-\d{3,6})\s+(.*?)\s+vs?\.?\s+(.*?)\s*,?\s*Location:\s*(.*?)\.?\s+Judgment(?:\s+Amt)?:?\s*\$([\d,]+(?:\.\d\d)?)", re.I | re.S)
BID = re.compile(r"Winning Bid\s*\$([\d,]+(?:\.\d\d)?)", re.I)
MONTHS = {m: i for i, m in enumerate("January February March April May June July August September October November December".split(), 1)}


def text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s.replace("&nbsp;", " ").replace("&thinsp;", " ")))).strip()


def clean_addr(a):
    a = re.split(r",", a)[0] if re.search(r",\s*(%s)\b" % TOWNS, a, re.I) else a
    return norm_addr(TOWN_TAIL.sub("", a.strip()))


def parse_list(page):
    """Events from the date-range search page. Raises if the page no longer looks like the calendar."""
    if 'class="calendars' not in page:
        raise EmptySource("lincoln: calendar container missing, page layout changed")
    out = []
    for eid, title, date, rest in EVENT.findall(page):
        t, d = text(title), text(date)
        if "sheriff" not in t.lower():
            continue
        m = DATE.search(d)
        addr_raw = re.sub(r"^\[[^\]]*\]\s*", "", t)
        addr_raw = re.sub(r"(?i)^sheriff'?s sale\s*-\s*", "", addr_raw).strip()
        bid = BID.search(text(rest))
        out.append({"eid": eid, "sale_date": "%s-%02d-%02d" % (m.group(3), MONTHS.get(m.group(1), 0), int(m.group(2))) if m else "",
                    "cancelled": "CANCEL" in t.upper(), "addr_raw": addr_raw, "addr": clean_addr(addr_raw),
                    "bid": float(bid.group(1).replace(",", "")) if bid else None, "county": "LINCOLN"})
    return out


def parse_detail(page):
    m = CASE.search(text(page))
    if not m:
        return {}
    return {"case": m.group(1), "plaintiff": m.group(2).strip(), "defendant": m.group(3).strip(" ,"),
            "judgment": float(m.group(5).replace(",", ""))}


def run(today=None):
    today = today or dt.date.today()
    url = SEARCH.format(start=(today - dt.timedelta(days=BACK_DAYS)).strftime("%m/%d/%Y"),
                        end=(today + dt.timedelta(days=AHEAD_DAYS)).strftime("%m/%d/%Y"))
    try:
        events = parse_list(fetch_text(url, timeout=60, retries=4))
        if not events:
            raise EmptySource("lincoln: 0 sheriff sale events in a %d-day window" % (BACK_DAYS + AHEAD_DAYS))
    except Exception as e:
        health("lincoln", 0, "failed", str(e)[:300], url=url)
        raise
    iso = today.isoformat()
    for ev in [e for e in events if not e["cancelled"] and e["sale_date"] >= iso][:MAX_DETAILS]:
        time.sleep(CRAWL_DELAY)
        try:
            ev.update(parse_detail(fetch_text(DETAIL.format(eid=ev["eid"]), timeout=60, retries=4)))
        except Exception as e:  # noqa: BLE001  the list row is still a usable signal without the detail
            ev["detail_error"] = str(e)[:120]
    out = [{**e, "kind": "upcoming" if (e["sale_date"] >= iso and not e["cancelled"]) else ("cancelled" if e["cancelled"] else "result")}
           for e in events]
    save("lincoln.json", out)
    health("lincoln", len(out), "ok", upcoming=sum(e["kind"] == "upcoming" for e in out))
    return len(out)


if __name__ == "__main__":
    print(run())
