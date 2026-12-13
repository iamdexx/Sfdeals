"""fix-stale-suspect-layers: data-recency flag (newest parcel sale date + layer edit date), no status change."""
import datetime as dt
import json

from sfdeals import status, util
from sfdeals.metro import recency

TODAY = dt.date(2026, 12, 13)


def ago(n):
    return (TODAY - dt.timedelta(days=n)).isoformat()


def rows(newest_age, n=60):
    return [{"sale_date": ago(newest_age + i % 30)} for i in range(n)] + [{"sale_date": ""}]


def test_states_by_newest_sale_age():
    n, d = recency.newest_sale_date(rows(383))
    assert n == ago(383) and d == 60
    assert recency.state(*recency.newest_sale_date(rows(383)), today=TODAY) == "stale_suspect"
    assert recency.state(*recency.newest_sale_date(rows(100)), today=TODAY) == "ok"
    assert recency.state(*recency.newest_sale_date(rows(200)), today=TODAY) == "watch"
    assert recency.state(*recency.newest_sale_date(rows(383, n=49)), today=TODAY) == "unknown"
    assert recency.state(None, 0, today=TODAY) == "unknown"


def test_layer_edit_corroborates():
    assert recency.state(ago(130), 60, ago(277), TODAY) == "stale_suspect"
    assert recency.state(ago(90), 60, ago(277), TODAY) == "ok"
    assert recency.state(ago(130), 60, None, TODAY) == "watch"  # no editingInfo: check 1 alone


def test_future_date_never_becomes_newest():
    from sfdeals.metro import parcels
    future = parcels.sale_date("2202-11-20")
    ps = rows(10) + [{"sale_date": future}]
    assert recency.newest_sale_date(ps)[0] == ago(10)


CFG = {"counties": [{"parcels": {"url": "https://example.test/FeatureServer/0", "map": {"sale_date": "saledate"}}}]}


def test_record_writes_fields_and_caches_the_metadata_call(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("p")
    calls = []
    fetch = lambda url: calls.append(url) or ago(277)  # noqa: E731
    assert recency.record("p", CFG, rows(383), fetch_meta=fetch) in ("stale_suspect",)
    c = json.loads((tmp_path / "p" / "coverage.json").read_text())
    assert c["newest_sale_date"] == ago(383) and c["layer_edited"] == ago(277) and c["recency"] == "stale_suspect"
    recency.record("p", CFG, rows(383), fetch_meta=fetch)
    assert len(calls) == 1  # at most once a day


def test_market_without_sale_date_gets_no_fields(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("q")
    assert recency.record("q", {"counties": [{"parcels": {"url": "u", "map": {}}}]}, rows(10)) is None
    assert not (tmp_path / "q" / "coverage.json").exists()


def test_status_copies_recency_and_keeps_status_values(tmp_path, monkeypatch):
    for k in ("p", "q"):
        (tmp_path / k).mkdir()
        (tmp_path / k / "leads.json").write_text(json.dumps({"updated": "2026-12-13T05:00:00Z", "hot": 3, "count": 9}))
    (tmp_path / "p" / "coverage.json").write_text(json.dumps({"recency": "stale_suspect", "newest_sale_date": ago(383),
                                                             "layer_edited": ago(277), "recency_checked": "2026-12-13",
                                                             "future_dates_rejected": 0}))
    monkeypatch.setattr(status, "DATA", tmp_path)
    status.main()
    s = json.loads((tmp_path / "status.json").read_text())["markets"]
    assert s["p"]["recency"] == "stale_suspect" and s["p"]["status"] == "ok" and "recency" not in s["q"]
    c = json.loads((tmp_path / "p" / "coverage.json").read_text())
    assert c["recency"] == "stale_suspect" and c["newest_sale_date"] == ago(383) and c["future_dates_rejected"] == 0 and c["status"] == "ok"
