import datetime as dt
import json

import pytest

from sfdeals.pilot import run as p


def cfg(key="orange"):
    return p.COUNTIES[key]


def test_exact_five_counties_and_distinct_storage():
    assert {c["fips"] for c in p.COUNTIES.values()} == {"06059", "06037", "06065", "06071", "06073"}
    assert p.apn("008-067-47") == "00806747"
    assert p.apn("123'bad") == ""
    raw = {"AssessmentNo": "001-001-01", "SiteAddress": "12 Main Street APT 2"}
    a = p.parcel(raw, cfg(), "2026-12-02T00:00:00Z")
    assert a["tag"] == "06059-00100101" and a["owner"] == ""
    assert a["addr"] == "12 MAIN ST APT 2" and a["value"] is None
    assert p.address("12 Main Street APT 1") != a["addr"]


@pytest.mark.parametrize("date,expected", [(None, None), ("bad", None), ("2026-12-01", dt.date(2026,12,1)), ("12/01/2026", dt.date(2026,12,1)), ("20261201", dt.date(2026,12,1)), (0, dt.date(1970,1,1))])
def test_dates(date, expected):
    assert p.date_value(date) == expected


def meta():
    return {"maxRecordCount": 1000, "objectIdField": "OID", "fields": [{"name":"OID", "type":"esriFieldTypeOID"}], "advancedQueryCapabilities":{"supportsPagination": True}}


def test_short_pages_and_count_consistency(monkeypatch):
    calls = []
    def query(url, **kw):
        calls.append(kw)
        if kw.get("returnCountOnly"):
            return {"count": 3}
        off = kw["resultOffset"]
        return {"features":[{"attributes":{"OID":off+1}}]}
    monkeypatch.setattr(p,"query",query)
    monkeypatch.setattr(p.time,"sleep",lambda _: None)
    assert len(list(p.rows({"url":"https://example.invalid", "map":{"apn":"APN"}}, meta(), 3))) == 3
    assert [c["resultOffset"] for c in calls if "resultOffset" in c] == [0,1,2]


@pytest.mark.parametrize("features", [[], [{"attributes":{"OID":1}}]*2])
def test_empty_or_repeated_pages_rejected(monkeypatch, features):
    monkeypatch.setattr(p,"query",lambda *a,**k:{"features":features})
    with pytest.raises(RuntimeError):
        list(p.rows({"url":"x", "map":{"apn":"APN"}}, meta(), 3))


def test_schema_drift_fails_closed(monkeypatch):
    monkeypatch.setattr(p,"fetch_json",lambda *a,**k:{"fields":[]})
    with pytest.raises(RuntimeError, match="missing fields"):
        p.metadata(cfg())


def test_stale_or_unknown_use_is_not_distress():
    base = p.parcel({"AssessmentNo":"123", "SiteAddress":"12 A ST"}, cfg(), "2026-12-02")
    s = {"sig":"taxsale", "label":"tax record", "weight":45, "fresh":True}
    assert p.apply_signals(base, [s])["score"] == 0
    base["landuse"] = "Single Family Dwelling"
    assert p.apply_signals(base, [{**s,"fresh":False}])["score"] == 0
    assert p.apply_signals(base, [s,s])["score"] == 45
    assert base["owner"] == ""  # owner absence must not discard a real parcel or be fabricated


def test_init_never_overwrites_last_good_data(tmp_path, monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    p.initialize()
    file=tmp_path/"orange"/"leads.json"
    file.write_text('{"leads":[{"tag":"saved"}]}')
    p.initialize()
    assert json.loads(file.read_text())["leads"][0]["tag"] == "saved"
    assert set(json.loads((tmp_path/"markets.json").read_text())) == set(p.COUNTIES)


def test_failed_collection_keeps_data_but_reports_error(tmp_path, monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    p.initialize()
    file=tmp_path/"orange"/"leads.json"
    old=file.read_text()
    monkeypatch.setattr(p,"metadata",lambda _: (_ for _ in ()).throw(RuntimeError("offline")))
    with pytest.raises(RuntimeError):
        p.collect("orange")
    assert file.read_text() == old
    assert json.loads((tmp_path/"orange"/"coverage.json").read_text())["status"] == "failed"


def test_successful_empty_snapshot_clears_old_candidates(tmp_path, monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    p.initialize()
    monkeypatch.setattr(p,"metadata",lambda _: (meta(),0))
    monkeypatch.setattr(p,"rows",lambda *a:iter([]))
    p.collect("orange")
    data=json.loads((tmp_path/"orange"/"leads.json").read_text())
    assert data["leads"] == [] and data["updated"]
    assert json.loads((tmp_path/"orange"/"coverage.json").read_text())["status"] == "collected"


def test_csv_requires_open_status_and_exact_zip(monkeypatch):
    text='Case Number,Status of Case,Address House Number,Address Street Name,Address Street Suffix,Address Zip,Date Case Generated,Date Case Closed\n1,O,12,MAIN,ST,90001-,12/01/2026,\n2,C,12,MAIN,ST,90001-,12/01/2026,12/02/2026\n'
    monkeypatch.setattr(p,"fetch_text",lambda *a,**k:text)
    result,health=p.signals(cfg("los_angeles"),"2026-12-02")
    assert list(result) == [("12 MAIN ST","90001")]
    assert len(result[("12 MAIN ST","90001")]) == 1 and health["records"] == 2


def test_ambiguous_addresses_not_promoted(tmp_path, monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    monkeypatch.setattr(p,"metadata",lambda _: (meta(),2))
    monkeypatch.setattr(p,"rows",lambda *a: iter([{"AIN":str(i),"SitusAddress":"12 MAIN ST","SitusZIP":"90001","UseDescription":"Single Family Residential"} for i in (1,2)]))
    monkeypatch.setattr(p,"signals",lambda *a: ({("12 MAIN ST","90001"):[{"sig":"code","weight":25,"label":"case","fresh":True}]},{}))
    p.collect("los_angeles")
    data=json.loads((tmp_path/"los_angeles"/"leads.json").read_text())
    assert data["hot"] == 0 and len(data["leads"]) == 2
    assert json.loads((tmp_path/"los_angeles"/"coverage.json").read_text())["ambiguous_joins"] == 1


def test_anaheim_cases_do_not_invent_residential_distress_or_pad_apns(tmp_path, monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    monkeypatch.setattr(p,"metadata",lambda _: (meta(),3))
    monkeypatch.setattr(p,"rows",lambda *a:iter([
        {"casenumber":"COD-1","casestatus":"Received","parcel":"03504205","address":"524 E Julianna St\nAnaheim, Ca 92801","opendate":1514851200000,"closeddate":-2208988800000},
        {"casenumber":"COD-2","casestatus":"Review","parcel":"3514301","address":"912 N Topeka St Anaheim, Ca 92805","opendate":1598511600000,"closeddate":-2208960000000},
        {"casenumber":"COD-3","casestatus":"Closed","parcel":"03504205","address":"524 E Julianna St","closeddate":1767225600000}
    ]))
    p.collect_cases()
    records=json.loads((tmp_path/"orange"/"cases.json").read_text())["records"]
    assert len(records) == 2 and all(r["score"] == 0 and r["owner"] == "" for r in records)
    assert {r["tag"] for r in records} == {"06059-03504205", "06059-CASE-COD2"}
    assert all("ANAHEIM" not in r["addr"] for r in records)
    assert all(not r["residential_verified"] for r in records)


def test_anaheim_failure_preserves_last_good_cases(tmp_path,monkeypatch):
    monkeypatch.setattr(p,"OUT",tmp_path)
    (tmp_path/"orange").mkdir()
    f=tmp_path/"orange"/"cases.json"
    f.write_text('{"records":[{"tag":"saved"}]}')
    monkeypatch.setattr(p,"metadata",lambda _: (_ for _ in ()).throw(RuntimeError("offline")))
    with pytest.raises(RuntimeError):
        p.collect_cases()
    assert json.loads(f.read_text())["records"][0]["tag"] == "saved"
    assert json.loads((tmp_path/"orange"/"cases-coverage.json").read_text())["status"] == "failed"
