import sfdeals.stl as stl


def test_arcgis_follows_transfer_limit(monkeypatch):
    """A layer capped at 1,000 rows per page (below our page=2000) must keep paging, not stop after page 1."""
    pages = [{"features": [{"attributes": {"i": i}} for i in range(1000)], "exceededTransferLimit": True},
             {"features": [{"attributes": {"i": i}} for i in range(500)]}]
    monkeypatch.setattr(stl, "fetch_json", lambda *a, **k: pages.pop(0))
    monkeypatch.setattr(stl.time, "sleep", lambda s: None)
    assert len(list(stl.arcgis("u", "1=1", "*", page=2000))) == 1500


def test_arcgis_by_id_follows_transfer_limit(monkeypatch):
    pages = [{"features": [{"attributes": {"OBJECTID": i}} for i in range(1000)], "exceededTransferLimit": True},
             {"features": [{"attributes": {"OBJECTID": 1000 + i}} for i in range(10)]}]
    monkeypatch.setattr(stl, "fetch_json", lambda *a, **k: pages.pop(0))
    monkeypatch.setattr(stl.time, "sleep", lambda s: None)
    assert len(list(stl.arcgis("u", "1=1", "OBJECTID", page=2000, paging="id"))) == 1010
