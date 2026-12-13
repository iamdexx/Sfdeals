"""Published score is clamped to 100 while ranking, the hot[:2500] cut and the KEEP rescue stay on the raw sum
(spec: data-analyst/spec-score-clamp.md). score_raw carries the raw sum only on leads that were above 100."""
import json
from pathlib import Path
from sfdeals import util
from sfdeals.metro import score, metros

BASE = {"cid": "", "zip": "68100", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "NE", "x": {}, "units": 1, "units_raw": 1}


def cfg_for(*names):
    return {"name": "T", "state": "NE", "min_value": 0, "no_owner": True, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
            "signals": [{"name": n, **({"tag_only": True} if t else {})} for n, t in names], "derived": []}]}


def sg(tag, name, weight, tag_only=False):
    return {"sig": name, "weight": weight, "label": name, "tag": tag, "addr": "", **({"tag_only": True} if tag_only else {})}


def parcel(tag, addr=None, **kw):
    return {**BASE, "tag": tag, "addr": addr or f"{tag} A ST", **kw}


def run_score(tmp_path, monkeypatch, parcels, sigs_, cfg):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ne")
    monkeypatch.setitem(metros.METROS, "t_ne", cfg)
    util.save("parcels.json.gz", parcels)
    util.save("signals.json.gz", sigs_)
    score.run("t_ne")
    return util.load("leads.json")


def by_tag(out, tag):
    return next(l for l in out["leads"] if l["tag"] == tag)


NAMES = (("taxsale", False), ("demolish", False), ("vacated", False), ("housing_case", False), ("condition", False), ("code", False), ("tax_delinquent", True))


def test_1_omaha_shaped_stack_publishes_100_keeps_raw(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45), sg("1", "demolish", 45), sg("1", "vacated", 30), sg("1", "housing_case", 25), sg("1", "condition", 35)]
    out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N")], sigs_, cfg_for(*NAMES))
    l = by_tag(out, "1")
    assert l["score"] == 100 and l["score_raw"] == 145 and out["hot"] == 1  # family-max: demolish/vacated/housing_case count once (45)
    assert len(l["why"]) == 6 and "absentee" in l["why"]


def test_2_oc_shaped_tag_stack_and_same_parcel_without_tag(tmp_path, monkeypatch):
    sigs_ = [sg("1", "code", 25), sg("1", "taxsale", 45), sg("1", "tax_delinquent", 30, True), sg("2", "code", 25), sg("2", "taxsale", 45)]
    out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N"), parcel("2", occ="N")], sigs_, cfg_for(*NAMES))
    assert by_tag(out, "1")["score"] == 90 and "score_raw" not in by_tag(out, "1")  # family-max: the tax_delinquent tag is the same tax family as taxsale
    assert by_tag(out, "2")["score"] == 90 and "score_raw" not in by_tag(out, "2")


def test_3_exactly_100_and_99_are_untouched(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 80), sg("2", "taxsale", 79), sg("3", "taxsale", 81)]
    out = run_score(tmp_path, monkeypatch, [parcel(t, occ="N") for t in "123"], sigs_, cfg_for(*NAMES))
    assert (by_tag(out, "1")["score"], "score_raw" in by_tag(out, "1")) == (100, False)
    assert (by_tag(out, "2")["score"], "score_raw" in by_tag(out, "2")) == (99, False)
    assert (by_tag(out, "3")["score"], by_tag(out, "3")["score_raw"]) == (100, 101)


def test_4_duplicate_signal_rows_do_not_stack(tmp_path, monkeypatch):
    sigs_ = [sg("1", "code", 25), sg("1", "code", 25), sg("1", "code", 25), sg("1", "code", 25)]
    out = run_score(tmp_path, monkeypatch, [parcel("1")], sigs_, cfg_for(*NAMES))
    assert by_tag(out, "1")["score"] == 25


def test_5_tag_only_never_makes_a_lead_hot_clamped_or_not(tmp_path, monkeypatch):
    sigs_ = [sg("1", "tax_delinquent", 30, True), sg("1", "tax_delinquent", 30, True)]
    out = run_score(tmp_path, monkeypatch, [parcel("1", occ="N")], sigs_, cfg_for(*NAMES))
    assert out["count"] == 1 and out["hot"] == 0 and out["leads"] == []
    sigs_ = [sg("2", "taxsale", 80), sg("2", "tax_delinquent", 30, True)]  # raw 130 with the tag: hot because of taxsale only
    out = run_score(tmp_path, monkeypatch, [parcel("2", occ="N")], sigs_, cfg_for(*NAMES))
    assert out["hot"] == 1 and by_tag(out, "2")["score"] == 100 and "score_raw" not in by_tag(out, "2")  # tag adds nothing next to taxsale (same family): 20 + 80


def test_6_order_stays_on_raw_and_ties_break_by_address(tmp_path, monkeypatch):
    sigs_ = [sg("a", "taxsale", 105), sg("b", "taxsale", 200), sg("c", "taxsale", 150), sg("d", "taxsale", 150)]
    ps = [parcel("a", "1 A ST"), parcel("b", "9 Z ST"), parcel("c", "5 M ST"), parcel("d", "2 B ST")]
    out = run_score(tmp_path, monkeypatch, ps, sigs_, cfg_for(*NAMES))
    assert [l["tag"] for l in out["leads"]] == ["b", "d", "c", "a"]  # raw 200, then 150 (2 B before 5 M), then 105
    assert {l["score"] for l in out["leads"]} == {100}


def _big(n=2600):
    ps = [parcel(str(i), f"1{i:05d} A ST") for i in range(n)]
    sigs_ = [sg(str(i), "code", 20 + (i * 7) % 181) for i in range(n)]  # raw 20..200
    return ps, sigs_


def test_7_cap_membership_is_identical_with_and_without_the_clamp(tmp_path, monkeypatch):
    ps, sigs_ = _big()
    clamped = run_score(tmp_path, monkeypatch, ps, sigs_, cfg_for(*NAMES))
    monkeypatch.setattr(score, "publish_scores", lambda leads: leads)
    raw = run_score(tmp_path, monkeypatch, ps, sigs_, cfg_for(*NAMES))
    assert len(clamped["leads"]) == len(raw["leads"]) == 2500 and clamped["hot"] == raw["hot"] == 2600
    assert [l["tag"] for l in clamped["leads"]] == [l["tag"] for l in raw["leads"]]
    assert max(l["score"] for l in clamped["leads"]) == 100 and max(l["score"] for l in raw["leads"]) == 200
    assert [l.get("score_raw", l["score"]) for l in clamped["leads"]] == [l["score"] for l in raw["leads"]]


def test_8_keep_rescue_still_appends_a_low_ranked_taxsale(tmp_path, monkeypatch):
    ps, sigs_ = _big()
    ps.append(parcel("keep", "ZZZZZ A ST")); sigs_.append(sg("keep", "taxsale", 5))
    out = run_score(tmp_path, monkeypatch, ps, sigs_, cfg_for(*NAMES))
    assert len(out["leads"]) == 2501 and out["leads"][-1]["tag"] == "keep" and out["leads"][-1]["score"] == 5


def test_9_floor_stays_on_raw(tmp_path, monkeypatch):
    ps = [parcel("1", owner="ABC LLC", occ="N"), parcel("2", owner="ABC LLC")]
    sigs_ = [sg("1", "code", 0), sg("2", "code", 0)]  # 1: absentee 20 + investor -15 = 5 (kept); 2: -15 (dropped)
    out = run_score(tmp_path, monkeypatch, ps, sigs_, cfg_for(*NAMES))
    assert [l["tag"] for l in out["leads"]] == ["1"] and out["leads"][0]["score"] == 5 and "score_raw" not in out["leads"][0]


def test_11_published_data_invariant():
    """Every lead the scorer has already clamped (carries score_raw) must be exactly 100 with a bigger raw sum.
    A file written before the clamp existed has no score_raw and is skipped: the next heartbeat rewrites it. The
    live check (no published score over 100) is run after that heartbeat lands."""
    bad = []
    for f in sorted((Path(__file__).resolve().parent.parent / "data").glob("*/leads.json")):
        for l in json.loads(f.read_text()).get("leads", []):
            if "score_raw" in l and not (l["score"] == util.SCORE_MAX < l["score_raw"]):
                bad.append((f.parent.name, l.get("tag"), l["score"], l["score_raw"]))
    assert not bad, bad[:5]
