import datetime as dt
import gzip
import json

import pytest

from sfdeals import util
from sfdeals.obits import echovita, fetch, match as M
from sfdeals.obits.names import owner_people, obit_person

ITEM = ('<a class="text-name-obit-in-list text-color-default" href="/us/obituaries/ca/{c}/{s}-{i}" title="Read the obituary of {n}">{n}</a>'
        '<p class="mb-0 text-info-obit-in-list "><i class="fal fa-calendar-alt mr-1"></i><span class="my-auto">{d}</span>{a}</p>')


def page(items, city="el-centro"):
    return "".join(ITEM.format(c=city, s=n.lower().replace(" ", "-"), i=i, n=n, d=d,
                               a=f'<span class=" ml-1"> ({age} years old)</span>' if age else "") for i, n, d, age in items)


def test_parse_listing():
    r = echovita.parse(page([(22541535, "Ralph Angel Schemel", "December 4, 2026", 74), (22541670, "Ezequiel Lomeli", "2026", None)]), "El Centro")
    assert r[0] == {"id": 22541535, "name": "Ralph Angel Schemel", "city": "El Centro", "city_slug": "el-centro", "state": "CA",
                    "died": "2026-12-04", "age": 74, "url": "https://www.echovita.com/us/obituaries/ca/el-centro/ralph-angel-schemel-22541535",
                    "source": "echovita"}
    assert r[1]["died"] is None and r[1]["age"] is None


def people(s):
    return {(p["last"], p["first"], p["order"]) for p in owner_people(s)}


def test_owner_names():
    assert ("FIELD", "THOMAS", "last,first") in people("FIELD, THOMAS ROSS")
    p = people("CARTER ARTTICE & MILDRED")
    assert ("CARTER", "ARTTICE", "last-first") in p and ("CARTER", "MILDRED", "joint-first") in p
    p = people("MOORE II ALBERT F & MOORE CITLALI R JT")
    assert ("MOORE", "ALBERT", "last-first") in p and ("MOORE", "CITLALI", "last-first") in p
    assert ("SMITH", "", "last-only") in people("SMITH FAMILY TRUST")
    assert ("KNECHT", "AVA", "first-last") in people("AVA CADELL KNECHT SURVIVORS TRUST DATED 10 3 2014")
    assert ("AMAVIZCA", "OFELIA", "last-first") in people("AMAVIZCA OFELIA TR")
    assert owner_people("ANAHEIM GARDENS HOMEOWNERS ASSN") == [] and owner_people("ACME HOLDINGS LLC") == []


def test_obit_names():
    assert obit_person("Fred Norris Sr.") == {"last": "NORRIS", "alt_last": [], "first": "FRED", "mi": ""}
    o = obit_person("Mary (Smith) Jones")
    assert o["last"] == "JONES" and o["first"] == "MARY"
    assert obit_person("Matias Ramirez Campos")["alt_last"] == ["RAMIREZ"]
    assert obit_person("Cher") is None


def parcel(tag, owner, mail_city="El Centro", mail_zip="92243", zip_="92243"):
    return {"tag": tag, "owner": owner, "mail_city": mail_city, "mail_zip": mail_zip, "zip": zip_, "muni": ""}


ROLL = [parcel(f"f{i}", f"FILLER{i} JOHN") for i in range(5)] + [parcel(f"g{i}", f"GARCIA PERSON{i}") for i in range(40)]


def ob(name, city="El Centro", died="2026-11-20"):
    return {"id": 1, "name": name, "city": city, "died": died, "seen": "2026-11-21", "url": "u", "source": "echovita"}


def test_rare_surname_first_name_is_high():
    best, st = M.match(ROLL + [parcel("a", "WAYCOTT ANTHONY C & ELIZABETH")], [ob("Anthony Clark Waycott")])
    m = best["a"]
    assert m["confidence"] == "high" and m["died"] == "2026-11-20"
    assert any("first name ANTHONY" in e for e in m["evidence"]) and any("middle initial C" in e for e in m["evidence"])
    assert st["high"] == 1


def test_common_surname_never_high_and_needs_first_name():
    roll = ROLL + [parcel("a", "GARCIA REBECCA S TR"), parcel("b", "GARCIA")]
    best, _ = M.match(roll, [ob("Rebecca S Garcia")])
    assert best["a"]["confidence"] == "medium"
    assert "b" not in best  # last name + place alone on a common surname is not a match


def test_first_name_conflict_rejects_and_place_is_required():
    roll = ROLL + [parcel("a", "WAYCOTT BRIAN"), parcel("b", "WAYCOTT ANTHONY", mail_city="Yuma", mail_zip="85364", zip_="85364")]
    best, _ = M.match(roll, [ob("Anthony Waycott")])
    assert best == {}


def test_zip_from_parcel_roll_city_pairs():
    # obituary city "Heber" maps to 92249 through other rows that pair the city and ZIP; the owner mails from 92249
    roll = ROLL + [parcel(f"h{i}", f"X{i} Y", mail_city="Heber", mail_zip="92249") for i in range(3)] + \
        [parcel("a", "ZYLSTRA PAUL", mail_city="", mail_zip="92249", zip_="")]
    best, _ = M.match(roll, [ob("Paul Zylstra", city="Heber")])
    assert best["a"]["confidence"] == "high" and any("ZIP 92249" in e for e in best["a"]["evidence"])


def test_middle_name_is_not_a_surname():
    best, _ = M.match(ROLL + [parcel("a", "MARINI WILLIAM DAVID")], [ob("David William Yaryan")])
    assert best == {}


def test_refresh_window_incremental_and_blocked(tmp_path, monkeypatch):
    monkeypatch.setattr(fetch, "DATA", tmp_path)
    monkeypatch.setitem(fetch.METROS, "t_ca", {"state": "ca", "cities": ["El Centro"]})
    today = dt.date(2026, 12, 11)
    pages = {1: page([(301, "Bo Undated Person", "2026", None), (300, "Ann New Person", "December 1, 2026", 80), (298, "Ed Undated Older", "2026", None)]),
             2: page([(200, "Cy Old Person", "May 1, 2026", 90), (199, "Di Older Person", "April 1, 2026", 91)])}
    calls = []

    def getter(url):
        calls.append(url)
        n = int(url.split("page=")[1]) if "page=" in url else 1
        return pages.get(n, "")
    r = fetch.refresh("t_ca", today=today, getter=getter)
    names = [o["name"] for o in r["obits"]]
    assert names == ["Bo Undated Person", "Ann New Person"]  # old deaths fall out; undated kept only if posted after an in-window death
    assert len(calls) == 2  # page 2 is entirely before the window: stop
    calls.clear()
    r = fetch.refresh("t_ca", today=today, getter=getter)
    assert len(calls) == 1 and r["count"] == 2  # nightly run stops at the first page with nothing new

    def blocked(url):
        raise echovita.Blocked("HTTP 429")
    r = fetch.refresh("t_ca", today=today, getter=blocked)
    assert r["sources"]["echovita"]["error"].startswith("blocked") and r["count"] == 2  # state kept, nothing worked around


def test_score_tags_deceased_on_full_roll(tmp_path, monkeypatch):
    from sfdeals.metro import score
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("imperial_ca")
    d = tmp_path / "imperial_ca"
    d.mkdir()
    base = {"county": "Imperial County", "occ": "N", "mail_state": "CA", "value": 90000, "res_sqft": 1200, "year": 1980,
            "units": 1, "landuse": "R1", "muni": "", "careof": ""}
    rows = [{**base, "tag": f"f{i}", "addr": f"{i} MAIN ST", "owner": f"FILLER{i} JOHN", "mail": "1 PO BOX", "mail_city": "El Centro",
             "mail_zip": "92243", "zip": "92243"} for i in range(5)]
    rows += [{**base, "tag": "dead", "addr": "9 ELM ST", "owner": "WAYCOTT ANTHONY C", "mail": "5 OAK AVE", "mail_city": "El Centro",
              "mail_zip": "92243", "zip": "92243"}]
    with gzip.open(d / "parcels.json.gz", "wt") as f:
        json.dump(rows, f)
    with gzip.open(d / "signals.json.gz", "wt") as f:
        json.dump([], f)
    (d / "obituaries.json").write_text(json.dumps({"updated": "x", "obits": [ob("Anthony Clark Waycott")]}))
    monkeypatch.setattr(util, "source_check", lambda *a, **k: None)
    score.run("imperial_ca")
    leads = json.loads((d / "leads.json").read_text())
    hot = [l for l in leads["leads"] if l["tag"] == "dead"]
    assert hot and "recently deceased owner" in hot[0]["why"] and hot[0]["obit"]["confidence"] == "high"
    assert hot[0]["signals"]["deceased"][0]["url"] == "u"
    assert leads["hot"] == 1  # absentee-only fillers are counted, not hot
    m = json.loads((d / "obit_matches.json").read_text())
    assert m["stats"]["high"] == 1 and m["matches"][0]["addr"] == "9 ELM ST"
