"""City of St. Louis sheriff land tax sale list. The PDF is only posted about two weeks before each sale;
in between the page links a placeholder ("Property-list-is-not-available-until-2-weeks-before-the-next-sale.pdf").

0 rows is only accepted when the page itself says so (classify()):
  empty  - only the placeholder is linked, or a linked PDF says "not available": genuinely between sales
  failed - a real property-list PDF is linked but parses to 0 parcels (parser broke), or the page links
           neither a list nor the placeholder (page layout changed). Raises EmptySource; landtax.json is kept.
The verdict goes to data/stl/health.json either way."""
import re
from ..util import fetch, fetch_text, save, norm_addr, health, EmptySource

PAGE = "https://www.stlouis-mo.gov/government/departments/sheriff/documents/current-land-tax-sale-properties.cfm"
PID = re.compile(r"\b(\d{11})\b")
ADDR = re.compile(r"\b(\d{2,5}(?:-\d{2,5})?\s+[A-Z][A-Z0-9 ]{2,40}?\s(?:AV|AVE|ST|BLVD|DR|PL|CT|LN|RD|TER|PKWY|WAY|CIR))\b")


def parse(text):
    out, seen = [], set()
    for line in text.splitlines():
        m = PID.search(line)
        if not m or m.group(1) in seen:
            continue
        a = ADDR.search(line.upper())
        seen.add(m.group(1))
        out.append({"pid": m.group(1), "addr": norm_addr(a.group(1)) if a else "", "line": line.strip()[:160]})
    return out


PLACEHOLDER = re.compile(r"not-available|not available", re.I)


def classify(page, pdf_texts):
    """(status, reason) for a run. pdf_texts: [(url, text, rows_parsed)] for every non-placeholder PDF."""
    links = re.findall(r'href="([^"]+\.pdf)"', page, re.I)
    placeholder = any(PLACEHOLDER.search(l) for l in links)
    real = [t for t in pdf_texts if not PLACEHOLDER.search(t[1][:400])]
    if any(n for _, _, n in real):
        return "ok", ""
    if real:
        return "failed", "property list PDF linked but 0 parcels parsed: %s" % real[0][0]
    if placeholder or pdf_texts:
        return "empty", "between sales: the sheriff only posts the list about 2 weeks before a sale"
    return "failed", "no property list or placeholder PDF linked; page layout may have changed"


def run():
    page = fetch_text(PAGE)
    links = [l for l in re.findall(r'href="([^"]+\.pdf)"', page, re.I) if not PLACEHOLDER.search(l)]
    out, texts = [], []
    import fitz  # pymupdf
    for l in links:
        url = l if l.startswith("http") else "https://www.stlouis-mo.gov" + l
        doc = fitz.open(stream=fetch(url), filetype="pdf")
        text = "\n".join(p.get_text() for p in doc)
        rows = [] if PLACEHOLDER.search(text[:400]) else parse(text)
        texts.append((url, text, len(rows)))
        out += rows
    status, reason = classify(page, texts)
    health("landtax", len(out), status, reason, url=PAGE)
    if status == "failed":
        raise EmptySource("landtax: " + reason)
    save("landtax.json", out)
    return len(out)


if __name__ == "__main__":
    print(run())
