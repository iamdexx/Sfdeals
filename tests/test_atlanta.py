"""Atlanta interim: Alpharetta open code complaints, matched by address, tag-only (never makes a lead hot)."""
import json
from pathlib import Path

from sfdeals.metro import signals
from sfdeals.metro.score import akey

CFG = json.loads((Path(__file__).resolve().parent.parent / "sfdeals/metro/configs/atlanta_ga.json").read_text())
COUNTY = CFG["counties"][0]
SIG = {s["name"]: s for s in COUNTY["signals"]}["alpharetta_code_case"]


def test_signal_is_labelled_alpharetta_tag_only_and_address_only():
    assert "Alpharetta" in SIG["label"] and "Atlanta" not in SIG["label"]
    assert SIG["tag_only"] and SIG["addr_only"] and SIG["order"] == "CA_OBJECT_ID"
    assert not SIG["map"].get("tag") and SIG["map"]["addr"] == "Location"
    assert "alpharetta.ga.us" in SIG["url"] and "inrem" not in json.dumps(CFG).lower().replace("_", "").replace("-", "")


def test_fulton_parcels_backfill_by_situs_address():
    assert COUNTY["parcels"]["addr_field"] == "Address" and COUNTY["parcels"]["res_where"] == "LUCode = '101'"
    assert "Alpharetta" in CFG["ui"]["prefc"] and "Alpharetta" in CFG["ui"]["sources"]


def test_alpharetta_address_matches_fulton_situs_style():
    r = signals.row({"Location": "10715 Waters Road", "CASE_NUMBER": "CE1", "DATE_ENTERED": 1684256961000}, SIG)
    assert signals.keep(r, SIG) and r["tag_only"] and r["tag"] == ""
    # the parcel layer writes the same house as '10715 WATERS RD'
    assert akey(r["addr"]) == akey("10715 WATERS RD")
    assert not signals.keep(signals.row({"Location": "", "CASE_NUMBER": "CE2"}, SIG), SIG)
