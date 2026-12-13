import json
import socket
import urllib.error
from pathlib import Path

import pytest

from sfdeals import util


@pytest.fixture(autouse=True)
def fresh(monkeypatch, tmp_path):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "TIMED_OUT_HOSTS", {})
    monkeypatch.setattr(util.time, "sleep", lambda s: None)
    util.set_market("kansasci_mo")
    yield
    util.MARKET = "sf"


def opener(monkeypatch, behavior):
    """behavior(url) -> bytes or raises; counts real network attempts per url."""
    calls = []

    class Resp:
        def __init__(self, b):
            self.b = b

        def read(self):
            return self.b

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    class Opener:
        def open(self, req, timeout=None):
            calls.append((req.full_url, timeout))
            return Resp(behavior(req.full_url))

    monkeypatch.setattr(util.urllib.request, "build_opener", lambda *a, **k: Opener())
    return calls


def timing_out(url):
    raise urllib.error.URLError(socket.timeout("timed out"))


def test_later_sources_on_a_timed_out_host_are_skipped_at_once(monkeypatch):
    calls = opener(monkeypatch, timing_out)
    with pytest.raises(urllib.error.URLError):
        util.fetch("https://maps2.kcmo.org/a/MapServer/0/query", timeout=45)
    assert len(calls) == 3  # the first source still uses its normal retries
    for path in ("b", "c", "d"):
        with pytest.raises(util.HostTimedOut) as ei:
            util.fetch(f"https://maps2.kcmo.org/{path}/MapServer/0/query")
        msg = str(ei.value)
        assert "maps2.kcmo.org" in msg and "timed out" in msg and msg.startswith("skipped:")
    assert len(calls) == 3  # skipped sources never touch the network


def test_read_timeout_also_triggers_the_skip(monkeypatch):
    def slow_read(url):
        raise TimeoutError("The read operation timed out")
    calls = opener(monkeypatch, slow_read)
    with pytest.raises(TimeoutError):
        util.fetch("https://slow.example.gov/x")
    with pytest.raises(util.HostTimedOut):
        util.fetch("https://slow.example.gov/y")
    assert len(calls) == 3


def test_other_hosts_are_not_affected(monkeypatch):
    calls = opener(monkeypatch, lambda url: timing_out(url) if "kcmo" in url else b"ok")
    with pytest.raises(urllib.error.URLError):
        util.fetch("https://maps2.kcmo.org/a")
    assert util.fetch("https://other.example.gov/a") == b"ok"


def test_http_errors_do_not_trigger_the_skip(monkeypatch):
    def http(url):
        raise urllib.error.HTTPError(url, 504, "Gateway Timeout timed out", {}, None)
    calls = opener(monkeypatch, http)
    with pytest.raises(urllib.error.HTTPError):
        util.fetch("https://http.example.gov/a")
    with pytest.raises(urllib.error.HTTPError):
        util.fetch("https://http.example.gov/b")
    assert len(calls) == 6  # second source was really tried, 3 retries each
    assert util.TIMED_OUT_HOSTS == {}


def test_connection_refused_does_not_trigger_the_skip(monkeypatch):
    def refused(url):
        raise urllib.error.URLError(ConnectionRefusedError(111, "Connection refused"))
    calls = opener(monkeypatch, refused)
    for _ in range(2):
        with pytest.raises(urllib.error.URLError):
            util.fetch("https://refused.example.gov/a")
    assert len(calls) == 6


def test_skip_is_reset_when_a_market_run_starts(monkeypatch):
    calls = opener(monkeypatch, timing_out)
    with pytest.raises(urllib.error.URLError):
        util.fetch("https://maps2.kcmo.org/a")
    util.set_market("detroit_mi")  # next market in the same process
    with pytest.raises(urllib.error.URLError):
        util.fetch("https://maps2.kcmo.org/a")
    assert len(calls) == 6


def test_skipped_source_is_recorded_as_failed_with_host_and_timeout(monkeypatch, tmp_path):
    from sfdeals.metro import metros, signals

    def by_host(url):
        if "dead.example.gov" in url:
            timing_out(url)
        return b'{"features": [{"attributes": {"OBJECTID": 1, "PID": "1", "ADDR": "1 MAIN ST"}}]}'
    calls = opener(monkeypatch, by_host)
    monkeypatch.setattr(signals, "layer_edit_date", lambda url: "")
    cfg = {"counties": [{"name": "KC", "signals": [
        {"name": "first", "url": "https://dead.example.gov/1", "weight": 1, "label": "x", "map": {"tag": "PID"}},
        {"name": "second", "url": "https://dead.example.gov/2", "weight": 1, "label": "x", "map": {"tag": "PID"}},
        {"name": "third", "url": "https://alive.example.gov/3", "weight": 1, "label": "x", "map": {"tag": "PID"}}]}]}
    monkeypatch.setitem(metros.METROS, "kansasci_mo", cfg)
    try:
        signals.run("kansasci_mo")
    except Exception:
        pass
    hist = json.loads((tmp_path / "kansasci_mo" / "sources.json").read_text())
    first = next(v for k, v in hist.items() if "first" in k)
    second = next(v for k, v in hist.items() if "second" in k)
    assert first["status"] == "failed" and "timed out" in first["error"]
    assert second["status"] == "failed"
    assert "skipped: host dead.example.gov" in second["error"] and "timed out" in second["error"]
    assert sum("dead.example.gov" in u for u, _ in calls) == 3  # only the first source hit the network
    third = next(v for k, v in hist.items() if "third" in k)
    assert third["status"] == "ok", third


def test_parcel_timeout_reaches_the_request(monkeypatch):
    seen = []

    def fake(url, data=None, timeout=None, **k):
        seen.append(timeout)
        return {"features": []}
    import sfdeals.stl as stl
    monkeypatch.setattr(stl, "fetch_json", fake)
    list(stl.arcgis("http://x", "1=1", "OBJECTID", page=5, timeout=45))
    assert seen == [45]


def test_kansas_city_sources_have_a_45s_timeout():
    cfg = json.loads((Path(__file__).parents[1] / "sfdeals/metro/configs/kansasci_mo.json").read_text())
    co = cfg["counties"][0]
    assert co["parcels"]["timeout"] == 45
    assert [s["timeout"] for s in co["signals"]] == [45] * 5
