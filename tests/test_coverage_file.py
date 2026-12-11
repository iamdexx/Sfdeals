import json
from sfdeals import status


def test_status_main_writes_per_market_coverage(tmp_path, monkeypatch):
    (tmp_path / "a").mkdir()
    (tmp_path / "a" / "leads.json").write_text(json.dumps({"updated": "2026-12-11T05:00:00Z", "hot": 3, "count": 9}))
    monkeypatch.setattr(status, "DATA", tmp_path)
    status.main()
    c = json.loads((tmp_path / "a" / "coverage.json").read_text())
    assert c["market"] == "a" and c["status"] == "ok" and c["hot"] == 3 and c["failed_sources"] == []
    assert json.loads((tmp_path / "status.json").read_text())["markets"]["a"]["count"] == 9
