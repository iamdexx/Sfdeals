"""OC case owners and county parcel enrichment, with auditable research-priority scores."""
import datetime as dt
import json
import re
from collections import defaultdict

from . import run as core

PARCELS = {
    "url": core.COUNTIES["orange"]["url"],
    "map": {"apn": "AssessmentNo", "addr": "SiteAddress", "mail": "MailAddress", "value": "AssdAmt",
            "land": "LandVal", "improvements": "ImprovedVal", "muni": "SiteCityState", "zip": "SiteZip5"},
}


def owner_name(value):
    name = re.sub(r"\s+", " ", str(value or "")).strip()
    if not name or re.search(r"protected|redacted|not available|unknown|^n/?a$|^none$|^null$|^refused$|^hold(?: parcel)?$", name, re.I):
        return ""
    return name


def apn_variants(pid):
    """Generate query candidates, not identities. Short IDs require exact address corroboration."""
    if not pid.isdigit() or not 6 <= len(pid) <= 8:
        return []
    n = pid.zfill(8)
    return [n[:3] + "-" + n[3:6] + "-" + n[6:], n[:3] + "-" + n[3:5] + "-" + n[5:]]


def fetch_parcels(records):
    ids = sorted({v for p in records for v in apn_variants(p["apn"])})
    found = defaultdict(list)
    for i in range(0, len(ids), 100):
        spec = {**PARCELS, "where": "AssessmentNo IN (" + ",".join("'" + v + "'" for v in ids[i:i+100]) + ")"}
        meta, count = core.metadata(spec)
        for a in core.rows(spec, meta, count):
            found[core.apn(a.get("AssessmentNo"))].append(a)
        print(f"orange: enriched parcel query {min(i+100,len(ids))}/{len(ids)}", flush=True)
    return found


def fetch_buildings(found):
    spec = {"url": "https://ocgis.com/arcpub/rest/services/Map_Layers/Parcels/MapServer/0",
            "map": {"apn":"ASSESSMENT_NO","addr":"SITE_ADDRESS","year":"YEAR_BUILT","beds":"NBR_BEDROOMS"}}
    ids = sorted({a["AssessmentNo"] for group in found.values() for a in group})
    buildings = defaultdict(list)
    for i in range(0,len(ids),100):
        part = {**spec,"where":"ASSESSMENT_NO IN ("+",".join("'"+v.replace("'", "''")+"'" for v in ids[i:i+100])+")"}
        meta,count = core.metadata(part)
        for a in core.rows(part,meta,count):
            buildings[core.apn(a.get("ASSESSMENT_NO"))].append(a)
    for pid,group in found.items():
        choices = {(str(a.get("YEAR_BUILT") or ""),a.get("NBR_BEDROOMS")) for a in buildings.get(pid,[])}
        if len(choices)==1:
            year,beds = next(iter(choices))
            for a in group:
                a["_year"] = int(year) if year.isdigit() and 1700<=int(year)<=dt.date.today().year else None
                a["_beds"] = beds if isinstance(beds,(int,float)) and beds>0 else None
                a["_building_source"] = spec["url"]


def attach_parcel(p, found):
    pid = p["apn"]
    candidates = found.get(pid.zfill(8) if pid.isdigit() else pid, [])
    # Legal-lot duplicates are normal; conflicting situs/mail/value attributes are not safe to choose.
    unique = {tuple(str(a.get(f) or "").strip() for f in PARCELS["map"].values()): a for a in candidates}
    if len(unique) != 1:
        p["parcel_match"] = "ambiguous" if unique else "unmatched"
        return
    a = next(iter(unique.values()))
    situs = core.address(a.get("SiteAddress"))
    if len(pid) != 8 and situs != p["addr"]:
        p["parcel_match"] = "short APN/address mismatch"
        return
    p.update(parcel_match="exact APN" if len(pid)==8 else "short APN corroborated by exact situs",
             parcel_source_url=PARCELS["url"], parcel_retrieved_at=p["retrieved_at"],
             parcel_addr=situs, mail=str(a.get("MailAddress") or "").strip(),
             zip=str(a.get("SiteZip5") or "")[:5], muni=str(a.get("SiteCityState") or "Anaheim").strip())
    # Keep the code-case address, since a parcel may contain several addressed buildings.
    val = core.num(a.get("AssdAmt"))
    land, imp = core.num(a.get("LandVal")), core.num(a.get("ImprovedVal"))
    p["value"] = val if val is not None else land + imp if land is not None and imp is not None else None
    p["valuation_basis"] = "assessed total" if val is not None else "assessed land + improvements" if p["value"] is not None else "not available"
    p["assessed_land"], p["assessed_improvements"] = land, imp
    p["year"],p["bedrooms"] = a.get("_year"),a.get("_beds")
    p["building_source_url"] = a.get("_building_source")
    m = re.search(r"\b(\d{5})(?:-\d{4})?\s*$", p["mail"])
    p["mail_zip"] = m.group(1) if m else ""


def priority(p, today=None):
    """Research ranking, NOT a distress probability or verified seller motivation."""
    today = today or dt.date.today()
    cases = {s["case"]: s for s in p["signals"].get("code", [])}
    points = []
    if cases:
        points.append({"label": "active-status code case (unconfirmed)", "points": 25})
    dates = [core.date_value(s.get("date")) for s in cases.values()]
    if any(d and 0 <= (today-d).days <= 365 for d in dates):
        points.append({"label": "case opened within 12 months", "points": 10})
    if len(cases) >= 2:
        points.append({"label": "multiple active case numbers", "points": 10})
    if p.get("mail_zip") and p.get("zip") and p["mail_zip"] != p["zip"]:
        points.append({"label": "mailing ZIP differs (occupancy unverified)", "points": 20})
    p["score_breakdown"] = points
    p["score"] = sum(v["points"] for v in points)
    p["score_kind"] = "research priority, not confirmed distress"
    p["why"] = [v["label"] for v in points]
    p["residential_verified"] = False
    return p


def collect():
    folder, collected = core.OUT/"orange", core.stamp()
    old = json.loads((folder/"cases-coverage.json").read_text()) if (folder/"cases-coverage.json").exists() else {}
    health = {"status": "failed", "url": core.ANAHEIM["url"], "checked_at": collected,
              "last_success": old.get("last_success"), "note": "Anaheim only. Owners are reported by code cases, not independently verified current title. Scores rank research priority, not confirmed distress. Property use/units and current ownership require verification. Short APNs require matching situs before enrichment."}
    try:
        spec = {**core.ANAHEIM, "map": {**core.ANAHEIM["map"], "owner": "ownername"}}
        meta, count = core.metadata(spec)
        grouped, owner_candidates = {}, defaultdict(list)
        for a in core.rows(spec, meta, count):
            closed = core.date_value(a.get("closeddate"))
            if a.get("casestatus") not in ("Received", "Review") or (closed and closed.year>1900):
                continue
            case, pid = core.apn(a.get("casenumber")), core.apn(a.get("parcel"))
            full = str(a.get("address") or "")
            addr = re.sub(r"\s+ANAHEIM[ ,]+CA(?:LIFORNIA)?[ ,]+\d{5}(?:-\d{4})?\s*$", "", full, flags=re.I)
            if not case or not re.match(r"^[1-9]\d*\b", addr):
                continue
            tag = "06059-"+pid if len(pid)==8 and pid.isdigit() else "06059-CASE-"+case
            p = grouped.setdefault(tag, {**core.parcel({},core.COUNTIES["orange"],collected), "tag":tag,"cid":pid,
                "apn":pid,"addr":core.address(addr),"muni":"Anaheim","source_url":spec["url"],"opened":""})
            opened = core.date_value(a.get("opendate"))
            day = opened.isoformat() if opened else ""
            name = owner_name(a.get("ownername"))
            if name:
                owner_candidates[tag].append((day,name))
            p["opened"] = max(p["opened"],day)
            p["signals"].setdefault("code",[]).append({"sig":"code","label":"Anaheim case: "+a["casestatus"],
                "case":a["casenumber"],"date":day,"link":spec["url"],"weight":25,"fresh":True,"retrieved_at":collected})
        for tag,p in grouped.items():
            names = owner_candidates[tag]
            if names:
                latest = max(d for d,n in names)
                choices = {n.upper():n for d,n in names if d==latest}
                if len(choices)==1:
                    p.update(owner=next(iter(choices.values())),owner_available=True,owner_source_url=spec["url"],
                             owner_as_of=latest,owner_basis="owner reported by latest case with usable owner data; verify current title")
                else:
                    p["owner_basis"] = "conflicting owner names on latest case date; verify title"
        found = fetch_parcels(grouped.values())
        fetch_buildings(found)
        for p in grouped.values():
            attach_parcel(p,found)
            priority(p)
        records = sorted(grouped.values(),key=lambda p:(-p["score"],not p["owner"],p["addr"]))[:core.LIMIT]
        core.write(folder/"cases.json",{"updated":collected,"records":records})
        health.update(status="collected",last_success=collected,records=count,published=len(records),
            owners=sum(bool(p["owner"]) for p in records),mailing_addresses=sum(bool(p["mail"]) for p in records),
            matched_parcels=sum(bool(p.get("parcel_source_url")) for p in records),scored=sum(p["score"]>0 for p in records),
            publisher_last_edit=(meta.get("editingInfo") or {}).get("lastEditDate"))
    except Exception as exc:
        health["error"] = str(exc)[:350]
        core.write(folder/"cases-coverage.json",health)
        raise
    core.write(folder/"cases-coverage.json",health)
    print(health,flush=True)
