import json
from sfdeals import status


def test_status_marks_stale_and_failed_sources(tmp_path):
    (tmp_path / "a").mkdir(); (tmp_path / "b").mkdir(); (tmp_path / "pilot").mkdir()
    (tmp_path / "a" / "leads.json").write_text(json.dumps({"updated": "2026-12-11T05:00:00Z", "hot": 3, "count": 9}))
    (tmp_path / "b" / "leads.json").write_text(json.dumps({"updated": "2026-12-10T05:00:00Z", "stale_since": "2026-12-10T05:00:00Z", "stale_reason": "x"}))
    (tmp_path / "b" / "sources.json").write_text(json.dumps({"signal:X:demolish": {"status": "failed"}, "parcels:X": {"status": "ok"}}))
    m = status.build(tmp_path)["markets"]
    assert set(m) == {"a", "b"}
    assert m["a"]["status"] == "ok" and m["a"]["failed_sources"] == []
    assert m["b"]["status"] == "stale" and m["b"]["failed_sources"] == ["signal:X:demolish"]
