"""The privacy boundary for investor pages. Turns a scored lead list into an aggregates-only dict.

Only these lead fields are ever read: why, zip, muni, units, mail_state/home_state (ownership flags come from `why`).
Never read or copied: addr, owner, mail*, tag, cid, careof, handle, phones, emails, signals (free text, case numbers).
Rows under K are suppressed, so a count can never point at a single house."""
import json
import re
from collections import Counter
from pathlib import Path

K = 10                       # minimum rows for any ZIP / city / overlap cell
MIN_PAGE = 25                # signal pages with fewer records are noindex and stay out of the sitemap
FORBIDDEN_KEYS = ("addr", "owner", "mail", "mail_city", "mail_state", "mail_zip", "tag", "cid", "careof", "handle", "phones", "emails", "phone", "email")

# key -> substring looked for in a lead's `why` entries
MATCH = {
    "absentee": "absentee", "out of state": "out of state", "investor owned": "investor owned",
    "tax delinquent": "tax delinquent", "delinquent tax": "delinquent tax", "tax lien unsold": "tax lien unsold", "tax sale": "tax sale",
    "pre-foreclosure": "pre-foreclosure", "trustee sale": "trustee sale", "sheriff": "sheriff sale", "vacant": "vacant",
    "condemned": "condemned", "code violation": "code violation", "citation": "code citation", "notice to secure": "notice to secure",
    "open nuisance case": "open nuisance case", "open housing code case": "open housing code case", "order to demolish": "order to demolish",
    "condition poor": "condition poor", "quit claim": "quit claim", "estate": "estate or guardian deed",
}


def keys_for(why):
    found = set()
    for w in why or []:
        wl = w.lower()
        for k, sub in MATCH.items():
            if sub in wl:
                found.add(k)
    return found


def suppress(counter, limit=None):
    """Rows with n >= K only, largest first. Returns (rows, folded) where folded is the number of properties in dropped rows."""
    rows = [(k, n) for k, n in counter.most_common() if n >= K and k not in ("", None)]
    folded = sum(n for k, n in counter.items() if n < K or k in ("", None))
    return (rows[:limit] if limit else rows), folded


def unit_bucket(u):
    try:
        u = int(u)
    except (TypeError, ValueError):
        return None
    return "1 unit" if u == 1 else "2 units" if u == 2 else "3 to 4 units" if 3 <= u <= 4 else None


def _summarize(leads):
    zips, munis, units = Counter(), Counter(), Counter()
    for l in leads:
        z = str(l.get("zip") or "")[:5]
        if re.fullmatch(r"\d{5}", z):
            zips[z] += 1
        if l.get("muni"):
            munis[str(l["muni"]).title()] += 1
        b = unit_bucket(l.get("units"))
        if b:
            units[b] += 1
    return {"n": len(leads), "zip": suppress(zips, 12)[0], "muni": suppress(munis, 10)[0], "units": suppress(units)[0]}


def from_leads(d):
    """d is the parsed data/<key>/leads.json. Returns an aggregates-only dict (JSON-serializable)."""
    leads = d.get("leads", [])
    by_key = {}
    tagged = []
    for l in leads:
        ks = keys_for(l.get("why"))
        tagged.append((l, ks))
    for k in MATCH:
        sub = [l for l, ks in tagged if k in ks]
        if not sub:
            continue
        row = _summarize(sub)
        co = Counter()
        for l, ks in tagged:
            if k in ks:
                for o in ks - {k}:
                    co[o] += 1
        row["also"] = suppress(co, 6)[0]
        by_key[k] = row
    return {"as_of": d.get("as_of", ""), "updated": d.get("updated", ""), "hot": int(d.get("hot", 0)), "count": int(d.get("count", 0)),
            "published": len(leads), "overall": _summarize(leads), "by_signal": by_key}


def load(root, key):
    """Prefer a pipeline-written data/<key>/agg.json (full-set counts); fall back to aggregating the published leads.json.
    Returns None when neither exists."""
    root = Path(root)
    agg = root / "data" / key / "agg.json"
    if agg.exists():
        return json.loads(agg.read_text())
    f = root / "data" / key / "leads.json"
    if f.exists():
        return from_leads(json.loads(f.read_text()))
    return None


def forbidden_in(obj, path=""):
    """Names of forbidden keys found anywhere in a nested aggregate dict (should always be empty)."""
    bad = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_KEYS:
                bad.append(path + "/" + k)
            bad += forbidden_in(v, path + "/" + str(k))
    elif isinstance(obj, (list, tuple)):
        for i, v in enumerate(obj):
            bad += forbidden_in(v, f"{path}[{i}]")
    return bad
