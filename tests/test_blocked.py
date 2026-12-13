"""Parked markets (spec fix-riversid_ca): a config 'blocked' flag stops the pull, status.py writes status 'blocked'."""
import json

from sfdeals import run, status, util
from sfdeals.metro import metros


def _write(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj))


def test_status_blocked_wins_over_stale_and_ok(tmp_path):
    data, cfgs = tmp_path / "data", tmp_path / "cfg"
    _write(data / "park" / "leads.json", {"updated": "2026-12-10T05:00:00Z", "stale_since": "2026-12-11T05:05:04Z", "stale_reason": "403", "count": 4870, "hot": 0, "leads": []})
    _write(data / "park2" / "leads.json", {"updated": "2026-12-13T05:00:00Z", "count": 5, "hot": 1, "leads": []})
    _write(data / "fine" / "leads.json", {"updated": "2026-12-13T05:00:00Z", "count": 7, "hot": 2, "leads": []})
    _write(cfgs / "park.json", {"blocked": {"reason": "Cloudflare challenge", "since": "2026-12-11"}})
    _write(cfgs / "park2.json", {"blocked": "bot challenge"})  # a bare string flag works too
    mk = status.build(data, cfgs)["markets"]
    assert mk["park"]["status"] == "blocked" and mk["park"]["blocked_reason"] == "Cloudflare challenge" and mk["park"]["blocked_since"] == "2026-12-11"
    assert mk["park"]["count"] == 4870 and mk["park"]["stale_since"]  # the record is kept; only the status is honest
    assert mk["park2"]["status"] == "blocked" and mk["park2"]["blocked_reason"] == "bot challenge"
    assert mk["fine"]["status"] == "ok" and "blocked_reason" not in mk["fine"]


def test_status_without_the_flag_is_unchanged(tmp_path):
    data = tmp_path / "data"
    _write(data / "a" / "leads.json", {"updated": "2026-12-13T05:00:00Z", "stale_since": "2026-12-12T00:00:00Z", "leads": []})
    assert status.build(data, tmp_path / "none")["markets"]["a"]["status"] == "stale"


def test_riverside_config_is_parked_with_its_sources_untouched():
    cfg = json.loads((status.CONFIGS / "riversid_ca.json").read_text())
    assert cfg["blocked"]["reason"] and cfg["blocked"]["since"] == "2026-12-11"
    urls = json.dumps(cfg)
    assert "gis.countyofriverside.us/arcgis/rest/services/parcels/Parcels/MapServer/0" in urls and "App_TaxSaleInventory" in urls
    assert "jina" not in urls and "proxy" not in urls.lower()


def test_blocked_market_is_not_pulled(monkeypatch, capsys, tmp_path):
    monkeypatch.setattr(util, "DATA", tmp_path)  # the open-market half records source_check files
    called = []
    monkeypatch.setitem(metros.METROS, "t_blocked", {"name": "T", "blocked": {"reason": "Cloudflare challenge"}})
    monkeypatch.setitem(run.MARKETS, "t_blocked", {"name": "T", "steps": {"parcels": lambda: called.append("parcels") or 5}, "optional": set()})
    assert run.run_market("t_blocked", ["all"]) == []
    assert called == [] and "blocked" in capsys.readouterr().out
    monkeypatch.setitem(metros.METROS, "t_open", {"name": "T"})
    monkeypatch.setitem(run.MARKETS, "t_open", {"name": "T", "steps": {"parcels": lambda: called.append("parcels") or 5}, "optional": set()})
    run.run_market("t_open", ["all"])
    assert called == ["parcels"]
