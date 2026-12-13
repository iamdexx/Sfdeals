"""Signal dates (spec fix-signal-dates C1-C3): one parser, a canonical 'date' on signal rows, derived date_field,
layer-level fallbacks, and the guarantee that none of it changes the published lead order (C4, the tie-break, is NOT built)."""
import datetime as dt
import json

import pytest

from sfdeals import util
from sfdeals.metro import dates, metros, parcels, score, signals
from sfdeals.metro.dates import parse_date

CASES = [
    (1684256961000, "2023-05-16"),            # ArcGIS epoch ms
    (1598457963, "2020-08-26"),               # epoch seconds (Pittsburgh create_date_UNIX)
    ("1598457963", "2020-08-26"),
    ("08-26-2020", "2020-08-26"),             # MM-DD-YYYY (Pittsburgh opened)
    ("3/11/19 11:27 AM", "2019-03-11"),       # M/D/YY with time (Salt Lake)
    ("12/1/2021", "2021-12-01"),
    ("23-Feb-01", "2001-02-23"),              # DD-Mon-YY (Portland)
    ("5-Nov-2019", "2019-11-05"),
    ("2021-10-29T11:50:38-04:00", "2021-10-29"),  # ISO with offset
    ("2023-05-18T00:00:00.000", "2023-05-18"),    # Socrata floating timestamp
    ("2024-02-29", "2024-02-29"),
    ("2024/02/29 10:00", "2024-02-29"),
]


@pytest.mark.parametrize("raw,want", CASES)
def test_parser_formats(raw, want):
    assert parse_date(raw) == want


@pytest.mark.parametrize("raw", [None, "", "  ", True, 2025, "2025", "0", 0, "not a date", "13/45/2020", "2023-02-30", "31-Foo-20", "1850-01-01", float("nan"), 99999999999999999])
def test_parser_never_guesses(raw):
    assert parse_date(raw) == ""


def test_parser_matches_sale_date_where_that_one_already_parses():
    for raw in ("03/01/2013", "2013-03-01", 1684256961000, "2013-03-01T10:00:00"):
        assert parse_date(raw) == parcels.sale_date(raw)


def test_row_normalizes_the_mapped_date_and_keeps_display_fields():
    s = {"name": "x", "weight": 10, "label": "l", "map": {"tag": "T", "date": "D", "opened": "O"}}
    r = signals.row({"T": "1", "D": "08-26-2020", "O": "08-26-2020"}, s)
    assert r["date"] == "2020-08-26" and r["opened"] == "08-26-2020"
    assert signals.row({"T": "1", "D": "garbage"}, s)["date"] == ""
    assert "date" not in signals.row({"T": "1"}, {**s, "map": {"tag": "T"}})  # no date key mapped: nothing added


def test_derived_date_field_copies_a_parsed_parcel_field():
    rules = [{"name": "estate", "weight": 20, "label": "e", "field": "own", "contains": "ESTATE", "date_field": "deed_date"},
             {"name": "plain", "weight": 5, "label": "p", "field": "own", "contains": "ESTATE"}]
    out = score.derived({"x": {"own": "ESTATE OF X", "deed_date": 1684256961000}}, rules, 0)
    assert out["estate"][0]["date"] == "2023-05-16" and "date" not in out["plain"][0]
    assert "date" not in score.derived({"x": {"own": "ESTATE OF X", "deed_date": "junk"}}, rules, 0)["estate"][0]


def test_edit_fallback_stamps_the_layer_edit_date_only_on_undated_rows(monkeypatch):
    monkeypatch.setattr(signals, "fetch_json", lambda *a, **k: {"editingInfo": {"lastEditDate": 1786320000000}})
    rows = [{"sig": "a", "tag": "1", "addr": "", "date": ""}, {"sig": "a", "tag": "2", "addr": "", "date": "2020-01-01"}]
    signals.date_fallback({"name": "a", "url": "http://x/FeatureServer/0", "date_fallback": "edit"}, rows, {}, "2026-12-13")
    assert rows[0]["date"] == dt.datetime.fromtimestamp(1786320000, dt.timezone.utc).date().isoformat() and rows[0]["date_src"] == "edit"
    assert rows[1]["date"] == "2020-01-01" and "date_src" not in rows[1]


def test_edit_fallback_failure_leaves_rows_undated(monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("down")
    monkeypatch.setattr(signals, "fetch_json", boom)
    rows = [{"sig": "a", "tag": "1", "addr": "", "date": ""}]
    signals.date_fallback({"name": "a", "url": "http://x/0", "date_fallback": "edit"}, rows, {}, "2026-12-13")
    assert rows[0]["date"] == ""


def test_first_seen_keeps_the_first_date_per_pair():
    seen = {"a|1|C1": "2026-12-01"}
    rows = [{"sig": "a", "tag": "1", "addr": "", "case": "C1"}, {"sig": "a", "tag": "", "addr": "1 MAIN ST", "case": "C2"}]
    signals.date_fallback({"name": "a", "url": "u", "date_fallback": "first_seen"}, rows, seen, "2026-12-13")
    assert rows[0]["date"] == "2026-12-01" and rows[1]["date"] == "2026-12-13" and rows[1]["date_src"] == "first_seen"
    assert seen["a|1 MAIN ST|C2"] == "2026-12-13"


def test_first_seen_is_persisted_and_pruned_by_run(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_dt")
    cfg = {"name": "T", "state": "NE", "counties": [{"name": "C", "parcels": {}, "signals": [
        {"name": "a", "weight": 5, "label": "l", "url": "u", "addr_only": True, "date_fallback": "first_seen", "map": {"addr": "A", "case": "K"}}]}]}
    monkeypatch.setitem(metros.METROS, "t_dt", cfg)
    util.save("first_seen.json", {"a|1 MAIN ST|K1": "2026-11-01", "a|9 GONE ST|K9": "2026-10-01", "other|x|y": "2026-09-09"})
    monkeypatch.setattr(signals, "source_rows", lambda s: iter([{"A": "1 Main St", "K": "K1"}, {"A": "2 Main St", "K": "K2"}]))
    signals.run("t_dt")
    fs = util.load("first_seen.json")
    assert fs["a|1 MAIN ST|K1"] == "2026-11-01" and fs["a|2 MAIN ST|K2"] == dt.date.today().isoformat()
    assert "a|9 GONE ST|K9" not in fs and fs["other|x|y"] == "2026-09-09"


# ---- the published order must not depend on dates (C4 is not built) ------------------------------------------------
BASE = {"cid": "", "zip": "68100", "county": "C", "muni": "", "owner": "", "careof": "", "mail": "", "mail_city": "", "mail_state": "",
        "mail_zip": "", "occ": "N", "landuse": "", "sqft": None, "res_sqft": 1200, "year": 1950, "value": 300000, "tax_bal": 0,
        "vac_year": 0, "sale_date": "", "sale_price": None, "home_state": "NE", "x": {"deed": 1684256961000}, "units": 1, "units_raw": 1}


def _order(tmp_path, monkeypatch, with_dates):
    monkeypatch.setattr(util, "DATA", tmp_path)
    monkeypatch.setattr(util, "MARKET", "t_ord")
    cfg = {"name": "T", "state": "NE", "min_value": 0, "no_owner": True, "counties": [{"name": "C", "parcels": {"map": {"res_sqft": "x"}, "extra": ["deed"]},
           "signals": [{"name": "taxsale", "weight": 45}, {"name": "demolish", "weight": 45}],
           "derived": [{"name": "estate", "weight": 20, "label": "e", "field": "deed", "bool": True, **({"date_field": "deed"} if with_dates else {})}]}]}
    monkeypatch.setitem(metros.METROS, "t_ord", cfg)
    parcels_ = [{**BASE, "tag": str(i), "addr": f"{i} A ST", "x": dict(BASE["x"])} for i in range(1, 9)]
    sigs = []
    for i in range(1, 9):  # tied scores in groups; the dates run opposite to the address order, so a date tie-break would reorder them
        name = "taxsale" if i % 2 else "demolish"
        row = {"sig": name, "weight": 45, "label": name, "tag": str(i), "addr": ""}
        if with_dates:
            row["date"] = f"2026-0{9 - i}-1{i}"
        sigs.append(row)
    util.save("parcels.json.gz", parcels_)
    util.save("signals.json.gz", sigs)
    score.run("t_ord")
    out = util.load("leads.json")
    return [(l["tag"], l["score"]) for l in out["leads"]], out["hot"]


def test_lead_order_is_identical_with_and_without_dates(tmp_path, monkeypatch):
    plain = _order(tmp_path / "a", monkeypatch, False)
    dated = _order(tmp_path / "b", monkeypatch, True)
    assert plain == dated and plain[1] == 8
    assert [t for t, _ in plain[0]] == [str(i) for i in range(1, 9)]  # (-score, addr): ties stay in address order


def test_ranking_reads_dates_only_through_the_tie_break():  # C4 (approved 2026-12-13): raw score, families, newest signal date, address
    src = (dates.__file__.rsplit("/", 1)[0] + "/score.py")
    text = open(src).read()
    assert "leads.sort(key=rank_key)" in text and "leads.sort(key=lambda x: (-x[" not in text
