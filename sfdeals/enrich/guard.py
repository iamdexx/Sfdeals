"""Guards every narrative (template or LLM) before it is published.

1. Compliance: no outreach promises (same-day callbacks, closing timelines, guaranteed offers, "cash in N days"),
   matching the seller-page rewording rule.
2. Facts: every number in the text (amounts, years, dates, counts, case numbers) must come from the dossier, and every
   all-caps name/address token must appear in the dossier. A narrative that fails is rejected, never patched."""
import json
import re

BANNED = [
    r"same[- ]day", r"within (?:24|48|twenty[- ]four) hours", r"\b(?:close|closing|closed)\b[^.]{0,40}\b(?:days?|weeks?)\b",
    r"\b(?:two|2|one|1|three|3)[- ]weeks?\b", r"guarantee", r"\bcash in\b", r"\bwe will buy\b", r"\bwe(?:'ll| will) pay\b",
    r"\bfair (?:cash )?offer\b", r"\bany condition\b", r"\bno fees?\b", r"\bfast(?:est)? (?:cash|sale|close)\b",
    r"\bsorry for your loss\b", r"\bjust died\b", r"\bpassed away\b", r"\bforeclosure (?:is|will be) stopped\b",
]
_BANNED = re.compile("|".join(BANNED), re.I)
_NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")
_CAPS = re.compile(r"\b[A-Z][A-Z'&-]{2,}\b")
# words the templates themselves use in caps; never treated as names
CAPS_OK = {"APN", "LLC", "INC", "USA", "ZIP", "LADBS", "CA", "SD", "MO", "NV", "AZ"}


def _facts(d):
    nums, words = set(), set()

    def walk(v):
        if isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, bool) or v is None:
            return
        elif isinstance(v, (int, float)):
            nums.update({str(v), str(int(v)), str(round(v)), "%g" % v, str(abs(int(v)))})
            if isinstance(v, float):
                nums.add("%.1f" % v)
        else:
            s = str(v)
            for n in _NUM.findall(s):
                n = n.replace(",", "")
                nums.add(n); nums.add(n.lstrip("0") or "0")
            words.update(w.upper().strip("-'&") for w in re.findall(r"[A-Za-z'&-]+", s))
            words.update(w.upper() for w in re.findall(r"[A-Za-z]+", s))
    walk({k: v for k, v in d.items() if k != "narrative"})
    return nums, words


def check(text, dossier, extra_numbers=()):
    """-> list of problems (empty = ok)."""
    problems = []
    for m in _BANNED.finditer(text):
        problems.append(f"banned phrase: {m.group(0)!r}")
    nums, words = _facts(dossier)
    nums.update(str(x) for x in extra_numbers)
    for n in _NUM.findall(text):
        raw = n.replace(",", "")
        cand = {raw, raw.lstrip("0") or "0"}
        if "." in raw:
            cand.add(raw.rstrip("0").rstrip("."))
        if not cand & nums:
            problems.append(f"number not in dossier: {n}")
    for w in _CAPS.findall(text):
        w = w.strip("-'&")
        if w not in CAPS_OK and w not in words and not all(p in words for p in re.findall(r"[A-Z]+", w)):
            problems.append(f"name/word not in dossier: {w}")
    return problems


def check_narrative(nar, dossier, extra_numbers=()):
    return [f"{k}: {p}" for k in ("why_this_lead", "why_now", "opener") for p in check(nar.get(k) or "", dossier, extra_numbers)]


if __name__ == "__main__":
    import sys
    d = json.load(open(sys.argv[1]))
    bad = {t: check_narrative(x["narrative"], x) for t, x in d["dossiers"].items()}
    print(json.dumps({t: b for t, b in bad.items() if b}, indent=1))
