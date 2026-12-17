"""Generic scorer: absentee + out of state + whatever signal layers the metro config declares.
Hot = a real house (street number, living space or build year) with at least one distress signal
(not just absentee) and a value at or above the metro's floor; lots and slivers never make the call list."""
import datetime as dt
import re
import time
from collections import defaultdict
from ..util import norm_addr, load, save, GOVBANK, ENTITY, tripped, keep_previous_leads, publish_scores
from . import metros
from . import parcels as parcels_mod
from .irs import norm_name
from .dates import parse_date
from .families import family_of
from .rank import last_signal_ms, rank_key, iso

W = {"absentee": 20, "out_of_state": 10, "entity": -15}
KEEP = ("taxsale", "trustee", "recorder", "preforeclosure")
BUILDER = re.compile(r"\b(HOMES? (OF|INC|LLC|CORP)|BUILDERS?|CONSTRUCTION|DEVELOPMENT|DEVELOPERS?|COMMUNITIES|LENNAR|PULTE|HORTON|MERITAGE|RYAN HOMES|TOLL BROTHERS|NVR|MATTAMY|TAYLOR MORRISON|KB HOME|ASHTON WOODS|TRUE HOMES|DREAM FINDERS)\b", re.I)


def derived(p, rules, today_ms):
    """Signals read off the parcel record itself (building condition, deed type, no homestead...).
    rule: {name, weight, label, field, in|contains|match (regex on the upper-cased value), not_match?, since_field?, since_days?}"""
    out = {}
    x = p.get("x") or {}
    for r in rules:
        v = x.get(r["field"])
        sv = str(v or "").strip().upper()
        hit = (sv in [o.upper() for o in r["in"]]) if "in" in r else (r["contains"].upper() in sv) if "contains" in r             else bool(re.search(r["match"], sv)) if "match" in r else bool(v)
        if hit and r.get("not_match") and re.search(r["not_match"], sv):  # e.g. 'SMITH JOHN EST' is an estate, 'RUDD ESTATE LP' is not
            hit = False
        if hit and r.get("since_field"):
            d = x.get(r["since_field"])
            hit = bool(d) and (today_ms - float(d)) / 86400000 <= r.get("since_days", 730)
        if hit:
            row = {"sig": r["name"], "weight": r["weight"], "label": r["label"], "value": v}
            if r.get("date_field") and (dd := parse_date(x.get(r["date_field"]))):  # C2: the parcel field (an "extra" column) that dates the rule
                row["date"] = dd
            out[r["name"]] = [row]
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
    owner_sigs, zip_sigs = [], defaultdict(list)
    for s in load("signals.json.gz", []) or []:
        if s.get("owner_match"):
            owner_sigs.append(s); continue
        if s.get("zip_level"):
            zip_sigs[str(s["zip"])].append(s); continue
        t = s["tag"] if s["tag"] in tags else match(s)
        if t:
            sig[t][s["sig"]].append(s)
    # raw unit count (parcels.row turns a blank/zero Units1 into 1 for display; a units-capped signal must not)
    units = {p["tag"]: p.get("units_raw", p.get("units") or 0) or 0 for p in parcels}
    if owner_sigs:  # IRS-revoked nonprofits: exact normalized owner name AND same ZIP or mailing street (no fuzzy matching)
        by_org = defaultdict(list)
        for o in owner_sigs:
            by_org[norm_name(o["name"])].append(o)
        for p in parcels:
            for o in (by_org.get(norm_name(p["owner"])) or []) if p["owner"] else []:
                if (o["zip"] and o["zip"] in (p.get("zip"), p.get("mail_zip"))) or (o["street"] and p.get("mail") and norm_addr(p["mail"]) == o["street"]):
                    sig[p["tag"]][o["sig"]].append(o)
                    break
    today = dt.date.today().isoformat()
    today_ms = time.time() * 1000
    rules = [r for c in cfg["counties"] for r in c.get("derived", [])]
    tag_rules = {r["name"] for r in rules if r.get("tag_only")}  # descriptive tags (e.g. long-held owner): ranked and shown, never hot
    tag_rules |= {x["name"] for c in cfg["counties"] for x in c.get("signals", []) if x.get("tag_only")}  # medium layers (311, eviction notices): same
    has_bld = {c["name"]: any(k in c["parcels"]["map"] for k in ("res_sqft", "year")) for c in cfg["counties"]}
    leads = []
    max_units = cfg.get("max_units", 4)  # SF Deals targets 1-4 unit parcels; a county's "residential" layer can still carry apartments (LA: 'Five or more apartments'). max_units: 0 turns the cap off
    for p in parcels:
        if max_units and units.get(p["tag"], 0) > max_units:  # raw count: a blank or zero unit count (shown as 1) is kept
            continue
        s = {n: v for n, v in (sig.get(p["tag"]) or {}).items()
             if not (v[0].get("units_max") and not v[0].get("units_min", 1) <= units.get(p["tag"], 0) <= v[0]["units_max"])}
        p.pop("units_raw", None)
        s.update(derived(p, rules, today_ms))
        tags = {n: s.pop(n) for n in list(s) if n in tag_rules or s[n][0].get("tag_only")}
        p.pop("x", None)
        if not p["owner"]:  # owner-less parcel layers: take the assessee named on an official notice, if any
            p["owner"] = next((str(i.get("owner")).strip() for items in s.values() for i in items if i.get("owner")), "")
        absentee = p["occ"] == "N" or (p["mail"] and p["addr"] and p["mail"] != p["addr"])
        if not s and not absentee and not tags:
            continue
        for z in zip_sigs.get(p.get("zip") or "", []):  # area-level tags: only ever added to parcels that are leads anyway
            tags.setdefault(z["sig"], [z])
        # a nonprofit that lost its IRS exemption is matched by exact name, so churches/schools/foundations stay (GOVBANK drops them otherwise)
        exempt = any(i[0].get("govbank_exempt") for i in (*s.values(), *tags.values()))
        # metros whose public parcel layer withholds owner names (CA counties) set "no_owner": true
        if (GOVBANK.search(p["owner"]) and not exempt) or (not p["owner"] and not cfg.get("no_owner")):
            continue
        score, why, signals = 0, [], {}
        if absentee:
            score += W["absentee"]; why.append("absentee")
            if p["mail_state"] and p["mail_state"] != cfg["state"]:
                score += W["out_of_state"]; why.append("out of state")
        fam_w = {}  # family -> highest weight on this parcel: signals of one family are the same fact, counted once
        for name, items in s.items():
            why.append(items[0]["label"]); signals[name] = items
            f = family_of(name)
            fam_w[f] = max(fam_w.get(f, 0), items[0]["weight"])
        for name, items in tags.items():  # tag-only layers rank too, but only add weight in a family no stronger signal already covers
            why.append(items[0]["label"])
            f = family_of(name)
            fam_w[f] = max(fam_w.get(f, 0), items[0]["weight"])
        score += sum(fam_w.values())
        nfam = len(fam_w)  # independent families on this parcel (tie-break 1)
        if ENTITY.search(p["owner"]) and not exempt:
            score += W["entity"]; why.append("investor owned")
        if score <= 0:
            continue
        cheap = (p.get("value") or 0) < cfg.get("min_value", 25000)
        house = p["addr"][:1] not in ("", "0") and (p.get("res_sqft") or p.get("year") or not has_bld.get(p["county"], True))
        ph = phones.get(p["tag"])
        leads.append({**p, "mkt": p.get("value"), "score": score, "why": why, "signals": signals, "as_of": today, "nfam": nfam, "_last": last_signal_ms((*s.values(), *tags.values()), today_ms), "tags": sorted(tags), **({"tag_info": ti} if (ti := {n: v[:3] for n, v in tags.items() if "value" not in v[0]}) else {}), "hot": bool(s and house and not cheap),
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
    leads.sort(key=rank_key)  # raw score, then families, then newest signal, then address (cap tie-break)
    hot = [l for l in leads if l.pop("hot")]
    top = hot[:2500] + [l for l in hot[2500:] if any(k in l["signals"] for k in KEEP)]
    for l in top:
        l["last_sig"] = iso(l.pop("_last"))
        if not l["last_sig"]:
            del l["last_sig"]
    publish_scores(top)  # after the sort and the cap: those stay on the raw sum; only the published number is clamped to 100
    save("leads.json", {"as_of": today, "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "count": len(leads),
                        "hot": len(hot), "leads": top, "absentee_only": len(leads) - len(hot)})
    from ..util import market_dir
    if (market_dir() / "sales_layer_failed.json").exists() and (market_dir() / "buyers.json").exists():
        print(f"{key} sales_layer failed this run: previous buyers.json kept", flush=True)
        (market_dir() / "sales_layer_failed.json").unlink(missing_ok=True)  # marker is per run, never published
    else:
        save("buyers.json", cash_buyers(parcels))
    if any(c["parcels"].get("buyers_mode") == "entity_date_only" for c in cfg["counties"]):  # S2a: separate data-only file
        save("recent_buyers.json", recent_entity_buyers(parcels, cfg))
    write_future_dates_rejected()
    try:
        from . import recency
        recency.record(key, cfg, parcels)
    except Exception as e:  # noqa: BLE001  a recency flag must never fail a market
        print(f"{key} recency check skipped: {str(e)[:200]}", flush=True)
    return len(hot), len(leads)


def write_future_dates_rejected():
    """data/<market>/coverage.json gains future_dates_rejected (engine-written): sale dates rejected as later than
    today + 1 day while parsing parcels, plus any future date cash_buyers skipped. status.py keeps the key."""
    from ..util import market_dir
    import json
    p = market_dir() / "coverage.json"
    try:
        cov = json.loads(p.read_text()) if p.exists() else {}
    except ValueError:
        cov = {}
    if not isinstance(cov, dict):
        cov = {}
    cov["future_dates_rejected"] = parcels_mod.FUTURE_REJECTED
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(cov, indent=1, sort_keys=True) + "\n")


def buyer_key(name):
    """Normalized grouping key for buyer names: uppercase, apostrophes deleted, other punctuation to spaces,
    whitespace collapsed ('AAIA RML, LLC' and 'AAIA RML LLC' are one buyer; "SCHNEIDER'S" and 'SCHNEIDERS' too)."""
    s = (name or "").upper().replace("'", "").replace("\u2019", "")  # apostrophes are deleted: SCHNEIDER'S == SCHNEIDERS
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", s)).strip()


def display_name(spellings):
    """Most frequent original spelling; ties go to the spelling that sorts first."""
    return sorted(spellings.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]


def cash_buyers(parcels, months=18, min_buys=2):
    """Entity owners who bought 2+ houses recently: the cash buyer list, straight from the assessor's sale data."""
    since = (dt.date.today() - dt.timedelta(days=30 * months)).isoformat()
    cap = parcels_mod.sale_date_cap()
    by = defaultdict(lambda: {"buys": 0, "prices": [], "last": ""})
    for p in parcels:
        d = p.get("sale_date") or ""
        if d > cap:  # belt and braces: a future date set another way never counts (and is never repaired)
            parcels_mod.FUTURE_REJECTED += 1
            continue
        if d and d < "1900-01-01":
            continue
        if d < since or not ENTITY.search(p["owner"]) or GOVBANK.search(p["owner"]) or BUILDER.search(p["owner"]):
            continue
        if (p.get("sale_price") or 0) < 10000:      # $0 and $100 transfers are deeds between related entities, not buys
            continue
        b = by[buyer_key(p["owner"]) or p["owner"]]
        b.setdefault("spellings", defaultdict(int))[p["owner"]] += 1
        b.setdefault("mails", {})
        b["buys"] += 1; b["prices"].append(p.get("sale_price") or 0); b["last"] = max(b["last"], d)
        b["mails"][p["owner"]] = "%s, %s %s" % (p["mail"], p["mail_city"], p["mail_state"]) if p["mail"] else ""
    out = []
    for v in by.values():
        if v["buys"] < min_buys:
            continue
        nm = display_name(v["spellings"])
        out.append({"name": nm, "buys": v["buys"], "typical": sorted(v["prices"])[len(v["prices"]) // 2], "last": v["last"],
                    "mail": v["mails"].get(nm) or next((m for m in v["mails"].values() if m), "")})
    out.sort(key=lambda b: (-b["buys"], b["name"]))
    return out[:150]


RECENT_LABEL = "Recent entity buyers (price not public)"


def recent_entity_buyers(parcels, cfg, months=18, min_buys=2):
    """S2a (cash-buyer S2): entity owners with 2+ dated owner changes inside the 18-month window, where the county
    publishes a date but no price. Same entity filter as cash_buyers, no price test. Written to
    data/<m>/recent_buyers.json only for markets whose parcels entry sets buyers_mode = entity_date_only; buyers.json
    is untouched. Future dates never count (shared future-date rule)."""
    since = (dt.date.today() - dt.timedelta(days=30 * months)).isoformat()
    cap = parcels_mod.sale_date_cap()
    by = defaultdict(lambda: {"buys": 0, "last": ""})
    for p in parcels:
        d = p.get("sale_date") or ""
        if not d or d > cap or d < "1900-01-01" or d < since:
            continue
        if not ENTITY.search(p["owner"]) or GOVBANK.search(p["owner"]) or BUILDER.search(p["owner"]):
            continue
        b = by[buyer_key(p["owner"]) or p["owner"]]
        b.setdefault("spellings", defaultdict(int))[p["owner"]] += 1
        b.setdefault("mails", {})
        b["buys"] += 1; b["last"] = max(b["last"], d)
        b["mails"][p["owner"]] = "%s, %s %s" % (p["mail"], p["mail_city"], p["mail_state"]) if p["mail"] else ""
    out = []
    for v in by.values():
        if v["buys"] < min_buys:
            continue
        nm = display_name(v["spellings"])
        out.append({"name": nm, "buys": v["buys"], "last": v["last"], "mail": v["mails"].get(nm) or next((m for m in v["mails"].values() if m), "")})
    out.sort(key=lambda b: (-b["buys"], b["name"]))
    name = cfg.get("name") or ""
    return {"label": RECENT_LABEL, "as_of": dt.date.today().isoformat(), "window_months": months, "basis": "owner-change date",
            "note": "Dates are the county's owner-change or recording date, not a verified deed date. A change can be a trust or "
                    "LLC transfer rather than a purchase. No sale price is published for this market.",
            "buyers": out[:150]}
