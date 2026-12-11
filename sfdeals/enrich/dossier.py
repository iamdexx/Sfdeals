"""Per-lead dossiers built only from fields already in data/<market>/leads.json (and the metro config weights).

Schema: docs/ai-enrichment.md and sfdeals/enrich/dossier.schema.json. SCHEMA_VERSION is bumped on any breaking change.
Output: data/<market>/dossiers/index.json (schema_version, market, generated, count, provider, shard rule) plus 16
shard files data/<market>/dossiers/<00..0f>.json = {tag: dossier}, so a phone fetches only one small shard per lead."""
import datetime as dt
import json
import re

from .. import util
from ..util import ENTITY, load, market_dir

SCHEMA_VERSION = "1.0"

# Sioux Falls / St. Louis scorers keep their weights in code; metros carry "weight" on every signal item.
SF_W = {"absentee": 20, "out_of_state": 10, "tax": 30, "tax_big": 10, "preforeclosure": 35, "reo": 10, "entity": -5}
METRO_W = {"absentee": 20, "out_of_state": 10, "entity": -15}

# signal name -> category. Unknown names fall back to "other" (still listed, never dropped).
CATEGORY = [
    (r"^(taxsale|tax_sale|taxdeed|tax_foreclosure|tax_plan|inrem|landtax|county_taxsale)$", "tax_sale"),
    (r"tax|arrears|lien$|^taxlien$", "tax_default"),
    (r"foreclos|trustee|recorder|sheriff|reo|receivership", "foreclosure"),
    (r"^(fire|weeds|abatement|clean_lien|cut_list|trash|junk)$", "abatement"),
    (r"condition|poor|structur|unsafe|danger|condemn|placard|unfit|derelict|demol|dead_end", "condition"),
    (r"vacan|boarded|boardup|sealed|abandon|secure", "vacancy"),
    (r"estate|heirs|deceased|life_?estate|probate|quitclaim", "estate"),
    (r"held_|long_held", "long_held"),
    (r"code|citation|nuisance|housing|building|blight|violation|complaint|neglect|chronic|emergency|repair|rental|workorder|bldg|court|collections|lien", "code"),
]
DATE_KEYS = ("opened", "date", "since", "as_of", "sale_date", "deed_date", "filed", "noticed", "inspected", "mailed",
             "comply_by", "status_date", "tax_year", "year", "closed", "inspection")
AMOUNT_KEYS = ("owed", "amount", "min_bid", "judgment", "bid", "unpd", "lien", "due", "price", "interest", "value")
ID_KEYS = ("case", "item", "doc", "file", "oid")
TEXT_KEYS = ("status", "kind", "type", "case_type", "what", "desc", "action", "note", "reason", "violation", "defaults")


def category(name):
    for pat, cat in CATEGORY:
        if re.search(pat, name):
            return cat
    return "other"


def _date(v):
    """ISO date string from the shapes the scrapers emit: epoch ms, ISO timestamps, 'YYYY-MM-DD', bare years."""
    if v is None or v == "" or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)) and v > 10**11:
        return dt.datetime.fromtimestamp(v / 1000, dt.timezone.utc).date().isoformat()
    s = str(v).strip()
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", s)
    if m:
        return m.group(1)
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        return "%s-%02d-%02d" % (m.group(3), int(m.group(1)), int(m.group(2)))
    if re.fullmatch(r"(19|20)\d{2}", s):
        return s
    return None


def _num(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return round(float(v), 2)
    s = re.sub(r"[$,\s]", "", str(v))
    try:
        return round(float(s), 2)
    except ValueError:
        return None


def evidence(name, item):
    """One distress signal item -> a normalised evidence row (raw source fields are kept only if recognised)."""
    dates = {k: d for k in DATE_KEYS if k in item and (d := _date(item[k]))}
    amounts = {k: n for k in AMOUNT_KEYS if k in item and (n := _num(item[k])) is not None and not (k == "value" and n < 100)}
    ids = {k: str(item[k]) for k in ID_KEYS if item.get(k) not in (None, "")}
    text = {k: str(item[k])[:160] for k in TEXT_KEYS if isinstance(item.get(k), (str, int)) and str(item.get(k)).strip()}
    return {"signal": name, "category": category(name), "label": item.get("label") or name.replace("_", " "),
            "points": item.get("weight"), "dates": dates, "amounts": amounts, "ids": ids, "detail": text,
            "source_url": item.get("link") if str(item.get("link") or "").startswith("http") else None}


def _year(s):
    m = re.match(r"^(\d{4})", s or "")
    return int(m.group(1)) if m else None


def breakdown(lead, market, tag_weights):
    """Score breakdown: the components the scorer adds. Any part we cannot attribute goes to 'unattributed'
    so the parts always sum to the published score (never invented)."""
    why, sig, parts = lead.get("why") or [], lead.get("signals") or {}, []
    metro = any(isinstance(i, dict) and "weight" in i for items in sig.values() for i in items) or market not in ("sf", "stl")
    W = METRO_W if metro else SF_W
    if "absentee" in why:
        parts.append({"label": "absentee owner", "points": W["absentee"]})
    if "out of state" in why:
        parts.append({"label": "owner mails out of state", "points": W["out_of_state"]})
    if metro:
        for name, items in sig.items():
            if items and isinstance(items[0], dict) and isinstance(items[0].get("weight"), (int, float)):
                parts.append({"label": items[0].get("label") or name, "points": items[0]["weight"], "signal": name})
        for t in lead.get("tags") or []:
            if t in tag_weights:
                parts.append({"label": tag_weights[t][1], "points": tag_weights[t][0], "signal": t})
        if "investor owned" in why:
            parts.append({"label": "investor/entity owner", "points": W["entity"]})
    elif market == "sf":
        tax = sum(_num(x.get("amount")) or 0 for x in sig.get("tax", []))
        if tax:
            parts.append({"label": "tax delinquent", "points": SF_W["tax"] + (SF_W["tax_big"] if tax > 5000 else 0), "signal": "tax"})
        if sig.get("foreclosure"):
            parts.append({"label": "sheriff sale scheduled", "points": SF_W["preforeclosure"], "signal": "foreclosure"})
        if sig.get("reo"):
            parts.append({"label": "bank took it back", "points": SF_W["reo"], "signal": "reo"})
        if ENTITY.search(lead.get("owner") or ""):
            parts.append({"label": "investor/entity owner", "points": SF_W["entity"]})
    rest = (lead.get("score") or 0) - sum(p["points"] for p in parts)
    if rest:
        parts.append({"label": "other scorer components (e.g. citation count)" if sig else "other scorer components", "points": rest, "unattributed": True})
    return parts


def build(lead, market, today=None, tag_weights=None, state=None, deceased=None):
    """lead (one leads.json row) -> dossier dict (schema 1.0). Only copies or derives from fields present."""
    today = today or dt.date.today().isoformat()
    tag_weights = tag_weights or {}
    sig = lead.get("signals") or {}
    why = lead.get("why") or []
    mail = ", ".join(x for x in [lead.get("mail") or "", lead.get("mail_city") or "",
                                  " ".join(x for x in [lead.get("mail_state") or "", str(lead.get("mail_zip") or "")] if x)] if x)
    ev = [evidence(name, i) for name, items in sig.items() for i in items if isinstance(i, dict)]
    for t in lead.get("tags") or []:
        ev.append({"signal": t, "category": category(t), "label": tag_weights.get(t, (0, t.replace("_", " ")))[1],
                   "points": tag_weights.get(t, (None,))[0], "dates": {}, "amounts": {}, "ids": {}, "detail": {}, "source_url": None, "tag_only": True})
    sale = _date(lead.get("sale_date"))
    hold = None
    if sale and _year(sale):
        hold = {"since": sale, "years": round((dt.date.fromisoformat(today) - dt.date.fromisoformat(sale if len(sale) == 10 else sale + "-01-01")).days / 365.25, 1), "basis": "last recorded sale"}
    elif any(e["category"] == "long_held" for e in ev):
        hold = {"since": None, "years": None, "basis": next(e["label"] for e in ev if e["category"] == "long_held")}
    value = _num(lead.get("mkt") if lead.get("mkt") is not None else lead.get("value"))
    # tax default and tax sale often restate the same balance: take the largest single claim, not the sum
    owed = max([v for e in ev if e["category"] in ("tax_default", "tax_sale", "foreclosure") for k, v in e["amounts"].items() if k in ("owed", "amount", "min_bid", "due", "judgment")] or [0])
    equity = None
    if value:
        equity = {"assessed_value": value, "basis": "county assessed value (not market value)",
                  "last_sale_price": _num(lead.get("sale_price")), "public_claims": owed or None,
                  "claims_to_value": round(owed / value, 3) if owed else None}
    dated = sorted([d for e in ev for d in e["dates"].values() if len(d) == 10])
    out_state = "out of state" in why
    owner = (lead.get("owner") or "").strip()
    return {
        "schema_version": SCHEMA_VERSION,
        "tag": str(lead.get("tag")),
        "market": market,
        "as_of": lead.get("as_of") or today,
        "parcel": {"apn": str(lead.get("cid") or lead.get("tag") or ""), "situs": lead.get("addr") or "", "zip": str(lead.get("zip") or "") or None,
                   "county": lead.get("county") or None, "city": lead.get("muni") or None, "units": lead.get("units"),
                   "living_sqft": lead.get("res_sqft"), "year_built": lead.get("year"), "land_use": None if lead.get("landuse") is None else str(lead.get("landuse"))},
        "owner": {"name": owner or None, "entity": bool(owner and ENTITY.search(owner)), "mailing": mail or None,
                  "mail_state": lead.get("mail_state") or None, "absentee": "absentee" in why,
                  "out_of_state": out_state, "home_state": state},
        "signals": ev,
        "signal_count": len({e["signal"] for e in ev if not e.get("tag_only")}),
        "categories": sorted({e["category"] for e in ev}),
        "first_signal_date": dated[0] if dated else None,
        "latest_signal_date": dated[-1] if dated else None,
        "hold": hold,
        "equity": equity,
        "score": {"total": lead.get("score"), "breakdown": breakdown(lead, market, tag_weights)},
        # optional slot filled from data/<market>/obit_matches.json (sfdeals/obits); null when no match. Shape in docs/ai-enrichment.md.
        "possible_deceased_owner": deceased,
    }


def tag_weights_for(market):
    try:
        from ..metro import metros
        cfg = metros.METROS.get(market) or {}
    except Exception:  # noqa: BLE001
        cfg = {}
    return {r["name"]: (r["weight"], r["label"]) for c in cfg.get("counties", []) for r in c.get("derived", [])}, cfg.get("state")


SHARDS = 16


def shard(tag):
    """Shard of a lead tag: sum of its character codes mod 16, as two hex digits. The app computes the same thing
    (JS: [...tag].reduce((a,c)=>a+c.charCodeAt(0),0)%16) and fetches one ~20 KB (gzipped) file per opened lead."""
    return "%02x" % (sum(ord(c) for c in str(tag)) % SHARDS)


def compact(dos):
    """Drop empty/None fields inside evidence rows to keep phone downloads small (absent = not in the record)."""
    dos = dict(dos)
    dos["signals"] = [{k: v for k, v in e.items() if v not in (None, {}, [], "")} for e in dos["signals"]]
    return dos


def write(market, dossiers, leads_updated, provider_name):
    """data/<market>/dossiers/index.json + 16 shard files <00..0f>.json ({tag: dossier}). All shards are always
    rewritten (empty ones as {}), so a stale lead never survives a refresh."""
    import shutil
    root = market_dir() / "dossiers"
    if root.exists():
        shutil.rmtree(root)
    root.mkdir(parents=True)
    shards = {"%02x" % i: {} for i in range(SHARDS)}
    for t, x in dossiers.items():
        shards[shard(t)][t] = compact(x)
    for k, v in shards.items():
        (root / f"{k}.json").write_text(json.dumps(v, separators=(",", ":"), ensure_ascii=False) + "\n")
    idx = {"schema_version": SCHEMA_VERSION, "market": market, "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "leads_updated": leads_updated, "count": len(dossiers), "narrative_provider": provider_name, "shards": SHARDS,
           "shard_rule": "sum of the tag's character codes mod 16, two lowercase hex digits", "files": sorted(shards)}
    (root / "index.json").write_text(json.dumps(idx, indent=1) + "\n")
    return root


DECEASED_FILE = "obit_matches.json"  # canonical name, written by sfdeals.metro.score (feat/obituary-signal)


def deceased_slots(doc):
    """data/<market>/obit_matches.json ({updated, obits_updated, stats, matches: [{tag, addr, confidence, score, owner,
    obit_name, died, seen, age, obit_city, url, source, evidence: [..]}]}) -> {tag: possible_deceased_owner slot}.
    High and medium confidence are both kept (the producer never writes lower). Missing or malformed input -> {}."""
    out = {}
    for m in (doc.get("matches") or []) if isinstance(doc, dict) else []:
        if not isinstance(m, dict) or not m.get("tag") or m.get("confidence") not in ("high", "medium"):
            continue
        slot = {"obit_name": m.get("obit_name"), "obit_city": m.get("obit_city"), "died": m.get("died"), "seen": m.get("seen"),
                "age": m.get("age"), "source": m.get("source"), "source_url": m.get("url"),
                "match_basis": "; ".join(str(e) for e in (m.get("evidence") or [])) or None,
                "confidence": m["confidence"], "score": m.get("score")}
        slot = {k: v for k, v in slot.items() if v not in (None, "")}
        if slot.get("obit_name"):
            out[str(m["tag"])] = slot
    return out


def run(market):
    """Pipeline step: data/<market>/leads.json -> data/<market>/dossiers/ (with narratives). Returns a string,
    not a row count, so the source guard never counts it; it is listed as optional in markets.py."""
    from . import narrative
    util.set_market(market)
    d = load("leads.json")
    if not d or not isinstance(d, dict):
        raise RuntimeError(f"{market} dossiers: no leads.json")
    tw, state = tag_weights_for(market)
    state = state or {"sf": "SD", "stl": "MO"}.get(market)
    obits = deceased_slots(load(DECEASED_FILE, {}) or {})  # obit_matches.json: written by the score step (sfdeals/obits); {} if absent
    prov = narrative.provider()
    out = {}
    for lead in d.get("leads", []):
        dos = build(lead, market, today=d.get("as_of"), tag_weights=tw, state=state, deceased=obits.get(str(lead.get("tag"))))
        dos["narrative"] = narrative.generate(dos, prov)
        out[dos["tag"]] = dos
    write(market, out, d.get("updated"), prov.name)
    return f"{len(out)} dossiers"


if __name__ == "__main__":
    import sys
    for m in sys.argv[1:]:
        print(m, run(m))
