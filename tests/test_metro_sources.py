"""Tests for feat/metro-sources: source health, Lincoln sheriff sales, and friends."""
import pytest
from sfdeals import util, lincoln

LIST = '''<div class="calendars" style="x"><ol><li><h3><a id="eventTitle_1176" href="/Calendar.aspx?EID=1176"><span>Sheriff's Sale - 315 W. 5th St. Canton, SD</span></a></h3>
<div class="subHeader"><div class="date">December&nbsp;3,&nbsp;2026,&nbsp;10:05 AM</div><div class="eventLocation">@ <div class="name"><p>Tucker Property Holding LLC</p><p>6300 S Connie Ave Sioux Falls SD 57108 &nbsp;Winning Bid &nbsp; $81,349.00</p></div></div></div></li>
<li><h3><a id="eventTitle_1181" href="/Calendar.aspx?EID=1181"><span>[CANCELLED] Sheriff's Sale -  5104 E. 63rd St. SF SD</span></a></h3>
<div class="subHeader"><div class="date">December&nbsp;10,&nbsp;2026,&nbsp;10:05 AM</div></div></li>
<li><h3><a id="eventTitle_1182" href="/Calendar.aspx?EID=1182"><span>Sheriff's Sale - 912 S. Blaine St., Lennox SD</span></a></h3>
<div class="subHeader"><div class="date">January&nbsp;7,&nbsp;2027,&nbsp;10:00 AM</div></div></li></ol></div>'''
DETAIL = "<p>Thursday January 7 th 2027 10:00AM 41CIV25-001536 loanDepot vs. Bethlee Jo Burke &amp; James Burke et.al , Location: 912 S. Blaine St., Lennox SD. Judgment Amt: $292,167.65</p>"


def test_lincoln_list():
    ev = lincoln.parse_list(LIST)
    assert [e["addr"] for e in ev] == ["315 W 5TH ST", "5104 E 63RD ST", "912 S BLAINE ST"]
    assert ev[0]["bid"] == 81349.0 and ev[1]["cancelled"] and ev[2]["sale_date"] == "2027-01-07"


def test_lincoln_detail():
    d = lincoln.parse_detail(DETAIL)
    assert d["case"] == "41CIV25-001536" and d["judgment"] == 292167.65 and d["plaintiff"] == "loanDepot"


def test_lincoln_layout_change_is_failure():
    with pytest.raises(util.EmptySource):
        lincoln.parse_list("<html>no calendar here</html>")


def test_lincoln_zero_rows_fails_and_keeps_file(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("sf")
    util.save("lincoln.json", [{"addr": "1 OLD ST"}])
    monkeypatch.setattr(lincoln, "fetch_text", lambda *a, **k: '<div class="calendars"></div>')
    with pytest.raises(util.EmptySource):
        lincoln.run()
    assert util.load("lincoln.json") == [{"addr": "1 OLD ST"}]
    assert util.load("health.json")["lincoln"]["status"] == "failed"


def test_proxy_bypass_disabled():
    with pytest.raises(RuntimeError):
        util.via_proxy("https://example.com/")


def test_sheriff_manual(tmp_path, monkeypatch):
    from sfdeals import sheriff
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("sf")
    assert sheriff.run() == (0, 0)
    assert util.load("health.json")["sheriff"]["status"] == "manual"
    (tmp_path / "sf" / "sheriff-manual.txt").write_text(
        "UPCOMING\n### Wednesday, December 16th, 2026\n49CIV25-004911 BANK VS JOHN DOE (X). 5301 W PRITCHARD DR SFSD 57106. JUDGMENT AMT $237,153.14\n"
        "RESULTS\n### Wednesday, December 2nd, 2026\n49CIV25-001111 BANK VS JANE DOE (X). 100 N MAIN AVE SFSD 57104. JUDGMENT AMT $100,000.00 BID BY TUCKER $120,500.00\n")
    assert sheriff.run() == (1, 1)
    assert util.load("sheriff.json")["upcoming"][0]["addr"] == "5301 W PRITCHARD DR"


def test_delinquent_due_year():
    import datetime as dt
    from sfdeals import delinquent
    assert delinquent.due_year(dt.date(2026, 12, 11)) == 2025
    assert delinquent.due_year(dt.date(2026, 12, 31)) == 2026
    assert delinquent.due_year(dt.date(2027, 1, 5)) == 2026


def test_delinquent_candidates_and_stale(tmp_path, monkeypatch):
    import datetime as dt
    from sfdeals import delinquent
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("sf")
    cfg = tmp_path / "config.json"
    cfg.write_text('{"delinquent_pdfs":[{"year":2025,"url":"u25"},{"year":2026,"url":"","candidates":["c1","c2"]}]}')
    monkeypatch.setattr(delinquent, "ROOT", tmp_path)
    monkeypatch.setattr(delinquent, "parse_pdf", lambda d: [{"owner": "X", "cid": "000001", "amount": 1.0, "legal": "", "section": d.decode()}])

    def get(url, **k):
        if url in ("u25",):
            return b"%PDF-25"
        raise OSError("404")
    assert delinquent.run(dt.date(2027, 1, 5), get) == 1
    h = util.load("health.json")["delinquent"]
    assert h["status"] == "stale" and h["pending"] == [2026]

    def get2(url, **k):
        return b"%PDF-" + url.encode() if url in ("u25", "c2") else (_ for _ in ()).throw(OSError("404"))
    assert delinquent.run(dt.date(2027, 1, 5), get2) == 2
    assert util.load("health.json")["delinquent"]["status"] == "ok"


def test_landtax_classify():
    from sfdeals.stl import landtax
    ph = '<a href="/x/Property-list-is-not-available-until-2-weeks-before-the-next-sale.pdf">'
    assert landtax.classify(ph, [])[0] == "empty"
    assert landtax.classify('<a href="/x/list.pdf">', [("u", "Parcel list", 0)])[0] == "failed"
    assert landtax.classify('<a href="/x/list.pdf">', [("u", "Parcel list", 12)])[0] == "ok"
    assert landtax.classify('<a href="/x/list.pdf">', [("u", "The list is not available yet", 0)])[0] == "empty"
    assert landtax.classify("<html>redesigned</html>", [])[0] == "failed"


def test_hot_cap(monkeypatch):
    from sfdeals.metro import score
    monkeypatch.delenv("SFDEALS_HOT_CAP", raising=False)
    assert score.hot_cap({}) == 2500
    assert score.hot_cap({"hot_cap": 6000}) == 6000
    assert score.hot_cap({"hot_cap": None}) is None
    monkeypatch.setenv("SFDEALS_HOT_CAP", "0")
    assert score.hot_cap({"hot_cap": 6000}) is None
    from sfdeals.metro import metros
    assert metros.METROS["phx"]["hot_cap"] == 6000


def test_stl_buyers(tmp_path, monkeypatch):
    import datetime as dt
    from sfdeals.stl import score
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("stl")
    d = (dt.date.today() - dt.timedelta(days=60)).isoformat()
    base = {"county": "St. Louis City", "occ": None, "mail": "47 DOMAIN ST", "mail_city": "St Louis", "mail_state": "MO", "mail_zip": "63101",
            "tax_bal": 0, "vac_year": 0, "value": 20000, "sale_date": d}
    ps = [dict(base, tag=str(i), addr="%d MAIN ST" % i, owner="REXUS REALTY LLC", sale_price=100000 + i) for i in range(3)]
    ps.append(dict(base, tag="9", addr="9 MAIN ST", owner="JOHN SMITH", sale_price=90000))
    util.save("city_parcels.json.gz", ps)
    score.run()
    b = util.load("buyers.json")
    assert len(b) == 1 and b[0]["name"] == "REXUS REALTY LLC" and b[0]["buys"] == 3


def test_socrata_paging(monkeypatch):
    from sfdeals.metro import socrata
    calls = []

    def fake(url, **k):
        calls.append(url)
        off = int(url.split("%24offset=")[1].split("&")[0])
        return [{"pin": str(i)} for i in range(off, min(off + 2, 5))]
    monkeypatch.setattr(socrata, "fetch_json", fake)
    monkeypatch.setattr(socrata, "PAUSE", 0)
    rows = list(socrata.socrata("https://x/resource/abcd-1234.json", "year='2025'", "pin", page=2))
    assert [r["pin"] for r in rows] == ["0", "1", "2", "3", "4"] and len(calls) == 3
    assert "%24where=year%3D%272025%27" in calls[0] and "%24select=pin" in calls[0]
    assert socrata.is_socrata({"url": "https://x/resource/abcd-1234.json"}) and not socrata.is_socrata({"url": "https://x/FeatureServer/0"})


@pytest.mark.parametrize("key", ["syracuse_ny", "nashvill_tn", "tulsa_ok"])
def test_new_metro_configs_match_schema(key):
    from sfdeals.metro import metros
    from sfdeals.markets import MARKETS
    cfg, ref = metros.METROS[key], metros.METROS["rocheste_ny"]
    assert {"name", "short", "state", "min_value", "counties", "ui"} <= set(cfg)
    assert set(cfg["ui"]) == set(ref["ui"])
    for c in cfg["counties"]:
        p = c["parcels"]
        assert p["url"].endswith(("/0", "/3")) and p["where"] and {"tag", "addr", "owner", "mail"} <= set(p["map"])
        for s in c.get("signals", []):
            assert {"name", "weight", "label", "url", "map"} <= set(s) and "tag" in s["map"]
        for r in c.get("derived", []):
            assert r["field"] in p.get("extra", [])
        assert "{tag}" in c["lookup"]
    assert key in MARKETS and set(MARKETS[key]["steps"]) == {"signals", "parcels", "score", "markets"}


def test_sale_date_formats():
    from sfdeals.metro.parcels import sale_date
    assert sale_date("01-30-2014") == "2014-01-30" and sale_date("3/1/2013") == "2013-03-01"


def test_arcgis_follows_transfer_limit(monkeypatch):
    import sfdeals.stl as stl
    pages = [{"features": [{"attributes": {"i": i}} for i in range(1000)], "exceededTransferLimit": True},
             {"features": [{"attributes": {"i": i}} for i in range(500)]}]
    monkeypatch.setattr(stl, "fetch_json", lambda *a, **k: pages.pop(0))
    monkeypatch.setattr(stl.time, "sleep", lambda s: None)
    assert len(list(stl.arcgis("u", "1=1", "*", page=2000))) == 1500
