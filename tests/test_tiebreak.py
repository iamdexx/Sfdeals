"""Quality tie-break at the hot[:2500] cut (spec: data-analyst/spec-quality-tiebreak.md).
Order: raw score, number of independent families, newest signal date, address (value is NOT a step). Scores and hot status never change."""
import datetime as dt
from sfdeals import util
from sfdeals.metro import score, metros
from sfdeals.metro.rank import _ms, last_signal_ms, rank_key, iso

BASE = {"cid": "", "zip": "68100", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "Y", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "NE", "x": {}, "units": 1, "units_raw": 1}
NOW = dt.datetime(2026, 12, 13, tzinfo=dt.timezone.utc).timestamp() * 1000


def cfg_for(*names):
    return {"name": "T", "state": "NE", "min_value": 0, "no_owner": True, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}},
            "signals": [{"name": n} for n in names], "derived": []}]}


def sg(tag, name, weight, **kw):
    return {"sig": name, "weight": weight, "label": name, "tag": tag, "addr": "", **kw}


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


NAMES = ("taxsale", "code", "vacant", "estate")


def order(out):
    return [l["tag"] for l in out["leads"]]


def test_1_date_parser():
    assert _ms(1725422400000, NOW) == 1725422400000
    assert iso(_ms("2025-06-04", NOW)) == "2025-06-04" and iso(_ms("2025-06-04T10:11:12", NOW)) == "2025-06-04"
    assert iso(_ms("7/26/2026", NOW)) == "2026-07-26" and iso(_ms("1/7/2027 2:00 PM", NOW)) == iso(NOW)  # future capped to today
    assert iso(_ms(2025, NOW)) == "2025-01-01" and iso(_ms("2024", NOW)) == "2024-01-01"
    assert _ms(True, NOW) == 0 and _ms("garbage", NOW) == 0 and _ms(None, NOW) == 0 and _ms(756.57, NOW) == 0 and _ms(12, NOW) == 0
    assert last_signal_ms([[{"opened": "2024-01-01", "closed": "2026-01-01", "comply_by": 1893456000000}]], NOW) == _ms("2024-01-01", NOW)  # only the known date keys


def test_2_score_still_comes_first(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 60), sg("2", "code", 25), sg("2", "vacant", 25), sg("2", "estate", 5)]   # 1: 60 in 1 family; 2: 55 in 3 families
    out = run_score(tmp_path, monkeypatch, [parcel("1"), parcel("2")], sigs_, cfg_for(*NAMES))
    assert order(out) == ["1", "2"]


def test_3_more_families_win_a_tie_then_newer_date_then_address_and_value_is_ignored(tmp_path, monkeypatch):
    sigs_ = [sg("a", "taxsale", 45, opened="2026-01-01"),                                           # 45, 1 family, dated Jan
             sg("b", "taxsale", 45, opened="2026-11-01"),                                           # 45, 1 family, newer
             sg("c", "code", 25), sg("c", "vacant", 20),                                            # 45, 2 families, no date
             sg("d", "taxsale", 45, opened="2026-11-01"),                                           # same date as b, 5x the value: value is ignored, address decides
             sg("e", "taxsale", 45, opened="2026-11-01"),                                           # same date: address decides
             sg("f", "taxsale", 45)]                                                                # 45, 1 family, undated: after dated ones
    parcels = [parcel("a"), parcel("b", value=100000), parcel("c"), parcel("d", value=500000), parcel("e", value=500000), parcel("f")]
    out = run_score(tmp_path, monkeypatch, parcels, sigs_, cfg_for(*NAMES))
    assert order(out) == ["c", "b", "d", "e", "a", "f"]
    assert [l["score"] for l in out["leads"]] == [45] * 6                                          # scores untouched


def test_4_the_cut_keeps_the_best_of_a_tie_not_the_first_addresses(tmp_path, monkeypatch):
    parcels = [parcel(f"a{i}", addr=f"{i + 1} AAA ST") for i in range(2500)] + [parcel(f"b{i}", addr=f"{i + 1} ZZZ ST") for i in range(100)]
    sigs_ = [sg(f"a{i}", "estate", 45) for i in range(2500)] + [x for i in range(100) for x in (sg(f"b{i}", "code", 25), sg(f"b{i}", "vacant", 20))]
    out = run_score(tmp_path, monkeypatch, parcels, sigs_, cfg_for(*NAMES))
    tags = {l["tag"] for l in out["leads"]}
    assert out["hot"] == 2600 and len(out["leads"]) == 2500
    assert all(f"b{i}" in tags for i in range(100)) and sum(t.startswith("a") for t in tags) == 2400   # before: the 100 b's all lost to alphabetical order


def test_5_keep_rescue_is_unchanged(tmp_path, monkeypatch):
    parcels = [parcel(f"a{i}", addr=f"{i + 1} AAA ST") for i in range(2599)] + [parcel("a2599", addr="99999 ZZZ ST")]
    sigs_ = [sg(f"a{i}", "code", 45) for i in range(2599)] + [sg("a2599", "taxsale", 45)]
    out = run_score(tmp_path, monkeypatch, parcels, sigs_, cfg_for(*NAMES))
    assert len(out["leads"]) == 2501 and "a2599" in order(out)    # beyond the cut but a taxsale (KEEP): appended


def test_6_published_fields_and_no_leaks(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45, opened="2026-11-01"), sg("1", "code", 25), sg("2", "taxsale", 45)]
    out = run_score(tmp_path, monkeypatch, [parcel("1"), parcel("2")], sigs_, cfg_for(*NAMES))
    a, b = (next(l for l in out["leads"] if l["tag"] == t) for t in "12")
    assert (a["nfam"], a["last_sig"], b["nfam"], "last_sig" in b) == (2, "2026-11-01", 1, False)
    assert "_last" not in a and "_last" not in b


def test_7_same_hot_set_and_same_scores_when_nothing_is_cut(tmp_path, monkeypatch):
    sigs_ = [sg("1", "taxsale", 45), sg("2", "code", 25), sg("3", "vacant", 20)]
    out = run_score(tmp_path, monkeypatch, [parcel(str(i)) for i in (1, 2, 3)], sigs_, cfg_for(*NAMES))
    assert sorted((l["tag"], l["score"]) for l in out["leads"]) == [("1", 45), ("2", 25), ("3", 20)] and out["hot"] == 3


def test_8_clamped_ties_still_order_on_raw(tmp_path, monkeypatch):
    parcels = [parcel("1", occ="N"), parcel("2", occ="N")]
    sigs_ = [sg("1", "taxsale", 45), sg("1", "estate", 30), sg("1", "vacant", 25), sg("1", "code", 10),    # raw 20+110 = 130
             sg("2", "taxsale", 45), sg("2", "estate", 30), sg("2", "vacant", 25), sg("2", "code", 25)]    # raw 145
    out = run_score(tmp_path, monkeypatch, parcels, sigs_, cfg_for(*NAMES))
    assert order(out) == ["2", "1"] and [l["score"] for l in out["leads"]] == [100, 100] and [l["score_raw"] for l in out["leads"]] == [145, 130]


def test_9_rank_key_is_a_pure_function_of_the_row():
    a = {"score": 45, "nfam": 2, "_last": 5, "value": 1, "addr": "B"}
    b = {"score": 45, "nfam": 2, "_last": 5, "value": 9, "addr": "A"}
    c = {"score": 45, "addr": "C", "value": 10**9}   # no nfam/_last: treated as 0; a huge value does not lift it
    assert sorted([c, a, b], key=rank_key) == [b, a, c]


def test_10_notice_date_counts_as_a_signal_date_and_value_never_ranks():
    now = dt.datetime(2026, 12, 13, tzinfo=dt.timezone.utc).timestamp() * 1000
    assert last_signal_ms([[{"notice_date": "2026-12-01"}]], now) == _ms("2026-12-01", now) > 0
    hi = {"score": 45, "nfam": 1, "_last": 0, "value": 9_000_000, "addr": "9 Z ST"}
    lo = {"score": 45, "nfam": 1, "_last": 0, "value": 1, "addr": "1 A ST"}
    assert sorted([hi, lo], key=rank_key) == [lo, hi]
