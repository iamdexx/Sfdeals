"""Silent-failure guards for the heartbeat pulls."""
import json
import pytest
from sfdeals import util, run as runner
from sfdeals.markets import MARKETS, NONBLOCKING


@pytest.fixture
def market(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "TRIPPED", {})
    monkeypatch.setattr(util, "SEEN", {})
    util.set_market("t")
    yield tmp_path / "t"
    util.set_market("sf")


def test_zero_rows_trips(market):
    assert util.source_check("signal:a", 0)
    assert util.tripped("t")
    rec = json.loads((market / "sources.json").read_text())["signal:a"]
    assert rec["status"] == "failed"


def test_allowed_empty_does_not_trip(market):
    assert util.source_check("step:landtax", 0, allow_empty=True) is None
    assert not util.tripped("t")
    assert json.loads((market / "sources.json").read_text())["step:landtax"]["status"] == "empty-ok"


def test_error_trips(market):
    assert "error" in util.source_check("parcels:x", 0, error=RuntimeError("403"))


def test_drop_over_half_trips_and_keeps_baseline(market):
    assert util.source_check("s", 1000) is None
    util.SEEN.clear()  # next run (each heartbeat run is a fresh process)
    assert util.source_check("s", 400)
    rec = json.loads((market / "sources.json").read_text())["s"]
    assert rec["last_nonzero_rows"] == 1000
    util.TRIPPED.clear(); util.SEEN.clear()
    assert util.source_check("s", 900) is None


def test_keep_previous_leads_marks_stale_and_raises(market):
    util.save("leads.json", {"updated": "2026-12-10T00:00:00Z", "hot": 7, "leads": [{"addr": "1 MAIN ST"}]})
    with pytest.raises(RuntimeError):
        util.keep_previous_leads("source guard tripped")
    d = util.load("leads.json")
    assert d["hot"] == 7 and d["stale_since"] == "2026-12-10T00:00:00Z" and "guard" in d["stale_reason"]


def test_run_market_fails_on_zero_required_and_allows_optional(market, monkeypatch):
    MARKETS["t"] = {"name": "T", "steps": {"a": lambda: 0, "b": lambda: 0, "c": lambda: 5}, "optional": {"b"}}
    try:
        bad = runner.run_market("t", ["all"])
    finally:
        del MARKETS["t"]
    assert "a" in bad and "b" not in bad and "c" not in bad


def test_run_market_reports_exceptions(market):
    def boom():
        raise RuntimeError("dead source")
    MARKETS["t"] = {"name": "T", "steps": {"a": boom}, "optional": set()}
    try:
        assert runner.run_market("t", ["all"]) == ["a"]
    finally:
        del MARKETS["t"]


def test_nonblocking_markets_carry_a_reason():
    assert {"sacramen_ca", "riversid_ca"} <= set(NONBLOCKING)
    assert all(len(v) > 20 for v in NONBLOCKING.values())


def test_metro_without_signal_layers_may_return_zero_signals(market):
    """Tampa has only derived signals: its signals step returns 0 every run and must not trip the guard."""
    MARKETS["t"] = {"name": "T", "steps": {"signals": lambda: 0, "score": lambda: (5, 9)}, "optional": set(), "allow_empty": {"signals"}}
    try:
        assert runner.run_market("t", ["all"]) == []
    finally:
        del MARKETS["t"]


def test_tampa_signals_step_is_allowed_empty():
    assert "signals" in MARKETS["tpa"]["allow_empty"]
    assert "signals" not in MARKETS["phx"]["allow_empty"]


def test_duplicate_source_names_get_their_own_baseline(market):
    """Columbus lists two 'vacant' layers: the second must not be compared against the first."""
    assert util.source_check("signal:X:vacant", 2395) is None
    assert util.source_check("signal:X:vacant", 1124) is None
    hist = json.loads((market / "sources.json").read_text())
    assert hist["signal:X:vacant"]["rows"] == 2395 and hist["signal:X:vacant#2"]["rows"] == 1124
