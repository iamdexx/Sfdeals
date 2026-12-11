"""Minnehaha County delinquent tax list. Published every December as a legal notice PDF
(the county does not host it; local papers do). URLs live in config.json.

Each year entry is {"year", "url"} or, before the list is posted, {"year", "url": "", "candidates": [...]}:
candidate URLs are probed once per run (one GET each) and the first real PDF is used, so the new
list comes in on its own if it lands on a guessed path. Otherwise someone pastes the link into url.

Staleness alert: the list for year Y is due by config "delinquent_due" (MM-DD, default 12-31) of
year Y. Past that date without a parsed list for Y, health.json gets status "stale" and the run prints
a GitHub Actions ::warning:: so it shows on the workflow summary. A PDF that parses to 0 rows fails
the step (EmptySource) and the previous delinquent.json is kept."""
import datetime as dt, json, re
from .util import fetch, save, health, EmptySource, ROOT

ROW = re.compile(r"^(.*?)\s+(\d{6})\s+\$([\d,]+\.\d\d)\s*(.*)$")
SECTION = re.compile(r"\*\*\s*([^*]+?)\s*\*\*")


def parse_pdf(data):
    import fitz  # pymupdf
    doc = fitz.open(stream=data, filetype="pdf")
    text = "\n".join(p.get_text() for p in doc)
    out, section = [], ""
    for line in text.splitlines():
        line = line.strip()
        s = SECTION.search(line)
        if s:
            section = s.group(1).strip()
            continue
        m = ROW.match(line)
        if m:
            out.append({"owner": m.group(1).strip(), "cid": m.group(2), "amount": float(m.group(3).replace(",", "")),
                        "legal": m.group(4).strip(), "section": section})
    return out


def resolve(src, get=fetch):
    """(url, pdf bytes) for a year entry, probing candidates when url is blank. (None, None) if not posted."""
    for url in ([src["url"]] if src.get("url") else src.get("candidates", [])):
        try:
            data = get(url, timeout=60, retries=1)
        except Exception:  # noqa: BLE001  404 = not posted yet
            continue
        if data[:5] == b"%PDF-":
            return url, data
    return None, None


def due_year(today, due="12-31"):
    """Newest list year that should already be out on `today`."""
    m, d = (int(x) for x in due.split("-"))
    return today.year if today >= dt.date(today.year, m, d) else today.year - 1


def run(today=None, get=fetch):
    today = today or dt.date.today()
    cfg = json.loads((ROOT / "config.json").read_text())
    out, years, missing = [], [], []
    for src in cfg.get("delinquent_pdfs", []):
        url, data = resolve(src, get)
        if not data:
            missing.append(src["year"])
            continue
        rows = parse_pdf(data)
        if not rows:
            health("delinquent", 0, "failed", "%s PDF parsed to 0 rows: %s" % (src["year"], url))
            raise EmptySource("delinquent: %s PDF parsed to 0 rows (%s)" % (src["year"], url))
        for r in rows:
            r["year"] = src["year"]
        out.extend(rows)
        years.append(src["year"])
    if not out:
        health("delinquent", 0, "failed", "no delinquent PDF could be read (missing years %s)" % missing)
        raise EmptySource("delinquent: no PDF could be read")
    save("delinquent.json", out)
    want, newest = due_year(today, cfg.get("delinquent_due", "12-31")), max(years)
    if newest < want:
        msg = "newest delinquent tax list is %d; the %d list was due by %s-%s. Add its PDF url to config.json" % (
            newest, want, want, cfg.get("delinquent_due", "12-31"))
        print("::warning title=Stale delinquent tax list::" + msg)
        health("delinquent", len(out), "stale", msg, newest_year=newest, pending=missing)
    else:
        health("delinquent", len(out), "ok", newest_year=newest, pending=missing)
    return len(out)


if __name__ == "__main__":
    print(run())
