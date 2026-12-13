"""Correlated signals count once (spec: data-analyst/spec-family-max.md). Within a family only the highest weight counts;
different families add; a name that is not listed is its own family; why/signals still show every matched signal."""
import json
from pathlib import Path
from sfdeals import util
from sfdeals.metro import score, metros
from sfdeals.metro.families import FAMILY, FAMILIES, family_of

BASE = {"cid": "", "zip": "68100", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "NE", "x": {}, "units": 1, "units_raw": 1}


def cfg_for(*names):
    return {"name": "T", "state": "NE", "min_value": 0, "no_owner": True, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
            "signals": [{"name": n, **({"tag_only": True} if t else {})} for n, t in names], "derived": []}]}


def sg(tag, name, weight, tag_only=False):
    return {"sig": name, "weight": weight, "label": name, "tag": tag, "addr": "", **({"tag_only": True} if tag_only else {})}


def parcel(tag, **kw):
    return {**BASE, "tag": tag, "addr": f"{tag} A ST", **kw}


def run_score(tmp_path, monkeypatch, parcels, sigs_, cfg):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ne")
    monkeypatch.setitem(metros.METROS, "t_ne", cfg)
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs_)
    score.run("t_ne")
    return util.load("leads.json")


def lead(out, tag):
    return next(l for l in out["leads"] if l["tag"] == tag)


ALL = tuple((n, False) for n in ("taxsale", "tax_delinquent", "demolish", "vacated", "housing_case", "condition", "code", "estate", "vacant", "zzz_new_a", "zzz_new_b")) + (("permit_expired", True), ("complaint_311", True))


def test_1_every_configured_signal_name_has_a_family():
    names = set()
    for f in Path("sfdeals/metro/configs").glob("*.json"):
        for co in json.loads(f.read_text())["counties"]:
            names |= {s["name"] for s in co.get("signals", []) + co.get("derived", [])}
    assert not names - set(FAMILY), sorted(names - set(FAMILY))
    assert sum(len(v) for v in FAMILIES.values()) == len(FAMILY)  # no name listed twice


def test_2_unlisted_names_are_their_own_family_and_still_add(tmp_path, monkeypatch):
    assert family_of("zzz_new_a") == "zzz_new_a" and family_of("taxsale") == "tax"
    out = run_score(tmp_path, monkeypatch, [parcel("1")], [sg("1", "zzz_new_a", 20), sg("1", "zzz_new_b", 30)], cfg_for(*ALL))
    assert lead(out, "1")["score"] == 50


def test_3_same_family_counts_once_at_the_highest_weight_in_any_order(tmp_path, monkeypatch):
    for order in (("tax_delinquent", 30, "taxsale", 45), ("taxsale", 45, "tax_delinquent", 30)):
        sigs_ = [sg("1", order[0], order[1]), sg("1", order[2], order[3])]
        out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N")], sigs_, cfg_for(*ALL))
        assert lead(out, "1")["score"] == 20 + 45 and "score_raw" not in lead(out, "1")


def test_4_oc_shaped_tag_in_the_same_family_adds_nothing(tmp_path, monkeypatch):
    sigs_ = [sg("1", "code", 25), sg("1", "taxsale", 45), sg("1", "tax_delinquent", 30, True)]
    out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N")], sigs_, cfg_for(*ALL))
    assert lead(out, "1")["score"] == 20 + 25 + 45   # was 120 before


def test_5_omaha_shaped_stack_is_145_not_200(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45), sg("1", "demolish", 45), sg("1", "vacated", 30), sg("1", "housing_case", 25), sg("1", "condition", 35)]
    out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N")], sigs_, cfg_for(*ALL))
    l = lead(out, "1")
    assert l["score"] == 100 and l["score_raw"] == 20 + 45 + 45 + 35   # tax 45 + enforcement 45 + condition 35
    assert len(l["why"]) == 6 and set(l["signals"]) == {"taxsale", "demolish", "vacated", "housing_case", "condition"}


def test_6_different_families_add(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45), sg("1", "estate", 25), sg("1", "vacant", 20), sg("1", "condition", 35)]
    out = run_score(tmp_path, monkeypatch, [parcel("1")], sigs_, cfg_for(*ALL))
    assert lead(out, "1")["score"] == 100 and lead(out, "1")["score_raw"] == 125


def test_7_tag_alone_in_its_family_still_adds_but_never_makes_a_lead_hot(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45), sg("1", "permit_expired", 20, True), sg("2", "permit_expired", 20, True), sg("2", "complaint_311", 10, True)]
    out = run_score(tmp_path, monkeypatch, [parcel("1"), parcel("2")], sigs_, cfg_for(*ALL))
    assert lead(out, "1")["score"] == 65                        # tax 45 + permit 20 (different families)
    assert out["count"] == 2 and out["hot"] == 1                  # parcel 2 has tags only: ranked, never hot


def test_8_hot_status_does_not_depend_on_family_max(tmp_path, monkeypatch):
    sigs_ = [sg("1", "tax_delinquent", 30, True), sg("1", "taxsale", 45), sg("2", "tax_delinquent", 30, True)]
    out = run_score(tmp_path, monkeypatch, [parcel("1"), parcel("2")], sigs_, cfg_for(*ALL))
    assert out["hot"] == 1 and out["count"] == 2


def test_9_duplicate_rows_still_do_not_stack(tmp_path, monkeypatch):
    out = run_score(tmp_path, monkeypatch, [parcel("1")], [sg("1", "code", 25)] * 4, cfg_for(*ALL))
    assert lead(out, "1")["score"] == 25


def test_10_ranking_and_clamp_use_the_family_max_sum(tmp_path, monkeypatch):
    parcels = [parcel("1", occ="N"), parcel("2", occ="N")]
    sigs_ = [sg("1", "taxsale", 45), sg("1", "tax_delinquent", 40), sg("1", "estate", 30),        # 20 + 45 + 30 = 95
             sg("2", "taxsale", 45), sg("2", "estate", 30), sg("2", "vacant", 25)]                  # 20 + 45 + 30 + 25 = 120
    out = run_score(tmp_path, monkeypatch, parcels, sigs_, cfg_for(*ALL))
    assert [l["tag"] for l in out["leads"]] == ["2", "1"]
    assert (lead(out, "2")["score"], lead(out, "2")["score_raw"], lead(out, "1")["score"]) == (100, 120, 95)


def test_11_stl_counts_each_family_once(tmp_path, monkeypatch):
    from sfdeals.stl import score as stl_score
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "stl")
    p = {"tag": "9", "addr": "9 B ST", "owner": "JOE SMITH", "occ": "Y", "mail": "", "mail_state": "", "county": "St. Louis County", "value": 200000,
         "tax_bal": 0, "vac_year": 0, "zip": "63100", "handle": ""}
    util.save("county_parcels.json.gz", [p])
    util.save("county_taxsale.json", [{"tag": "9", "addr": "9 B ST", "status": "Offered"}])
    util.save("landtax.json", [{"pid": "9", "addr": "9 B ST"}])
    util.save("trustee.json", [{"addr": "9 B ST", "county": "St. Louis County", "date": "2026-12-20"}])
    util.save("recorder.json", [{"pids": ["9"], "addrs": [], "date": "2026-12-01"}])
    stl_score.run()
    l = util.load("leads.json")["leads"][0]
    assert (l["score"], l.get("score_raw")) == (100, 105)   # tax family 45 (taxsale, not + landtax 35) + foreclosure family 60 (trustee, not + recorder 50)


def test_12_sioux_falls_sheriff_sale_and_reo_count_once(tmp_path, monkeypatch):
    from sfdeals import score as sf_score
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "sf")
    util.save("parcels.json.gz", [{"tag": "1", "addr": "1 A ST", "cid": "7", "owner": "JOE SMITH", "occ": "Y", "mail": "", "mail_state": ""}])
    util.save("sheriff.json", {"upcoming": [{"addr": "1 A ST", "sale_date": "2026-12-20", "judgment": 90000}], "results": [{"addr": "1 A ST", "bidder": "FIRST BANK"}]})
    sf_score.run()
    l = util.load("leads.json")["leads"][0]
    assert l["score"] == 35 and "bank took it back" in l["why"]
