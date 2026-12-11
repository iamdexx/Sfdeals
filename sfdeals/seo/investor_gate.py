"""Quality, privacy and compliance gate for investor pages. Privacy failures RAISE (the build fails);
quality failures skip the page (it is not written, not in the sitemap, not linked)."""
import json
import re
from pathlib import Path

from . import aggregate, gate

BANNED = re.compile(r"guarantee|risk[- ]free|make \$\d|\bprofit|\bearn\b|\bearnings\b|passive income|hot leads? that close|exclusive leads|best leads|"
                    r"(more|better) accurate than|fair cash offer|close in \d|motivated sellers? (list|database)|same[- ]day|top dollar", re.I)
COMPETITORS = re.compile(r"dealmachine|batchleads|batchdata|propstream|propwire|reisift|skipsherpa|tracerfy|reiskip|trestle|endato", re.I)
DISCLOSURE_PARTS = ["public records only", "not a consumer report", "not proof of distress", "not legal, tax or financial advice"]
DOLLAR = re.compile(r"\$\d")
PLAN_SECTION = re.compile(r'<section class="plan">.*?</section>', re.S)
KEY_JSON = re.compile(r'"(%s)"\s*:' % "|".join(k for k in aggregate.FORBIDDEN_KEYS if k not in ("email", "phone")))
MIN_WORDS = {"inv-hub": 400, "inv-signal": 400, "inv-index": 150}


class PrivacyError(RuntimeError):
    pass


def quality(page):
    bad = []
    n = len(gate.words(page["text"]))
    if n < MIN_WORDS.get(page["kind"], 0):
        bad.append(f"thin: {n} words")
    if len(page["title"]) > 60:
        bad.append(f"title {len(page['title'])} chars")
    if len(page["meta"]) > 155:
        bad.append(f"meta {len(page['meta'])} chars")
    if page["kind"] in ("inv-hub", "inv-signal") and len(page["faq"]) < 4:
        bad.append("fewer than 4 FAQ items")
    m = BANNED.search(page["html"]) or COMPETITORS.search(page["html"])
    if m:
        bad.append(f"banned phrase: {m.group(0)!r}")
    low = page["html"].lower()
    for part in DISCLOSURE_PARTS:
        if part not in low:
            bad.append(f"missing disclosure: {part}")
    if DOLLAR.search(PLAN_SECTION.sub("", page["html"])):
        bad.append("dollar amount outside the plan card")
    for cell in re.findall(r"<td>(\d[\d,]*)</td>", page["html"]):
        if int(cell.replace(",", "")) < aggregate.K and page["kind"] != "inv-index":
            bad.append(f"table cell under {aggregate.K}")
            break
    if gate.LEFTOVER_RE.search(page["html"].replace("{SITE}", "")):
        bad.append("leftover placeholder")
    return bad


def _norm(s):
    return re.sub(r"[^A-Z0-9 ]", " ", str(s).upper()).split()


def lead_sets(root, keys):
    """Normalized address and owner strings from the lead files, used only to detect leaks. Never written anywhere."""
    addrs, owners = set(), set()
    skip = re.compile(r"\b(CITY|COUNTY|STATE|DEPARTMENT|AUTHORITY|HUD|BANK|CHURCH|SCHOOL|DISTRICT|TRUST OF)\b")
    for k in keys:
        f = Path(root) / "data" / k / "leads.json"
        if not f.exists():
            continue
        for l in json.loads(f.read_text()).get("leads", []):
            a = " ".join(_norm(l.get("addr", "")))
            if len(a.split()) >= 3:
                addrs.add(a)
            o = " ".join(_norm(l.get("owner", "")))
            if len(o.split()) >= 2 and not skip.search(o):
                owners.add(o)
    return addrs, owners


def privacy_guard(pages, root, keys):
    """Raises PrivacyError if any page (seller or investor) contains an address-shaped string, a forbidden key,
    or an actual address/owner string from the lead files."""
    addrs, owners = lead_sets(root, keys)
    for p in pages:
        vis = gate.visible_text(p["html"])
        m = gate.ADDRESS_RE.search(vis)
        if m:
            raise PrivacyError(f"{p['path']}: address-shaped string {m.group(0)!r}")
        m = KEY_JSON.search(p["html"])
        if m:
            raise PrivacyError(f"{p['path']}: forbidden key {m.group(1)!r}")
        toks = _norm(vis)
        for n in range(2, 9):
            for i in range(len(toks) - n + 1):
                s = " ".join(toks[i:i + n])
                if s in addrs:
                    raise PrivacyError(f"{p['path']}: contains a lead address")
                if s in owners:
                    raise PrivacyError(f"{p['path']}: contains an owner name")
    return len(addrs), len(owners)
