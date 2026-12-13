"""Sioux Falls scorer carries the quality tie-break fields (nfam, last_sig) like the metro and St. Louis scorers."""
from sfdeals import util
from sfdeals import score as sf_score


def P(tag, addr, **kw):
    return {"tag": tag, "addr": addr, "cid": tag, "owner": "JOE SMITH", "occ": "Y", "mail": addr, "mail_state": "SD", **kw}


def test_sf_publishes_nfam_and_last_sig(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "sf")
    util.save("parcels.json.gz", [P("1", "1 A ST"), P("2", "2 B ST"), P("3", "3 C ST"), P("4", "4 D ST")])
    util.save("citations.json", [
        {"addr": "1 A ST", "date": "2025-03-02", "type": "Vegetation", "action": "Citation - 1st"},
        {"addr": "1 A ST", "date": "2026-02-05", "type": "Vegetation", "action": "Citation - 2nd"},
        {"addr": "4 D ST", "date": "2026-06-01", "type": "Vegetation", "action": "Citation - 1st"}])
    util.save("delinquent.json", [{"cid": "2", "amount": 3000}, {"cid": "4", "amount": 3000}])
    util.save("sheriff.json", {"upcoming": [{"addr": "3 C ST", "sale_date": "2026-12-20", "judgment": 90000}], "results": []})
    sf_score.run()
    out = {l["tag"]: l for l in util.load("leads.json")["leads"]}
    assert out["1"]["last_sig"] == "2026-02-05" and out["1"]["nfam"] == 1          # newest citation
    assert "last_sig" not in out["2"] and out["2"]["nfam"] == 1                       # tax list carries no date
    assert out["3"]["last_sig"] <= out["3"]["as_of"]                                  # a scheduled sale never dates a lead in the future
    assert out["4"]["nfam"] == 2                                                      # citations + tax


def test_sf_ties_order_by_newest_signal_then_address(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "sf")
    util.save("parcels.json.gz", [P("1", "1 A ST"), P("2", "2 B ST"), P("3", "3 C ST")])
    util.save("citations.json", [
        {"addr": "2 B ST", "date": "2025-08-10", "type": "Vegetation", "action": "Citation - 1st"},
        {"addr": "3 C ST", "date": "2026-09-10", "type": "Vegetation", "action": "Citation - 1st"},
        {"addr": "1 A ST", "date": "2026-09-10", "type": "Vegetation", "action": "Citation - 1st"}])
    util.save("delinquent.json", [])
    util.save("sheriff.json", {"upcoming": [], "results": []})
    sf_score.run()
    leads = util.load("leads.json")["leads"]
    assert len({l["score"] for l in leads}) == 1
    assert [l["addr"] for l in leads] == ["1 A ST", "3 C ST", "2 B ST"]
