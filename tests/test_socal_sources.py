"""SoCal public-index sources: rolling date windows, slot-style lien rows, tag-only/optional layers, units cap, heatmap."""
import datetime as dt
import json
from pathlib import Path
from sfdeals.metro import signals

CFG = Path(__file__).resolve().parent.parent / "sfdeals" / "metro" / "configs"


def test_since_rolls_the_window():
    d = (dt.date.today() - dt.timedelta(days=365)).isoformat()
    assert signals.since("notice_date > '{since:365}'") == f"notice_date > '{d}'"
    assert signals.since("1=1") == "1=1" and signals.since(None) == ""


def test_slot_rows_pick_matching_agencies_and_amount_band():
    sl = {"n": 3, "name": "F%d_AGENCY_NAME", "amt": "F%d_LIEN_AMT", "match": ["LA CO HAZ ABATE 62", "LA CTY B&S NUIS 21"],
          "labels": {"LA CO HAZ ABATE 62": "weed"}, "min_amt": 150}
    a = {"F1_AGENCY_NAME": "SAFE CLEAN WATER83", "F1_LIEN_AMT": 90, "F2_AGENCY_NAME": "LA CO HAZ ABATE 62", "F2_LIEN_AMT": 812.5,
         "F3_AGENCY_NAME": "LA CTY B&S NUIS 21", "F3_LIEN_AMT": 40}
    r = signals.slot_rows(dict(a), sl)
    assert r["_agency"] == "weed" and r["_amt"] == 812.5
    assert signals.slot_rows(dict(a), {**sl, "min_amt": 0, "max_amt": 150})["_agency"] == "LA CTY B&S NUIS 21"
    assert signals.slot_rows({"F1_AGENCY_NAME": "SAFE CLEAN WATER83", "F1_LIEN_AMT": 9}, sl) is None


def test_row_carries_tag_only_and_units_cap():
    s = {"name": "eviction_notice", "weight": 15, "label": "x", "tag_only": True, "units_max": 4,
         "map": {"tag": "apn", "addr": "officialaddress", "notice_date": "notice_date"}}
    r = signals.row({"apn": "5534026024", "officialaddress": "6047 W Barton Ave", "notice_date": "2026-10-24"}, s)
    assert r["tag"] == "5534026024" and r["tag_only"] and r["units_max"] == 4 and signals.keep(r, s)


def test_socal_configs_new_sources_are_well_formed():
    la = json.loads((CFG / "losangel_ca.json").read_text())
    sig = {s["name"]: s for s in la["counties"][0]["signals"]}
    assert not sig["abatement_lien"].get("tag_only") and sig["abatement_lien"]["weight"] >= 25  # strong: makes the lead hot
    for n in ("housing_complaint", "blight_311", "demolition", "permit_expired", "eviction_notice", "weed_declared"):
        assert sig[n]["tag_only"] and sig[n]["optional"], n  # medium: ranked and shown, never hot alone, never blocks the list
    ev = sig["eviction_notice"]
    assert ev["units_max"] == 4 and "At-Fault" in ev["where"] and "{since:365}" in ev["where"]
    assert set(ev["map"]) == {"tag", "notice_date", "notice_type"}  # parcel-level facts only: no address, unit or tenant fields
    for s in sig.values():
        assert "2025-" not in s.get("where", "")  # no fixed date literals: windows roll
    sd = json.loads((CFG / "sandiego_ca.json").read_text())
    assert sd["counties"][0]["heatmap"]["days"] == 90 and la["counties"][0]["heatmap"]["days"] == 90


def _score(tmp_path, monkeypatch, parcels, sigs, cfg):
    from sfdeals import util
    from sfdeals.metro import score, metros
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ca")
    monkeypatch.setitem(metros.METROS, "t_ca", cfg)
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs)
    score.run("t_ca")
    return util.load("leads.json")


def test_tag_only_signal_ranks_but_never_makes_hot_and_units_cap(tmp_path, monkeypatch):
    base = {"cid": "", "zip": "90001", "county": "LA", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
            "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
            "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "CA", "x": {}}
    parcels = [{**base, "tag": "1", "addr": "1 A ST", "units": 1, "units_raw": 2}, {**base, "tag": "2", "addr": "2 A ST", "units": 40, "units_raw": 40},
               {**base, "tag": "3", "addr": "3 A ST", "units": 1, "units_raw": 1}, {**base, "tag": "4", "addr": "4 A ST", "units": 1, "units_raw": 0}]
    ev = {"sig": "eviction_notice", "weight": 15, "label": "eviction", "addr": "", "tag_only": True, "units_max": 4}
    sigs = [{**ev, "tag": "1"}, {**ev, "tag": "2"}, {**ev, "tag": "4"}, {"sig": "abatement_lien", "weight": 30, "label": "lien", "tag": "3", "addr": ""}]
    cfg = {"name": "T", "state": "CA", "min_value": 0, "no_owner": True,
           "counties": [{"name": "LA", "parcels": {"map": {"res_sqft": "x"}}, "signals": [{"name": "eviction_notice", "tag_only": True}, {"name": "abatement_lien"}], "derived": []}]}
    out = _score(tmp_path, monkeypatch, parcels, sigs, cfg)
    # 40-unit building and blank/zero Units1 dropped by the 1-4 units filter; the tag alone never makes a lead hot
    assert out["count"] == 2 and out["hot"] == 1
    assert [l["tag"] for l in out["leads"]] == ["3"] and "units_raw" not in out["leads"][0]


def test_calendar_year_dataset_rolls_over_with_a_catalog_lookup(monkeypatch):
    s = {"url": "https://data.lacity.org/resource/5nzp-isg9.json",
         "catalog": {"domain": "data.lacity.org", "name": "LAHD Property Look-Up for {year} Registered Foreclosure Properties"}}
    year = dt.date.today().year
    sets = {f"LAHD Property Look-Up for {y} Registered Foreclosure Properties": f"id{y}" for y in (year - 1, year)}
    seen = []

    def fake(url, **kw):
        import urllib.parse
        q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["q"][0]
        seen.append(q)
        return {"results": [{"resource": {"type": "dataset", "id": sets[q], "name": q}}] if q in sets else []}
    monkeypatch.setattr(signals, "fetch_json", fake)
    assert signals.resolve_url(s).endswith(f"/id{year}.json")
    del sets[f"LAHD Property Look-Up for {year} Registered Foreclosure Properties"]  # new year's set not published yet
    assert signals.resolve_url(s).endswith(f"/id{year - 1}.json")
    sets.clear()
    assert signals.resolve_url(s) == s["url"]  # nothing found: the configured url
    monkeypatch.setattr(signals, "fetch_json", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("catalog down")))
    assert signals.resolve_url(s) == s["url"]
    assert signals.resolve_url({"url": "u"}) == "u"


def test_foreclosure_registry_config_is_parcel_level_and_phone_free():
    la = json.loads((CFG / "losangel_ca.json").read_text())
    fr = next(s for s in la["counties"][0]["signals"] if s["name"] == "foreclosure_registry")
    assert fr["weight"] == 30 and fr["optional"] and fr["units_max"] == 4 and not fr.get("tag_only")
    assert "{year}" in fr["catalog"]["name"] and "2026" not in fr["label"]
    assert not {"lendercontactphone", "propertymgmtcontactphone", "propertymanagement", "lendercontact"} & set(fr["map"].values())
    r = signals.row({"apn": "2010007002", "propertyaddress": "8730 N FARRALONE AVE", "propertyzip": "91304", "registered_date": "2026-01-27T00:00:00.000",
                     "property_type": "Single Family", "lender": "Select Portfolio Servicing"}, fr)
    assert r["tag"] == "2010007002" and r["addr"] == "8730 N FARRALONE AVE" and r["lender"] == "Select Portfolio Servicing"
    import re
    assert not any(re.search(r"\d{3}-\d{3}-\d{4}", str(v)) for v in r.values())
