"""The Sioux Falls and St. Louis scorers publish at most 100 and keep score_raw (spec: data-analyst/spec-score-clamp.md, test 10)."""
from sfdeals import util


def test_10_other_scorers_publish_at_most_100(tmp_path, monkeypatch):
    from sfdeals import score as sf_score
    from sfdeals.stl import score as stl_score
    monkeypatch.setattr(util, "DATA", tmp_path)
    # Sioux Falls: absentee 20 + out of state 10 + tax 30 + tax_big 10 + foreclosure 35 (reo is the same family, counted once) = 105
    monkeypatch.setattr(util, "MARKET", "sf")
    util.save("parcels.json.gz", [{"tag": "1", "addr": "1 A ST", "cid": "7", "owner": "JOE SMITH", "occ": "N", "mail": "PO BOX 1", "mail_state": "MN"}])
    util.save("delinquent.json", [{"cid": "7", "amount": 6000}])
    util.save("sheriff.json", {"upcoming": [{"addr": "1 A ST", "sale_date": "2026-12-20", "judgment": 90000}], "results": [{"addr": "1 A ST", "bidder": "FIRST BANK"}]})
    sf_score.run()
    l = util.load("leads.json")["leads"][0]
    assert l["score"] == 100 and l["score_raw"] == 105
    # St. Louis: absentee 20 + out of state 10 + county tax sale 45 + pre-foreclosure 50 = 125
    monkeypatch.setattr(util, "MARKET", "stl")
    p = {"tag": "9", "addr": "9 B ST", "owner": "JOE SMITH", "occ": "N", "mail": "PO BOX 2", "mail_state": "IL", "county": "St. Louis County", "value": 200000,
         "tax_bal": 0, "vac_year": 0, "zip": "63100", "handle": ""}
    util.save("county_parcels.json.gz", [p])
    util.save("county_taxsale.json", [{"tag": "9", "addr": "9 B ST", "status": "Offered"}])
    util.save("recorder.json", [{"pids": ["9"], "addrs": [], "date": "2026-12-01"}])
    stl_score.run()
    l = util.load("leads.json")["leads"][0]
    assert l["score"] == 100 and l["score_raw"] == 125
