"""IRS auto-revocation list: parsing window, name normalizer, exact owner-name join, GOVBANK exemption, cache."""
import datetime as dt
import json
from pathlib import Path
from sfdeals.metro import irs, signals

LINES = [
    "\n", "\n",
    "992479042|LIBERATE OUR ELDERS SUPPORT SERVICES||2357 E 20TH ST|OAKLAND|CA|94601-1108|US|03|15-SEP-2026|08-DEC-2026|\n",
    "111111111|GRACE COMMUNITY CHURCH||100 MAIN STREET|CAMARILLO|CA|93010|US|03|01-FEB-2025|05-MAR-2025|\n",
    "222222222|OLD REVOKED FOUNDATION||1 A ST|FRESNO|CA|93701|US|03|01-FEB-2020|05-MAR-2020|\n",
    "333333333|REINSTATED ASSOCIATION||1 B ST|FRESNO|CA|93701|US|03|01-FEB-2025|05-MAR-2025|01-JUN-2026\n",
    "444444444|TEXAS CHURCH INC||1 C ST|AUSTIN|TX|78701|US|03|01-FEB-2026|05-MAR-2026|\n",
    "555555555|JOHN Q SMITH||1 D ST|FRESNO|CA|93701|US|03|01-FEB-2026|05-MAR-2026|\n",
    "666666666|BAD DATE INC||1 E ST|FRESNO|CA|93701|US|03|??|05-MAR-2026|\n",
]


def test_normalizer_unifies_corporate_suffixes_and_punctuation():
    assert irs.norm_name("The Grace Community Church, Inc.") == irs.norm_name("GRACE COMMUNITY CHURCH INCORPORATED") == "GRACE COMMUNITY CHURCH INC"
    assert irs.norm_name("Smith & Sons Foundation") == "SMITH AND SONS FOUNDATION"
    assert irs.norm_name(None) == ""


def test_parse_keeps_recent_unreinstated_california_organizations_only():
    rows = list(irs.parse(LINES, "CA", "2024-12-01"))
    assert [r["name"] for r in rows] == ["LIBERATE OUR ELDERS SUPPORT SERVICES", "GRACE COMMUNITY CHURCH"]  # old, reinstated, other-state, individual, bad-date rows dropped
    assert rows[1] == {"name": "GRACE COMMUNITY CHURCH", "city": "Camarillo", "zip": "93010", "street": "100 MAIN ST", "revoked": "2025-02-01"}
    assert not any(set(r) & {"ein", "phone", "contact"} for r in rows)  # organization name and address only


def test_signal_row_and_keep_for_owner_match():
    s = {"name": "exempt_revoked", "weight": 15, "label": "x", "tag_only": True, "owner_match": True, "govbank_exempt": True,
         "map": {"tag": None, "name": "name", "city": "city", "zip": "zip", "street": "street", "revoked": "revoked"}}
    r = signals.row({"name": "GRACE COMMUNITY CHURCH", "city": "Camarillo", "zip": "93010", "street": "100 MAIN ST", "revoked": "2025-02-01"}, s)
    assert r["tag"] == "" and r["owner_match"] and r["govbank_exempt"] and r["tag_only"] and signals.keep(r, s)
    assert not signals.keep(signals.row({"name": ""}, s), s)


def _run(tmp_path, monkeypatch, parcels, sigs):
    from sfdeals import util
    from sfdeals.metro import score, metros
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ca")
    monkeypatch.setitem(metros.METROS, "t_ca", {"name": "T", "state": "CA", "min_value": 0, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
                        "signals": [{"name": "exempt_revoked", "tag_only": True}, {"name": "code"}], "derived": []}]})
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs)
    score.run("t_ca")
    return util.load("leads.json")


def test_exact_name_and_location_join_keeps_churches_past_govbank_and_never_hot(tmp_path, monkeypatch):
    base = {"cid": "", "county": "C", "muni": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "", "mail_zip": "", "occ": "Y", "landuse": "",
            "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0, "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "CA", "x": {}, "units": 1}
    parcels = [
        {**base, "tag": "1", "addr": "100 MAIN ST", "zip": "93010", "owner": "GRACE COMMUNITY CHURCH INC"},      # name + zip: match (CHURCH is in GOVBANK)
        {**base, "tag": "2", "addr": "9 OTHER RD", "zip": "93999", "owner": "GRACE COMMUNITY CHURCH INC"},      # same name, other ZIP and street: no match
        {**base, "tag": "3", "addr": "5 ELM ST", "zip": "93010", "owner": "GRACE COMMUNITY CHURCH OF GOD"},     # similar name: no fuzzy match
        {**base, "tag": "4", "addr": "7 OAK ST", "zip": "93010", "owner": "FIRST BANK OF TEST", "occ": "N"},    # GOVBANK owner without the signal is still dropped
        {**base, "tag": "5", "addr": "8 PINE ST", "zip": "93999", "mail": "100 MAIN ST", "owner": "GRACE COMMUNITY CHURCH INC"},  # mailing street match
    ]
    org = {"sig": "exempt_revoked", "weight": 15, "label": "lost exemption", "tag": "", "addr": "", "tag_only": True, "owner_match": True, "govbank_exempt": True,
           "name": "Grace Community Church Incorporated", "city": "Camarillo", "zip": "93010", "street": "100 MAIN ST", "revoked": "2025-02-01"}
    out = _run(tmp_path, monkeypatch, parcels, [org])
    assert out["count"] == 2 and out["hot"] == 0  # tag only: ranked and shown, never hot; the 20-point entity penalty does not apply to a nonprofit
    assert sorted(l["tag"] for l in out["leads"]) == [] and out["absentee_only"] == 2
    # a hot parcel (open code case) that is also a matched nonprofit keeps its tag and its score
    out = _run(tmp_path, monkeypatch, parcels, [org, {"sig": "code", "weight": 25, "label": "c", "tag": "1", "addr": ""}])
    lead = out["leads"][0]
    assert out["hot"] == 1 and lead["tag"] == "1" and "exempt_revoked" in lead["tags"] and lead["score"] == 40


def test_revocations_cache_is_reused_within_a_week_and_never_stores_the_big_file(tmp_path, monkeypatch):
    from sfdeals import util
    from sfdeals.metro import bulk
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ca")
    calls = []
    import io, zipfile, os, tempfile
    fd, zp = tempfile.mkstemp(suffix=".zip"); os.close(fd)
    with zipfile.ZipFile(zp, "w") as z:
        z.writestr("data-download-revocation.txt", "".join(LINES))
    monkeypatch.setattr(bulk, "download", lambda url, last_modified=None, **k: (calls.append(url) or (zp, "Tue, 08 Dec 2026 10:24:22 GMT")))
    # the fixture's revocation dates are fixed, so use a window wide enough to include them
    s = {"state": "CA", "months": 120}
    rows = irs.revocations(s)
    assert len(calls) == 1 and [r["name"] for r in rows] == ["LIBERATE OUR ELDERS SUPPORT SERVICES", "GRACE COMMUNITY CHURCH", "OLD REVOKED FOUNDATION"]
    assert irs.revocations(s) == rows and len(calls) == 1  # fresh cache: no second download
    cached = json.loads(__import__("gzip").open(Path(tmp_path) / "t_ca" / irs.CACHE, "rt").read())
    assert cached["last_modified"] == "Tue, 08 Dec 2026 10:24:22 GMT" and set(cached["rows"][0]) == {"name", "city", "zip", "street", "revoked"}
