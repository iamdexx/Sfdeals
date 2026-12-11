"""Cross-reference obituaries against owner names on the FULL parcel set (not just listed leads).

A match needs the same surname AND the same place: the obituary's city equals the owner's mailing or property city,
or one of that city's ZIPs (city->ZIP pairs are read off the county's own parcel roll: mailing city/ZIP and situs
city/ZIP, so no outside ZIP database is needed) equals the owner's mailing or property ZIP.
A first name that disagrees rejects the pair. Common surnames never reach "high" without first name, middle initial
and exact city. Every match records its evidence so a human can check it in seconds."""
import re
from collections import Counter, defaultdict

from .names import owner_people, obit_person, canon_first

HIGH, MEDIUM = 85, 70


def norm_city(c):
    c = re.sub(r"[^A-Z ]", " ", (c or "").upper())
    c = re.sub(r"\s+(CA|CALIF|CALIFORNIA)$", "", re.sub(r"\s+", " ", c).strip())
    return c


def zip5(z):
    m = re.match(r"\s*(\d{5})", str(z or ""))
    return m.group(1) if m else ""


def owner_places(p):
    cities = {norm_city(p.get("mail_city")), norm_city(p.get("muni"))} - {""}
    zips = {zip5(p.get("mail_zip")), zip5(p.get("zip"))} - {""}
    return cities, zips


def city_zips(parcels):
    m = defaultdict(Counter)
    for p in parcels:
        for c, z in ((p.get("mail_city"), p.get("mail_zip")), (p.get("muni"), p.get("zip"))):
            c, z = norm_city(c), zip5(z)
            if c and z:
                m[c][z] += 1
    # a ZIP counts for a city when at least 3 rows (or 5% of the city's rows) pair them: typos don't widen a city
    return {c: {z for z, n in zs.items() if n >= 3 or n >= 0.05 * sum(zs.values())} for c, zs in m.items()}


def score_pair(person, ob, place_hit, surname_n, via_alt=False):
    """-> (score, evidence list) or None when the pair contradicts itself."""
    ev = []
    s = 30 if via_alt else 40
    ev.append(f"surname {person['last']}" + (" (second surname)" if via_alt else ""))
    s += place_hit[0]; ev.append(place_hit[1])
    of, pf = canon_first(ob["first"]), canon_first(person["first"])
    if pf and of:
        if len(pf) > 1 and pf == of:
            s += 30; ev.append(f"first name {person['first']}")
        elif (len(pf) == 1 or len(of) == 1) and pf[0] == of[0]:
            s += 10; ev.append(f"first initial {pf[0]}")
        else:
            return None
    else:
        ev.append("no first name on the roll")
    if person["mi"] and ob["mi"]:
        if person["mi"] == ob["mi"]:
            s += 10; ev.append(f"middle initial {ob['mi']}")
        else:
            s -= 15; ev.append(f"middle initial differs ({person['mi']} vs {ob['mi']})")
    if surname_n <= 3:
        s += 10; ev.append(f"rare surname ({surname_n} owners in the roll)")
    elif surname_n >= 30:
        s -= 25; ev.append(f"common surname ({surname_n} owners in the roll)")
    return s, ev


def match(parcels, obits, extra_owners=None):
    """parcels: rows with tag/owner/mail_city/mail_zip/zip/muni. extra_owners: {tag: [names]} from notices (OC tax notices).
    Returns ({tag: best match}, stats)."""
    extra_owners = extra_owners or {}
    cz = city_zips(parcels)
    people = {}
    surnames = Counter()
    for p in parcels:
        names = [p.get("owner") or ""] + list(extra_owners.get(p["tag"], []))
        ppl = [x for n in dict.fromkeys(names) if n for x in owner_people(n)]
        if ppl:
            people[p["tag"]] = (p, ppl)
            for last in {x["last"] for x in ppl if x["order"] in ("last-first", "last,first", "last-only")}:
                surnames[last] += 1
    by_last = defaultdict(list)
    for tag, (p, ppl) in people.items():
        for x in ppl:
            by_last[x["last"]].append((tag, x))
    best = {}
    for ob in obits:
        op = obit_person(ob.get("name", ""))
        if not op:
            continue
        oc = norm_city(ob.get("city"))
        ozips = cz.get(oc, set())
        for last, alt in [(op["last"], False)] + [(a, True) for a in op["alt_last"]]:
            for tag, person in by_last.get(last, ()):
                p = people[tag][0]
                cities, zips = owner_places(p)
                if oc and oc in cities:
                    hit = (25, f"obituary city {ob['city']} = owner {'mailing' if oc == norm_city(p.get('mail_city')) else 'property'} city")
                elif ozips & zips:
                    z = sorted(ozips & zips)[0]
                    hit = (20, f"obituary city {ob['city']} contains owner {'mailing' if z == zip5(p.get('mail_zip')) else 'property'} ZIP {z}")
                else:
                    continue
                weak = alt or person["order"] == "second-surname"
                if weak and (alt and person["order"] == "second-surname" or not surnames.get(last)):
                    continue  # a middle name read as a surname on both sides, or a token nobody in the roll has as a surname
                r = score_pair(person, op, hit, surnames.get(last, 0), weak)
                if not r:
                    continue
                sc, ev = r
                if sc < MEDIUM:
                    continue
                ev.append(f"owner parsed as {person['order']}")
                m = {"confidence": "high" if sc >= HIGH else "medium", "score": sc, "owner": p.get("owner") or (extra_owners.get(tag) or [""])[0],
                     "obit_name": ob["name"], "died": ob.get("died"), "seen": ob.get("seen"), "age": ob.get("age"), "obit_city": ob.get("city"),
                     "url": ob.get("url"), "source": ob.get("source"), "evidence": ev}
                if tag not in best or sc > best[tag]["score"]:
                    best[tag] = m
    stats = {"parcels": len(parcels), "matchable_owners": len(people), "obituaries": len(obits),
             "high": sum(1 for m in best.values() if m["confidence"] == "high"),
             "medium": sum(1 for m in best.values() if m["confidence"] == "medium")}
    return best, stats
