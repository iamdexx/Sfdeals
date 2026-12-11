"""Quality and compliance gate. A page that fails any hard check is skipped (not written, not in the sitemap,
not linked) and the reason is logged, so a half-finished page can never go live."""
import html
import re

BANNED = [r"guarantee", r"close in \d+", r"as little as \d+ (days|weeks)", r"same[- ]day", r"fair cash offer",
          r"we have seen it all", r"stop (the )?foreclosure", r"avoid foreclosure", r"act now", r"limited time",
          r"\bno fees?\b", r"top dollar", r"best price", r"within \d+ hours", r"call (you )?back (today|within)"]
BANNED_RE = re.compile("|".join(BANNED), re.I)

# 123 Main St / 4500 N 7th Ave / 12 Oak Park Dr ... : a house number followed by up to 4 words then a street suffix.
ADDRESS_RE = re.compile(r"\b\d{1,6}\s+(?i:(?:[NSEW]|North|South|East|West)\.?\s+)?(?:[A-Z0-9][A-Za-z0-9'.]*\s+){0,3}?"
                        r"(?i:St|Street|Ave|Avenue|Blvd|Boulevard|Dr|Drive|Rd|Road|Ln|Lane|Ct|Court|Way|Pl|Place|Pkwy|Parkway|Hwy|Highway|Cir|Circle|Ter|Terrace|Trl|Trail)\b\.?"
                        r"(?!\s+Louis)")
# The licensing/disclosure FILL line in the reviewed copy is intentionally kept until counsel supplies it (see strict_problems()).
FILL_OK = re.compile(r"\[FILL: licensing and disclosure lines[^\]]*\]")
LEFTOVER_RE = re.compile(r"\[\[|\[FILL|\$\{|\{SITE\}")
TAG_RE = re.compile(r"<[^>]+>")
SCRIPT_RE = re.compile(r"<(script|style)\b.*?</\1>", re.S | re.I)


def visible_text(fragment):
    t = SCRIPT_RE.sub(" ", fragment)
    t = TAG_RE.sub(" ", t)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def words(text):
    return re.findall(r"[A-Za-z0-9'$%]+", text)


def shingles(text, n=5):
    w = [x.lower() for x in words(text)]
    return {tuple(w[i:i + n]) for i in range(max(0, len(w) - n + 1))}


def similarity(a, b):
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def check_page(page, min_words):
    """Return a list of hard-fail reasons for one page dict."""
    bad = []
    n = len(words(page["text"]))
    if n < min_words:
        bad.append(f"thin: {n} words < {min_words}")
    if len(page["title"]) > 60:
        bad.append(f"title {len(page['title'])} chars")
    if len(page["meta"]) > 155:
        bad.append(f"meta {len(page['meta'])} chars")
    m = BANNED_RE.search(page["html"])
    if m:
        bad.append(f"banned phrase: {m.group(0)!r}")
    if ADDRESS_RE.search(visible_text(page["html"])):
        bad.append("street-address pattern")
    if LEFTOVER_RE.search(FILL_OK.sub("", page["html"]).replace("{SITE}", "")):
        bad.append("leftover placeholder")
    if page.get("disclaimer_required", True) and not re.search(r"not legal, tax or financial advice", page["html"], re.I):
        bad.append("missing disclaimer")
    if page.get("review_required") and not page.get("reviewed_by"):
        bad.append("review required, no reviewer on record")
    return bad
