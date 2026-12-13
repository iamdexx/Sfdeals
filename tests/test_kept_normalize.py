"""A stale market keeps its previous leads.json; that file is normalized to the current scoring contract
(clamp + score_raw, nfam, last_sig, tie-break order) without adding, removing or re-scoring any lead."""
import copy
import json

import pytest

from sfdeals import util
from sfdeals.metro.kept import normalize_kept


def lead(tag, score, sigs, addr=None, **kw):
    return {"tag": tag, "addr": addr or tag, "score": score, "signals": sigs, "why": [], **kw}


def row(name, **kw):
    return {"sig": name, "weight": 10, **kw}


def prev_file(leads):
    return {"as_of": "2026-12-01", "updated": "2026-12-01T00:00:00Z", "count": 500, "hot": 321, "absentee_only": 179, "leads": leads}


def test_clamps_and_keeps_raw():
    d = normalize_kept(prev_file([lead("a", 140, {"taxsale": [row("taxsale")]}), lead("b", 100, {}), lead("c", 60, {})]), "sacramen_ca")
    by = {l["tag"]: l for l in d["leads"]}
    assert by["a"]["score"] == 100 and by["a"]["score_raw"] == 140
    assert "score_raw" not in by["b"] and "score_raw" not in by["c"]
    assert max(l["score"] for l in d["leads"]) == 100


def test_existing_score_raw_is_kept_and_not_overwritten():
    l = lead("a", 100, {}, score_raw=110, nfam=3, last_sig="2026-04-28")
    d = normalize_kept(prev_file([l]), "cincinna_oh")
    assert d["leads"][0]["score_raw"] == 110 and d["leads"][0]["nfam"] == 3 and d["leads"][0]["last_sig"] == "2026-04-28"


def test_nfam_counts_families_over_signals_and_tags():
    # tax_delinquent + taxsale are one family (tax); condemned + housing_notice are one family (enforcement)
    sigs = {"tax_delinquent": [row("tax_delinquent")], "taxsale": [row("taxsale")], "condemned": [row("condemned")], "housing_notice": [row("housing_notice")]}
    d = normalize_kept(prev_file([lead("a", 90, sigs, tags=["vacant"]), lead("b", 50, {"estate": [row("estate")]}, tags=[])]), "birmingh_al")
    by = {l["tag"]: l for l in d["leads"]}
    assert by["a"]["nfam"] == 3  # tax, enforcement, vacancy (tag)
    assert by["b"]["nfam"] == 1


def test_nfam_skipped_when_tags_cannot_be_known():
    # los angeles has tag_only layers: a lead with no "tags" key might have had tags the file never recorded
    d = normalize_kept(prev_file([lead("a", 50, {"taxsale": [row("taxsale")]})]), "losangel_ca")
    assert "nfam" not in d["leads"][0]
    # sacramento has none, so the signals are everything
    d = normalize_kept(prev_file([lead("a", 50, {"taxsale": [row("taxsale")]})]), "sacramen_ca")
    assert d["leads"][0]["nfam"] == 1


def test_last_sig_from_stored_rows_and_absent_when_undated():
    sigs = {"housing_notice": [row("housing_notice", date=1683118905000), row("housing_notice", date=1695653237000)],
            "taxsale": [row("taxsale", value="3")]}
    d = normalize_kept(prev_file([lead("a", 90, sigs, tags=[]), lead("b", 50, {"estate": [row("estate", value="DEATH")]}, tags=[])]), "birmingh_al")
    by = {l["tag"]: l for l in d["leads"]}
    assert by["a"]["last_sig"] == "2023-09-25"
    assert "last_sig" not in by["b"]  # nothing dated on the stored rows: never invented


def test_last_sig_only_moves_later():
    l = lead("a", 50, {"permit": [row("permit", date="2020-01-01")]}, tags=[], last_sig="2026-05-05")
    assert normalize_kept(prev_file([l]), "birmingh_al")["leads"][0]["last_sig"] == "2026-05-05"


def test_resorted_by_published_tiebreak():
    leads = [
        lead("addr_b", 140, {"condemned": [row("condemned")]}, addr="B ST", tags=[]),                       # raw 140: first
        lead("z_one_fam_new", 100, {"taxsale": [row("taxsale", date="2026-06-01")]}, addr="Z ST", tags=[]),
        lead("two_fam_old", 100, {"taxsale": [row("taxsale", date="2020-01-01")], "estate": [row("estate")]}, addr="Y ST", tags=[]),
        lead("a_one_fam_old", 100, {"taxsale": [row("taxsale", date="2021-01-01")]}, addr="A ST", tags=[]),
        lead("a_one_fam_new_same", 100, {"taxsale": [row("taxsale", date="2026-06-01")]}, addr="A ST", tags=[]),
    ]
    d = normalize_kept(prev_file(leads), "birmingh_al")
    # raw 140 first; then 100s: 2 families, then 1 family newest (A ST before Z ST on the same date), then the older one
    assert [l["tag"] for l in d["leads"]] == ["addr_b", "two_fam_old", "a_one_fam_new_same", "z_one_fam_new", "a_one_fam_old"]
    # the displayed score is monotone non-increasing in the published order's raw ranking
    assert all(l["score"] <= 100 for l in d["leads"])


def test_membership_counts_and_scores_below_cap_unchanged_and_idempotent():
    leads = [lead(str(i), 40 + (i * 7) % 110, {"taxsale": [row("taxsale")]}, tags=[]) for i in range(60)]
    src = prev_file(leads)
    before = copy.deepcopy(src)
    once = normalize_kept(copy.deepcopy(src), "birmingh_al")
    assert sorted(l["tag"] for l in once["leads"]) == sorted(l["tag"] for l in before["leads"])
    assert {k: v for k, v in once.items() if k != "leads"} == {k: v for k, v in before.items() if k != "leads"}
    old = {l["tag"]: l["score"] for l in before["leads"]}
    assert all(l["score"] == min(old[l["tag"]], 100) for l in once["leads"])
    assert normalize_kept(copy.deepcopy(once), "birmingh_al") == once


def test_empty_or_odd_input_untouched():
    assert normalize_kept({"leads": []}, "birmingh_al") == {"leads": []}
    assert normalize_kept({}, "birmingh_al") == {}


def test_keep_previous_leads_writes_normalized_file(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "birmingh_al")
    old = prev_file([lead("a", 140, {"condemned": [row("condemned", date=1683118905000)]}, tags=[]), lead("b", 120, {"taxsale": [row("taxsale")]}, tags=[])])
    util.save("leads.json", old)
    with pytest.raises(RuntimeError, match="kept previous leads.json"):
        util.keep_previous_leads("source guard tripped: test")
    got = util.load("leads.json")
    assert got["stale_since"] == "2026-12-01T00:00:00Z" and got["stale_reason"].startswith("source guard")
    assert got["hot"] == 321 and got["count"] == 500 and len(got["leads"]) == 2
    assert [l["score"] for l in got["leads"]] == [100, 100]
    assert {l["tag"]: l["score_raw"] for l in got["leads"]} == {"a": 140, "b": 120}
    assert got["leads"][0]["tag"] == "a" and got["leads"][0]["nfam"] == 1 and got["leads"][0]["last_sig"] == "2023-05-03"
    assert "last_sig" not in got["leads"][1]


def test_keep_previous_leads_survives_a_normalizer_failure(tmp_path, monkeypatch):
    import sfdeals.metro.kept as kept
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "birmingh_al")
    util.save("leads.json", prev_file([lead("a", 140, {}, tags=[])]))
    monkeypatch.setattr(kept, "normalize_kept", lambda *a, **k: 1 / 0)
    with pytest.raises(RuntimeError):
        util.keep_previous_leads("x")
    got = util.load("leads.json")
    assert got["stale_reason"] == "x" and got["leads"][0]["score"] == 140  # old file kept, stamp still written
