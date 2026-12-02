"""python -m sfdeals.pilot.run [init|orange|los_angeles|riverside|san_bernardino|san_diego]

Read-only public-source ingestion. Complete county snapshots are atomically published;
failed/incomplete sources never replace the last good leads. No credentials or proxies.
"""
import argparse
import csv
import datetime as dt
import io
import json
from pathlib import Path
import re
import time

from ..util import DATA, SUFFIX, fetch_json, fetch_text
from ..metro.parcels import num, pick

COUNTIES = json.loads(Path(__file__).with_name("counties.json").read_text())
OUT = DATA / "pilot"
LIMIT = 2500


def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")
    tmp.replace(path)


def apn(value):
    # Never cast parcel identifiers to numbers or remove leading zeroes.
    text = re.sub(r"[\s-]", "", str(value or "")).upper()
    return text if re.fullmatch(r"[A-Z0-9]+", text) else ""


def address(value):
    # Deliberately preserve unit numbers; generic norm_addr drops them.
    parts = re.sub(r"[.,]", "", str(value or "").upper()).split()
    return " ".join(SUFFIX.get(p, p) for p in parts)


def date_value(value):
    if value in (None, ""):
        return None
    try:
        if isinstance(value, (int, float)):
            return dt.datetime.fromtimestamp(value / 1000, dt.timezone.utc).date()
        text = str(value).strip()
        for fmt, n in (("%Y-%m-%d", 10), ("%m/%d/%Y", 10), ("%Y%m%d", 8)):
            try:
                return dt.datetime.strptime(text[:n], fmt).date()
            except ValueError:
                pass
    except (ValueError, OverflowError, OSError):
        pass
    return None


def query(url, **params):
    d = fetch_json(url + "/query", data={"f": "json", **params}, timeout=90)
    if "error" in d:
        raise RuntimeError(str(d["error"])[:250])
    return d


def metadata(spec):
    d = fetch_json(spec["url"] + "?f=json", timeout=60)
    if "error" in d:
        raise RuntimeError(str(d["error"])[:250])
    required = set()
    for fields in spec["map"].values():
        required.update(fields if isinstance(fields, list) else [fields])
    missing = required - {f["name"] for f in d.get("fields", [])}
    if missing:
        raise RuntimeError("Source schema changed; missing fields: " + ", ".join(sorted(missing)))
    count = query(spec["url"], where=spec.get("where", "1=1"), returnCountOnly="true").get("count")
    if not isinstance(count, int) or count < 0:
        raise RuntimeError("Source did not return a valid count")
    return d, count


def rows(spec, meta, expected):
    page = min(1000, meta.get("maxRecordCount", 1000))
    if page < 1:
        raise RuntimeError("Invalid source page limit")
    oid = meta.get("objectIdField") or next((f["name"] for f in meta["fields"] if f["type"] == "esriFieldTypeOID"), None)
    if not oid or not meta.get("advancedQueryCapabilities", {}).get("supportsPagination"):
        raise RuntimeError("Source lacks stable paginated reads")
    fields = []
    for f in spec["map"].values():
        fields.extend(f if isinstance(f, list) else [f])
    offset, last_id = 0, None
    while offset < expected:
        d = query(spec["url"], where=spec.get("where", "1=1"), outFields=",".join(dict.fromkeys([oid] + fields)),
                  returnGeometry="false", orderByFields=oid, resultOffset=offset, resultRecordCount=page)
        features = d.get("features")
        if not isinstance(features, list) or not features:
            raise RuntimeError(f"Incomplete pagination: {offset} of {expected}")
        for feature in features:
            row = feature["attributes"]
            current = row[oid]
            if last_id is not None and current <= last_id:
                raise RuntimeError("Repeated or unordered page; refusing partial snapshot")
            last_id = current
            yield row
        offset += len(features)
        # Honor the service's actual page size, never stop just because it is short.
        time.sleep(0.15)
    if offset != expected or query(spec["url"], where=spec.get("where", "1=1"), returnCountOnly="true").get("count") != expected:
        raise RuntimeError("Source changed during collection; rerun for a consistent snapshot")


def parcel(raw, cfg, collected):
    m = cfg["map"]
    g = lambda key: pick(raw, m[key]) if key in m else None
    pid = apn(g("apn"))
    return {"tag": cfg["fips"] + "-" + pid, "cid": pid, "apn": pid,
            "addr": address(g("addr")), "owner": str(g("owner") or "").strip(),
            "mail": str(g("mail") or "").strip(), "mail_city": str(g("mail_city") or "").strip(),
            "mail_state": "", "mail_zip": "", "zip": str(g("zip") or "")[:5],
            "county": cfg["name"], "muni": str(g("muni") or "").strip(), "st": "CA",
            "landuse": g("landuse"), "units": int(num(g("units"))) if num(g("units")) else None,
            "year": num(g("year")), "res_sqft": num(g("res_sqft")), "value": None,
            "score": 0, "why": ["research only"], "signals": {}, "as_of": collected[:10],
            "source_url": cfg["url"], "retrieved_at": collected,
            "owner_available": bool(g("owner")), "residential_verified": False}


def signals(cfg, collected):
    spec = cfg.get("signal")
    if not spec:
        return {}, None
    result = {}
    if spec["kind"] == "arcgis":
        meta, count = metadata(spec)
        for a in rows(spec, meta, count):
            date = date_value(a.get(spec["map"]["date"]))
            fresh = date is not None and 0 <= (dt.date.today() - date).days <= 90
            key = apn(a.get(spec["map"]["apn"]))
            if key:
                result.setdefault(key, []).append({"sig": "taxsale", "label": spec["name"],
                    "weight": spec["weight"], "link": spec["url"], "date": date.isoformat() if date else None,
                    "owed": a.get(spec["map"]["owed"]), "fresh": fresh, "retrieved_at": collected})
    else:
        text = fetch_text(spec["url"], timeout=120)
        reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
        required = {"Case Number", "Status of Case", "Address House Number", "Address Street Name", "Address Zip", "Date Case Generated", "Date Case Closed"}
        if not required.issubset(reader.fieldnames or []):
            raise RuntimeError("LADBS CSV schema changed")
        count = 0
        for a in reader:
            count += 1
            if a["Status of Case"] != "O" or a["Date Case Closed"].strip():
                continue
            addr = address(" ".join(a.get("Address " + k) or "" for k in ("House Number", "House Fraction Number", "Street Direction", "Street Name", "Street Suffix", "Street Suffix Direction")))
            key = (addr, a["Address Zip"][:5])
            if addr and len(key[1]) == 5:
                result.setdefault(key, []).append({"sig": "code", "label": spec["name"],
                    "weight": spec["weight"], "link": spec["url"], "case": a["Case Number"],
                    "date": a["Date Case Generated"], "fresh": True, "retrieved_at": collected})
    return result, {"url": spec["url"], "records": count, "status": "collected", "retrieved_at": collected}


def apply_signals(p, items):
    # Source-backed candidates are not confirmed motivation, ownership or sale status.
    residential = bool(re.search(r"single.family|condo|duplex|triplex|fourplex|residential|sfd|mh on foundation", str(p["landuse"] or ""), re.I))
    p["residential_verified"] = residential
    for s in items:
        p["signals"].setdefault(s["sig"], []).append(s)
    active = [s for s in items if s["fresh"] and residential]
    if active:
        p["score"] = sum({s["sig"]: s["weight"] for s in active}.values())
        p["why"] = list(dict.fromkeys(s["label"] for s in active))
    elif items:
        p["why"] = ["research only", "source status/date or residential use needs verification"]
    return p


def collect(key):
    cfg, collected = COUNTIES[key], stamp()
    folder = OUT / key
    previous = json.loads((folder / "coverage.json").read_text()) if (folder / "coverage.json").exists() else {}
    health = {"county": cfg["name"], "checked_at": collected, "status": "failed", "note": cfg["note"],
              "url": cfg["url"], "resources": cfg["resources"], "last_success": previous.get("last_success")}
    try:
        meta, count = metadata(cfg)
        print(f"{key}: validated schema; scanning {count} source rows", flush=True)
        signal_index, signal_health = signals(cfg, collected)
        health.update(source_records=count, publisher_last_edit=(meta.get("editingInfo") or {}).get("lastEditDate"), signal_source=signal_health)
        research, seen, matches, inspected = [], set(), {}, 0
        if not cfg.get("inventory_only"):
            for raw in rows(cfg, meta, count):
                inspected += 1
                if inspected % 100000 == 0:
                    print(f"{key}: scanned {inspected}/{count}", flush=True)
                p = parcel(raw, cfg, collected)
                if not p["apn"] or p["apn"] in seen:
                    continue
                seen.add(p["apn"])
                if not re.match(r"^[1-9]\d*\b", p["addr"]):
                    continue
                match_key = p["apn"] if (cfg.get("signal") or {}).get("kind") == "arcgis" else (p["addr"], p["zip"])
                if match_key in signal_index:
                    matches.setdefault(match_key, []).append(p)
                # Bounded research sample; never pretend it is an exhaustive lead list.
                if len(research) < LIMIT:
                    research.append(p)
        enriched = []
        ambiguous = 0
        for match_key, ps in matches.items():
            if len(ps) != 1:
                ambiguous += 1
                continue
            enriched.append(apply_signals(ps[0], signal_index[match_key]))
        # All source-backed candidates compete for the published cap; dedupe the research sample.
        by_tag = {p["tag"]: p for p in research}
        by_tag.update({p["tag"]: p for p in enriched})
        ordered = sorted(by_tag.values(), key=lambda p: (-p["score"], p["addr"], p["tag"]))
        hot = sum(p["score"] > 0 for p in enriched)
        leads = ordered[:LIMIT]
        write(folder / "leads.json", {"as_of": collected[:10], "updated": collected, "count": len(seen),
            "hot": hot, "absentee_only": 0, "research_only": sum(p["score"] == 0 for p in leads),
            "published": len(leads), "limit": LIMIT, "leads": leads})
        write(folder / "buyers.json", [])
        health.update(status="inventory_only" if cfg.get("inventory_only") else "collected", last_success=collected,
            inspected=inspected, unique_parcels=len(seen), published=len(leads), source_backed=hot,
            ambiguous_joins=ambiguous, unmatched_signal_keys=len(set(signal_index) - set(matches)),
            sample_note="At most 2500 records per county, prioritizing source-backed candidates. Full source counts do not mean complete distress coverage.")
    except Exception as exc:  # preserve last good data, but expose failures and fail CI
        health["error"] = str(exc)[:350]
        write(folder / "coverage.json", health)
        raise
    write(folder / "coverage.json", health)
    print(json.dumps(health))


ANAHEIM = {
    "url": "https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/CodeEnforcementCasesPublic/FeatureServer/0",
    "where": "casestatus IN ('Received','Review')",
    "map": {"apn": "parcel", "addr": "address", "case": "casenumber", "status": "casestatus", "date": "opendate", "closed": "closeddate"},
}


def collect_cases():
    """Anaheim only. Unconfirmed complaints/review cases, never scored as residential distress."""
    folder, collected = OUT / "orange", stamp()
    old = json.loads((folder / "cases-coverage.json").read_text()) if (folder / "cases-coverage.json").exists() else {}
    health = {"status": "failed", "url": ANAHEIM["url"], "checked_at": collected,
              "last_success": old.get("last_success"), "note": "Anaheim only. Received/Review cases are not confirmed violations. Residential use, current status and parcel matches require verification; some source APNs omit leading zeroes, which are NOT guessed."}
    try:
        meta, count = metadata(ANAHEIM)
        grouped = {}
        for a in rows(ANAHEIM, meta, count):
            closed = date_value(a.get("closeddate"))
            # The publisher uses 1899/1900 sentinel close dates for these active statuses.
            if a.get("casestatus") not in ("Received", "Review") or (closed and closed.year > 1900):
                continue
            case, pid = apn(a.get("casenumber")), apn(a.get("parcel"))
            addr = re.sub(r"\s+ANAHEIM[ ,]+CA(?:LIFORNIA)?[ ,]+\d{5}(?:-\d{4})?\s*$", "", str(a.get("address") or ""), flags=re.I)
            if not case or not re.match(r"^[1-9]\d*\b", addr):
                continue
            tag = "06059-" + pid if len(pid) == 8 and pid.isdigit() else "06059-CASE-" + case
            p = grouped.setdefault(tag, {**parcel({}, COUNTIES["orange"], collected), "tag": tag, "cid": pid,
                "apn": pid, "addr": address(addr), "muni": "Anaheim", "source_url": ANAHEIM["url"],
                "why": ["research only", "Anaheim case review (verify property use)"], "opened": ""})
            opened = date_value(a.get("opendate"))
            day = opened.isoformat() if opened else ""
            p["opened"] = max(p["opened"], day)
            p["signals"].setdefault("code", []).append({"sig": "code", "label": "Anaheim case: " + a["casestatus"],
                "case": a["casenumber"], "date": day, "link": ANAHEIM["url"], "weight": 0, "fresh": False,
                "retrieved_at": collected})
        records = sorted(grouped.values(), key=lambda p: (p["opened"], p["tag"]), reverse=True)[:LIMIT]
        write(folder / "cases.json", {"updated": collected, "records": records})
        health.update(status="collected", last_success=collected, records=count, published=len(records),
                      publisher_last_edit=(meta.get("editingInfo") or {}).get("lastEditDate"))
    except Exception as exc:
        health["error"] = str(exc)[:350]
        write(folder / "cases-coverage.json", health)
        raise
    write(folder / "cases-coverage.json", health)
    print(json.dumps(health), flush=True)


def initialize():
    for key, cfg in COUNTIES.items():
        folder = OUT / key
        if not (folder / "coverage.json").exists():
            write(folder / "coverage.json", {"county": cfg["name"], "status": "not_run", "url": cfg["url"], "note": cfg["note"], "resources": cfg["resources"]})
        if not (folder / "leads.json").exists():
            write(folder / "leads.json", {"count": 0, "hot": 0, "absentee_only": 0, "published": 0, "leads": []})
            write(folder / "buyers.json", [])
    write(OUT / "markets.json", {k: {"name": v["name"], "st": "CA", "key": k, "q": " " + v["name"] + " CA",
        "sigs": ["all", "research only", "code case", "Tax sale"],
        "lookup": '<a href="' + v["lookup"] + '" target="_blank">Official property lookup</a>',
        "title_cos": "a California escrow/title office", "title_call": "a California escrow/title office",
        "law": "Use California counsel-approved agreements and comply with foreclosure, solicitation and privacy requirements. No California contract template is supplied.",
        "groups": "local investor groups", "prefc": "Research indicators are not proof of distress, vacancy or motivation. Verify status at the source.",
        "sos": '<a href="https://bizfileonline.sos.ca.gov/search/business" target="_blank">CA business search</a>',
        "buyers_h": "Verified buyers", "buyers_note": "No verified cash-buyer feed is connected. Add independently verified contacts above.",
        "buyers_empty": "No automated buyer claims.", "repairs": "Use local contractor estimates and verified sold comparables; the offer calculator is only a scenario tool.",
        "sources": v["note"], "contracts": "ca"} for k, v in COUNTIES.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("county", choices=["init", "orange_cases", *COUNTIES])
    args = parser.parse_args()
    initialize()
    if args.county == "orange_cases":
        collect_cases()
    elif args.county != "init":
        failures = []
        if args.county == "orange":
            try:
                collect_cases()
            except Exception as exc:
                failures.append(str(exc))
        try:
            collect(args.county)
        except Exception as exc:
            failures.append(str(exc))
        if failures:
            raise SystemExit("; ".join(failures))
