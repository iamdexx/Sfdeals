"""Unit cap: SF Deals targets 1-4 unit parcels, so a parcel with more than max_units (default 4) units is never a lead, whatever signals it carries."""
import datetime as dt
from sfdeals import util
from sfdeals.metro import score, metros
from sfdeals.metro.rank import _ms, last_signal_ms, rank_key, iso

BASE = {"cid": "", "zip": "68100", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "NE", "x": {}, "units": 1, "units_raw": 1}


def cfg_for(*names, **extra):
    return {"name": "T", "state": "NE", "min_value": 0, "no_owner": True, **extra, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
            "signals": [{"name": n} for n in names], "derived": []}]}


def sg(tag, name, weight, **kw):
    return {"sig": name, "weight": weight, "label": name, "tag": tag, "addr": "", **kw}


def parcel(tag, units_raw, **kw):
    return {**BASE, "tag": tag, "addr": f"{tag} A ST", "units": units_raw or 1, "units_raw": units_raw, **kw}


def run_score(tmp_path, monkeypatch, parcels, sigs_, cfg):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ne")
    monkeypatch.setitem(metros.METROS, "t_ne", cfg)
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs_)
    score.run("t_ne")
    return util.load("leads.json")


def tags(out):
    return sorted(l["tag"] for l in out["leads"])


SIGS = [sg(t, "taxsale", 45) for t in "abcdefg"]
PARCELS = [parcel("a", 1), parcel("b", 4), parcel("c", 5), parcel("d", 14), parcel("e", 259), parcel("f", 0), parcel("g", None)]


def test_1_more_than_four_units_is_never_a_lead_even_on_a_tax_sale(tmp_path, monkeypatch):
    out = run_score(tmp_path, monkeypatch, PARCELS, SIGS, cfg_for("taxsale"))
    assert tags(out) == ["a", "b", "f", "g"] and out["hot"] == 4 and out["count"] == 4   # 1 and 4 units stay; 5, 14 and 259 go


def test_2_blank_or_zero_unit_counts_are_kept(tmp_path, monkeypatch):
    out = run_score(tmp_path, monkeypatch, [parcel("f", 0), parcel("g", None)], SIGS[5:], cfg_for("taxsale"))
    assert tags(out) == ["f", "g"]


def test_3_max_units_is_configurable_and_zero_turns_the_cap_off(tmp_path, monkeypatch):
    assert tags(run_score(tmp_path / "a", monkeypatch, PARCELS, SIGS, cfg_for("taxsale", max_units=2))) == ["a", "f", "g"]
    assert tags(run_score(tmp_path / "b", monkeypatch, PARCELS, SIGS, cfg_for("taxsale", max_units=0))) == sorted("abcdefg")


def test_4_absentee_only_leads_obey_the_cap_too(tmp_path, monkeypatch):
    ps = [parcel("a", 3, occ="N"), parcel("c", 12, occ="N")]
    out = run_score(tmp_path, monkeypatch, ps, [], cfg_for("taxsale"))
    assert tags(out) == [] and out["count"] == 1   # the 3-unit absentee-only lead is counted, not published; the 12-unit one is gone
