"""Generic scorer: absentee + out of state + whatever signal layers the metro config declares.
Hot = a real house (street number, living space or build year) with at least one distress signal
(not just absentee) and a value at or above the metro's floor; lots and slivers never make the call list."""
import datetime as dt
import re
import time
from collections import defaultdict
from ..util import norm_addr, load, save, GOVBANK, ENTITY, tripped, keep_previous_leads
from . import metros

W = {"absentee": 20, "out_of_state": 10, "entity": -15}
KEEP = ("taxsale", "trustee", "recorder", "preforeclosure", "deceased")
BUILDER = re.compile(r"\b(HOMES? (OF|INC|LLC|CORP)|BUILDERS?|CONSTRUCTION|DEVELOPMENT|DEVELOPERS?|COMMUNITIES|LENNAR|PULTE|HORTON|MERITAGE|RYAN HOMES|TOLL BROTHERS|NVR|MATTAMY|TAYLOR MORRISON|KB HOME|ASHTON WOODS|TRUE HOMES|DREAM FINDERS)\b", re.I)


def derived(p, rules, today_ms):
    """Signals read off the parcel record itself (building condition, deed type, no homestead...).
    rule: {name, weight, label, field, in|contains, since_field?, since_days?}"""
    out = {}
    x = p.get("x") or {}
    for r in rules:
        v = x.get(r["field"])
        sv = str(v or "").strip().upper()
        hit = (sv in [o.upper() for o in r["in"]]) if "in" in r else (r["contains"].upper() in sv) if "contains" in r else bool(v)
        if hit and r.get("since_field"):
            d = x.get(r["since_field"])
            hit = bool(d) and (today_ms - float(d)) / 86400000 <= r.get("since_days", 730)
        if hit:
            out[r["name"]] = [{"sig": r["name"], "weight": r["weight"], "label": r["label"], "value": v}]
    return out


def akey(a, nodir=False):
    """Match key for a street address: unit and ZIP+4 noise gone, leading zeros off the house number, suffix and
    directional spellings unified; nodir also drops the directional after the house number (LA County situs omits
    it on most streets that LADBS spells '2861 W SUNSET BLVD')."""
    a = norm_addr(a or "")
    a = re.sub(r"\s+(?:UNIT|APT|STE|SUITE|SPC|SPACE|BLDG|FL|#)\s*\S*$", "", a)
    p = a.split()
    if not p:
        return ""
    p[0] = p[0].lstrip("0") or "0"
    if nodir and len(p) > 2 and p[1] in ("N", "S", "E", "W"):
        del p[1]
    return " ".join(p)


def addr_matcher(parcels):
    """match(signal) -> parcel tag for address-keyed signals: exact key first, then the directional-free key when it
    is unambiguous; a signal ZIP, when it has one, must agree with the parcel's."""
    exact, loose = defaultdict(list), defaultdict(list)
    for p in parcels:
        if p["addr"]:
            exact[akey(p["addr"])].append(p)
            loose[akey(p["addr"], True)].append(p)

    def match(s):
        z = str(s.get("zip") or "")[:5]
        ok = lambda c: [p for p in c if not (z.isdigit() and p.get("zip") and p["zip"] != z)]  # noqa: E731
        c = ok(exact.get(akey(s["addr"]), []))
        if c:
            return c[0]["tag"]
        c = ok(loose.get(akey(s["addr"], True), []))
        return c[0]["tag"] if len({p["tag"] for p in c}) == 1 else None
    return match


def run(key):
    cfg = metros.METROS[key]
    parcels = load("parcels.json.gz", []) or []
    has_signal_layers = any(c.get("signals") for c in cfg["counties"])
    if tripped(key):  # a source failed its row guard this run: never publish a list built on partial data
        keep_previous_leads(f"source guard tripped: {'; '.join(tripped(key))[:300]}")
    if not parcels:  # the pull failed (or never ran on this runner)
        keep_previous_leads("no parcels on this runner")
    if has_signal_layers and load("signals.json.gz") is None:  # signals are gitignored; a fresh runner without them would publish a signal-less list
        keep_previous_leads("signals.json.gz missing")
    phones = load("phones.json", {}) or {}
    sig = defaultdict(lambda: defaultdict(list))
    tags = {p["tag"] for p in parcels}
    match = addr_matcher(parcels)
    for s in load("signals.json.gz", []) or []:
        t = s["tag"] if s["tag"] in tags else match(s)
        if t:
            sig[t][s["sig"]].append(s)
    obit_tags, obit_best = deceased_signals(key, parcels, sig)
    today = dt.date.today().isoformat()
    today_ms = time.time() * 1000
    rules = [r for c in cfg["counties"] for r in c.get("derived", [])]
    tag_rules = {r["name"] for r in rules if r.get("tag_only")} | obit_tags  # descriptive tags (e.g. long-held owner): ranked and shown, never hot
    has_bld = {c["name"]: any(k in c["parcels"]["map"] for k in ("res_sqft", "year")) for c in cfg["counties"]}
    leads = []
    for p in parcels:
        s = dict(sig.get(p["tag"]) or {})
        s.update(derived(p, rules, today_ms))
        tags = {n: s.pop(n) for n in list(s) if n in tag_rules}
        p.pop("x", None)
        if not p["owner"]:  # owner-less parcel layers: take the assessee named on an official notice, if any
            p["owner"] = next((str(i.get("owner")).strip() for items in s.values() for i in items if i.get("owner")), "")
        absentee = p["occ"] == "N" or (p["mail"] and p["addr"] and p["mail"] != p["addr"])
        if not s and not absentee and not tags:
            continue
        # metros whose public parcel layer withholds owner names (CA counties) set "no_owner": true
        if GOVBANK.search(p["owner"]) or (not p["owner"] and not cfg.get("no_owner")):
            continue
        score, why, signals = 0, [], {}
        if absentee:
            score += W["absentee"]; why.append("absentee")
            if p["mail_state"] and p["mail_state"] != cfg["state"]:
                score += W["out_of_state"]; why.append("out of state")
        for name, items in s.items():
            score += items[0]["weight"]; why.append(items[0]["label"]); signals[name] = items
        for name, items in tags.items():
            score += items[0]["weight"]; why.append(items[0]["label"])
        if ENTITY.search(p["owner"]):
            score += W["entity"]; why.append("investor owned")
        if score <= 0:
            continue
        cheap = (p.get("value") or 0) < cfg.get("min_value", 25000)
        house = p["addr"][:1] not in ("", "0") and (p.get("res_sqft") or p.get("year") or not has_bld.get(p["county"], True))
        ph = phones.get(p["tag"])
        ob = obit_best.get(p["tag"])
        if ob:  # card detail for both confidences (the medium tag itself carries no data)
            p["obit"] = {k: ob[k] for k in ("confidence", "died", "seen", "obit_name", "obit_city", "url", "age")}
        leads.append({**p, "mkt": p.get("value"), "score": score, "why": why, "signals": signals, "as_of": today, "tags": sorted(tags), "hot": bool(s and house and not cheap),
                      **({"phones": ph["phones"], "emails": ph.get("emails", []), "contact": ph.get("name", "")} if ph and ph.get("hit") else {})})
    # derived signals (fields on the parcel record, e.g. Tampa's condition/deed type) get the same row guard as layers
    from ..util import source_check
    dhits = {r["name"]: 0 for c in cfg["counties"] for r in c.get("derived", [])}
    for l in leads:
        for n in list(l["signals"]) + l["tags"]:
            if n in dhits:
                dhits[n] += 1
    bad = [n for n, v in dhits.items() if source_check(f"derived:{n}", v, allow_empty=any(r.get("allow_empty") for c in cfg["counties"] for r in c.get("derived", []) if r["name"] == n))]
    if bad:
        keep_previous_leads(f"derived signals failed the row guard: {bad}")
    leads.sort(key=lambda x: (-x["score"], x["addr"]))
    hot = [l for l in leads if l.pop("hot")]
    top = hot[:2500] + [l for l in hot[2500:] if any(k in l["signals"] for k in KEEP)]
    save("leads.json", {"as_of": today, "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "count": len(leads),
                        "hot": len(hot), "leads": top, "absentee_only": len(leads) - len(hot)})
    save("buyers.json", cash_buyers(parcels))
    return len(hot), len(leads)


DECEASED = {"high": ("deceased", 35, "recently deceased owner"), "medium": ("deceased_possible", 10, "possible deceased owner")}


def deceased_signals(key, parcels, sig):
    """Recently deceased owner (sfdeals/obits): obituaries from data/<key>/obituaries.json matched against every owner
    name in the FULL parcel roll (plus owners named on notices, e.g. OC tax-default notices). A high-confidence match
    is a distress signal (hot); a medium one is a ranked tag only. Evidence for every match: data/<key>/obit_matches.json.
    Returns (tag-only signal names, {tag: match})."""
    from ..obits import fetch as obit_fetch, match as obit_match
    if key not in obit_fetch.METROS:
        return set(), {}
    state = load("obituaries.json") or {}
    obits = state.get("obits") or []
    # notice owners keyed by the parcel tag the notice resolved to
    extra = {t: v for t, v in ((t, [str(i.get("owner")).strip() for its in items.values() for i in its if i.get("owner")]) for t, items in sig.items()) if v}
    best, stats = obit_match.match(parcels, obits, extra) if obits else ({}, {"parcels": len(parcels), "obituaries": 0, "high": 0, "medium": 0})
    by_tag = {p["tag"]: p for p in parcels}
    for tag, m in best.items():
        name, weight, label = DECEASED[m["confidence"]]
        sig[tag][name].append({"sig": name, "weight": weight, "label": label, "died": m["died"], "seen": m["seen"], "url": m["url"],
                               "obit_name": m["obit_name"], "obit_city": m["obit_city"], "confidence": m["confidence"], "score": m["score"]})
    save("obit_matches.json", {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "obits_updated": state.get("updated"),
                               "stats": stats, "matches": [{"tag": t, "addr": by_tag.get(t, {}).get("addr", ""), **m}
                                                           for t, m in sorted(best.items(), key=lambda x: (-x[1]["score"], x[0]))]})
    return {DECEASED["medium"][0]}, best


def cash_buyers(parcels, months=18, min_buys=2):
    """Entity owners who bought 2+ houses recently: the cash buyer list, straight from the assessor's sale data."""
    since = (dt.date.today() - dt.timedelta(days=30 * months)).isoformat()
    by = defaultdict(lambda: {"buys": 0, "prices": [], "last": ""})
    for p in parcels:
        d = p.get("sale_date") or ""
        if d < since or not ENTITY.search(p["owner"]) or GOVBANK.search(p["owner"]) or BUILDER.search(p["owner"]):
            continue
        if (p.get("sale_price") or 0) < 10000:      # $0 and $100 transfers are deeds between related entities, not buys
            continue
        b = by[p["owner"]]
        b["buys"] += 1; b["prices"].append(p.get("sale_price") or 0); b["last"] = max(b["last"], d)
        b["mail"] = "%s, %s %s" % (p["mail"], p["mail_city"], p["mail_state"]) if p["mail"] else ""
    out = [{"name": k, "buys": v["buys"], "typical": sorted(v["prices"])[len(v["prices"]) // 2], "last": v["last"], "mail": v.get("mail", "")}
           for k, v in by.items() if v["buys"] >= min_buys]
    out.sort(key=lambda b: (-b["buys"], b["name"]))
    return out[:150]
