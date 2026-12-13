"""Second wave of SoCal public-index sources: Anaheim permits, OC complaints, EPIC-LA permits, OC tax-map flag.
Every one is a medium tag (tag_only) and optional; none may make a lead hot on its own or break a run."""
import json
import re
from pathlib import Path
from sfdeals.metro import signals

CFG = Path(__file__).resolve().parent.parent / "sfdeals" / "metro" / "configs"


def sigs(metro):
    return json.loads((CFG / f"{metro}.json").read_text())["counties"][0]["signals"]


def by_source(metro, source):
    return next(s for s in sigs(metro) if s.get("source") == source)


def medium(s):
    assert s["tag_only"] and s["optional"], s["source"]  # never hot alone, never blocks a run
    assert "2025-" not in s.get("where", "") and "2026-" not in s.get("where", "")  # windows are relative


def score_leads(tmp_path, monkeypatch, parcels, sigs_, cfg):
    from sfdeals import util
    from sfdeals.metro import score, metros
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ca")
    monkeypatch.setitem(metros.METROS, "t_ca", cfg)
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs_)
    score.run("t_ca")
    return util.load("leads.json")


BASE = {"cid": "", "zip": "90001", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "CA", "x": {}, "units": 1, "units_raw": 1}


def cfg_for(*names, **kw):
    return {"name": "T", "state": "CA", "min_value": 0, "no_owner": True, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
            "signals": [{"name": n, **({"tag_only": True} if t else {})} for n, t in names], "derived": []}], **kw}


def test_anaheim_permit_expired_entry_and_row():
    s = by_source("orangeco_ca", "anaheim_permits")
    medium(s)
    assert s["name"] == "permit_expired" and s["weight"] == 20 and "CURRENT_DATE - 1095" in s["where"]
    assert not {"contractorsname", "contractorsphone"} & set(s["map"].values())  # no contractor names or phone numbers
    r = signals.row({"parcel": "25320301", "address": "1102 S Torry Pl Anaheim, Ca 92806", "casenumber": "BLD2026-03232", "typeofwork": "Trade Only",
                     "casestatus": "Expired", "applicationreceived": 1783987200000, "description": "Electrical: 200 Amp Main Panel Upgrade Ref:inv2025-00407"}, s)
    assert r["tag"] == "253-203-01" and r["addr"] == "1102 S TORRY PL" and r["tag_only"] and signals.keep(r, s)
    assert not signals.keep(signals.row({"parcel": None, "address": "Anaheim, Ca"}, s), s)  # no parcel and no street number: dropped
    code = by_source("orangeco_ca", "anaheim_code")
    assert code["weight"] == 25 and not code.get("tag_only") and "Expired" not in code["where"]  # open-case signal untouched


def test_permit_tag_adds_score_but_never_hot(tmp_path, monkeypatch):
    parcels = [{**BASE, "tag": "1", "addr": "1 A ST"}, {**BASE, "tag": "2", "addr": "2 A ST"}]
    sg = [{"sig": "permit_expired", "weight": 20, "label": "x", "tag": "1", "addr": "", "tag_only": True},
          {"sig": "code", "weight": 25, "label": "y", "tag": "2", "addr": ""}, {"sig": "permit_expired", "weight": 20, "label": "x", "tag": "2", "addr": "", "tag_only": True}]
    out = score_leads(tmp_path, monkeypatch, parcels, sg, cfg_for(("permit_expired", True), ("code", False)))
    assert out["count"] == 2 and out["hot"] == 1 and [l["tag"] for l in out["leads"]] == ["2"]
    assert out["leads"][0]["score"] == 45 and "permit_expired" in out["leads"][0]["tags"]


def test_oc_complaint_entries_are_medium_and_parcel_level():
    a, i = by_source("orangeco_ca", "anaheim_complaints_12mo"), by_source("orangeco_ca", "irvine_complaints_12mo")
    for s in (a, i):
        medium(s)
        assert s["name"] == "complaint_311" and s["weight"] == 10 and "CURRENT_DATE - 365" in s["where"] and s["addr_only"]
        assert not {"ownername", "complainant", "phone", "contact"} & {v.lower() for v in s["map"].values() if v}  # no complainant or owner fields
    assert a["map"]["tag"] == "parcel" and i["map"]["tag"] is None
    r = signals.row({"parcel": "07116214", "address": "922 N Monterey St\nAnaheim, Ca 92801", "casenumber": "COD2026-11649", "description": "Unpermitted Construction",
                     "casestatus": "Received", "opendate": 1796860800000}, a)
    assert r["tag"] == "071-162-14" and r["addr"] == "922 N MONTEREY ST"
    r = signals.row({"USER_FULL_ADDRESS": "8065 Marine Way", "USER_Case_": "25-1952", "USER_Topic": "Property Maintenance & Public Nuisance", "USER_Status": "Closed", "USER_Date_opened": 1765497600000}, i)
    assert r["tag"] == "" and r["addr"] == "8065 MARINE WAY" and signals.keep(r, i)
    for old in ("anaheim_code", "irvine_code"):  # existing open-case signals untouched
        s = by_source("orangeco_ca", old)
        assert s["name"] == "code" and s["weight"] == 25 and not s.get("tag_only")


def test_two_complaint_layers_share_one_signal_name_without_double_counting(tmp_path, monkeypatch):
    parcels = [{**BASE, "tag": "1", "addr": "1 A ST"}, {**BASE, "tag": "2", "addr": "2 A ST"}]
    c = {"sig": "complaint_311", "weight": 10, "label": "c", "addr": "", "tag_only": True}
    sg = [{**c, "tag": "1"}, {**c, "tag": "1"}, {"sig": "code", "weight": 25, "label": "y", "tag": "2", "addr": ""}, {**c, "tag": "2"}]
    out = score_leads(tmp_path, monkeypatch, parcels, sg, cfg_for(("complaint_311", True), ("code", False)))
    assert out["hot"] == 1 and out["count"] == 2
    assert next(l for l in out["leads"] if l["tag"] == "2")["score"] == 25  # code 25 and the 311 tag are one enforcement family: counted once


def test_epicla_expired_permits_unincorporated_only_and_ain_join():
    s = by_source("losangel_ca", "epicla_permits")
    medium(s)
    assert s["name"] == "permit_expired" and "{since:1095}" in s["where"] and "Unincorporated%" in s["where"]
    assert s["map"]["tag"] == "MAIN_AIN" and s["units_max"] == 4
    r = signals.row({"MAIN_AIN": "5827019033", "MAIN_ADDRESS": " 243 W Woodbury Road, Altadena CA 91001", "CASENUMBER": "UNC-BLDR230424003686",
                     "WORKCLASS_NAME": "Addition/Alteration", "STATUS": "Expired", "APPLY_DATE": 1682323200000, "PERMIT_VALUATION": 18000, "DESCRIPTION": "x"}, s)
    assert r["tag"] == "5827019033" and len(r["tag"]) == 10 and r["addr"] == "243 W WOODBURY RD"
    ladbs = by_source("losangel_ca", "ladbs_permits_expired")  # City of LA expired permits: still its own entry, unchanged
    assert ladbs["name"] == "permit_expired" and ladbs["weight"] == 10 and ladbs["tag_only"]


def test_oc_tax_map_delinquent_flag_is_tag_only_and_never_automates_the_bill_site():
    s = by_source("orangeco_ca", "oc_ttc_delinquent_flag")
    medium(s)
    assert s["name"] == "tax_delinquent" and s["where"] == "Delinquent = 1" and s["page"] == 1000
    assert "taxbill.octreasurer.gov" not in s["url"] and "octreasurer" not in s["url"]
    r = signals.row({"AssessmentNo": "071-255-15", "SiteAddress": "1180 N VENTURA ST", "ta": 14196.9, "UseDqLanduse": "163",
                     "ViewPayBill": "https://taxbill.octreasurer.gov/secured/apn?apn=07125515"}, s)
    assert r["tag"] == "071-255-15" and r["tax_amount"] == 14196.9 and r["tag_only"]
    pkg = Path(__file__).resolve().parent.parent / "sfdeals"
    for f in pkg.rglob("*.py"):  # nothing in the code base fetches the CAPTCHA-gated bill site (the link is only stored for a person to open)
        assert not re.search(r"(fetch|urlopen|requests\.get|arcgis)\w*\([^)]*taxbill\.octreasurer", f.read_text()), f


def test_tax_flag_alongside_the_power_to_sell_notice_does_not_make_new_hot_leads(tmp_path, monkeypatch):
    parcels = [{**BASE, "tag": str(i), "addr": f"{i} A ST"} for i in (1, 2)]
    sg = [{"sig": "tax_delinquent", "weight": 30, "label": "t", "tag": "1", "addr": "", "tag_only": True},
          {"sig": "taxsale", "weight": 45, "label": "n", "tag": "2", "addr": ""}, {"sig": "tax_delinquent", "weight": 30, "label": "t", "tag": "2", "addr": "", "tag_only": True}]
    out = score_leads(tmp_path, monkeypatch, parcels, sg, cfg_for(("tax_delinquent", True), ("taxsale", False)))
    assert out["count"] == 2 and out["hot"] == 1  # the flag alone is a lead, never hot; a notice parcel keeps its hot status and scores 45
    assert next(l for l in out["leads"] if l["tag"] == "2")["score"] == 45  # taxsale 45 and the tax flag (30) are one tax family: counted once
