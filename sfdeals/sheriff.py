"""Minnehaha County sheriff mortgage foreclosure sales (upcoming + results).

SOURCE STATUS: MANUAL / BLOCKED (since 2026-12-11).
minnehahacounty.gov serves a bot challenge (SiteGround sg-captcha, HTTP 202) to scripts on these pages.
Until 2026-12-11 this step read them through a third-party text proxy (r.jina.ai), which got around
that challenge. SF Deals does not get around anti-bot protections, so the automated pull is off.

How the list gets in now: a person opens the two pages in a normal browser (or gets the list from the
sheriff's office by email/records request) and pastes the text into data/sf/sheriff-manual.txt:

    UPCOMING
    ### Wednesday, December 16th, 2026
    49CIV25-004911 PLAINTIFF VS DEFENDANT (ATTY). 5301 W PRITCHARD DR SFSD 57106. JUDGMENT AMT $237,153.14
    RESULTS
    ### Wednesday, December 2nd, 2026
    49CIV25-001111 BANK VS JOHN DOE (X). 100 N MAIN AVE SFSD 57104. JUDGMENT AMT $100,000.00 BID BY ...

run() parses that file. With no file it keeps the last sheriff.json and records status "manual" in
health.json (with how old the paste is), so the gap is visible instead of silent. See docs/sources.md."""
import os, re, time
from .util import save, load, norm_addr, health, market_dir

UPCOMING = "https://www.minnehahacounty.gov/dept/so/mortgageForeclosures/mortgageForeclosures.php"
RESULTS = "https://www.minnehahacounty.gov/dept/so/mortgageForeclosures/mortgageForeclosuresResults.php"
MANUAL_FILE = "sheriff-manual.txt"
STALE_DAYS = 10           # sales are weekly; a paste older than this is flagged stale
DATE = re.compile(r"(Monday|Tuesday|Wednesday|Thursday|Friday),\s+([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s+(\d{4})")
CASE = re.compile(r"(\d{2}CIV\d{2}-\d{4,6})\s+(.*?)\s+VS?\.?\s+(.*?)(?:\s*\(([^)]*)\))?\.\s+(.*?)\.\s+JUDGMENT AMT\s*\$?([\d,]+(?:\.\d\d)?)(.*)", re.I | re.S)
BID = re.compile(r"BID BY\s+(.*?)(?:\s+\$?([\d,]+(?:\.\d\d)?))?\s*$", re.I)
MONTHS = {m: i for i, m in enumerate("January February March April May June July August September October November December".split(), 1)}


def parse(text, kind):
    out, cur = [], None
    for line in text.splitlines():
        line = line.replace("**", "").strip().lstrip("#- ").strip()
        m = DATE.search(line)
        if m and len(line) < 60:
            cur = "%s-%02d-%02d" % (m.group(4), MONTHS.get(m.group(2), 0), int(m.group(3)))
            continue
        for c in CASE.finditer(line):
            rest = c.group(7).strip(" .")
            bid = BID.search(rest)
            out.append({
                "case": c.group(1), "plaintiff": c.group(2).strip(), "defendant": c.group(3).strip(),
                "attorney": (c.group(4) or "").strip(), "addr_raw": c.group(5).strip(), "addr": norm_addr(c.group(5)),
                "judgment": float(c.group(6).replace(",", "")), "sale_date": cur, "kind": kind,
                "bidder": (bid.group(1).strip() if bid else ""), "bid": float(bid.group(2).replace(",", "")) if bid and bid.group(2) else None,
                "note": rest if not bid else "",
            })
    return out


def split_manual(text):
    """'UPCOMING' / 'RESULTS' header lines split the paste; text before any header counts as upcoming."""
    parts, cur = {"upcoming": [], "result": []}, "upcoming"
    for line in text.splitlines():
        h = line.strip().upper()
        if h in ("UPCOMING", "RESULTS", "RESULT"):
            cur = "upcoming" if h == "UPCOMING" else "result"
            continue
        parts[cur].append(line)
    return "\n".join(parts["upcoming"]), "\n".join(parts["result"])


def run():
    p = market_dir() / MANUAL_FILE
    prev = load("sheriff.json", {"upcoming": [], "results": []}) or {"upcoming": [], "results": []}
    if not p.exists():
        health("sheriff", len(prev.get("upcoming", [])), "manual",
               "automated pull disabled: county page serves a bot challenge; paste the list into data/sf/%s" % MANUAL_FILE,
               source=UPCOMING)
        return len(prev.get("upcoming", [])), len(prev.get("results", []))
    age = (time.time() - os.path.getmtime(p)) / 86400
    up_txt, res_txt = split_manual(p.read_text())
    up, res = parse(up_txt, "upcoming"), parse(res_txt, "result")
    save("sheriff.json", {"upcoming": up, "results": res, "source": "manual", "pasted_days_ago": round(age, 1)})
    health("sheriff", len(up), "stale" if age > STALE_DAYS else "manual",
           "manual paste is %.0f days old" % age if age > STALE_DAYS else "manual paste", results=len(res))
    return len(up), len(res)


if __name__ == "__main__":
    print(run())
