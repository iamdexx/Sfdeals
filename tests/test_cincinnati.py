"""Cincinnati code-enforcement signals read the public Socrata set cncm-znd6 by address, with no token."""
import json
from pathlib import Path

from sfdeals.metro import signals

CFG = json.loads((Path(__file__).resolve().parent.parent / "sfdeals/metro/configs/cincinna_oh.json").read_text())
SIGS = {s["name"]: s for c in CFG["counties"] for s in c["signals"]}


def test_vacant_order_is_public_socrata_by_address():
    s = SIGS["vacant_order"]
    assert s["kind"] == "socrata" and s["addr_only"] and s.get("optional")
    assert s["url"] == "https://data.cincinnati-oh.gov/resource/cncm-znd6.json"
    assert s["map"]["addr"] == "full_address" and not s["map"].get("tag")
    assert "{since:730}" in s["where"] and "DUPLICAT" in s["where"]
    blob = json.dumps(s).lower()
    assert "token" not in blob and "password" not in blob


def test_dead_condemned_layer_is_nonblocking_and_vacant_license_needs_no_parcel_id():
    assert SIGS["condemned"].get("optional")
    s = SIGS["vacant_license"]
    assert s["addr_only"] and "tag" not in s["map"] and s["map"]["addr"] == "ADDRESS"


def test_socrata_rows_become_address_matched_signals(monkeypatch):
    seen = {}

    def fake(url, where, cols, page=5000, order=":id"):
        seen.update(url=url, where=where, cols=cols, order=order)
        yield {"full_address": "4359 RIDGEVIEW AV", "number_key": "PSC1", "data_status": "NOTICE", "entered_date": "2026-01-02T00:00:00.000", "neighborhood": "X"}
        yield {"full_address": "", "number_key": "PSC2", "data_status": "NOTICE"}  # no address: not matchable

    import sfdeals.metro.socrata as soc
    monkeypatch.setattr(soc, "socrata", fake)
    s = SIGS["vacant_order"]
    rows = [signals.row(a, s) for a in signals.source_rows(s)]
    kept = [r for r in rows if signals.keep(r, s)]
    assert len(rows) == 2 and len(kept) == 1
    assert kept[0]["addr"].startswith("4359 RIDGEVIEW") and kept[0]["tag"] == "" and kept[0]["sig"] == "vacant_order"
    assert seen["url"].endswith("cncm-znd6.json") and "{since" not in seen["where"] and "full_address" in seen["cols"]
