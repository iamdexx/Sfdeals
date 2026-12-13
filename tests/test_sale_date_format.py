"""cash-buyer S1 Change 1: opt-in sale_date_format per parcels entry (Baltimore City MMDDYYYY)."""
import datetime as dt

import pytest

from sfdeals.metro import metros, parcels, score


@pytest.mark.parametrize("raw,want", [("05222023", "2023-05-22"), (5222023, ""), ("13222023", ""), ("05322023", ""), ("00000000", ""),
                                      ("0522202", ""), ("05222023x", ""), ("", ""), (None, ""), ("02302024", ""), ("01011899", "")])
def test_mmddyyyy(raw, want):
    assert parcels.sale_date_fmt(raw, "MMDDYYYY") == want


@pytest.mark.parametrize("raw,want", [("20060718", "2006-07-18"), (20060718, "2006-07-18"), ("20061318", ""), ("20060732", "")])
def test_yyyymmdd(raw, want):
    assert parcels.sale_date_fmt(raw, "YYYYMMDD") == want


def test_yyyymm():
    assert parcels.sale_date_fmt("202610", "YYYYMM") == "2026-10-01" and parcels.sale_date_fmt("202613", "YYYYMM") == ""


def test_future_dates_rejected():
    assert parcels.sale_date_fmt("12312099", "MMDDYYYY") == "" and parcels.sale_date_fmt("20990101", "YYYYMMDD") == ""


def test_unknown_format_is_a_config_error():
    with pytest.raises(ValueError):
        parcels.sale_date_fmt("05222023", "DDMMYYYY")


SPEC = {"map": {"tag": "T", "owner": "O", "sale_date": "SALEDATE", "sale_price": "SALEPRIC"}}


def test_format_only_read_when_the_key_is_set():
    a = {"T": "1", "O": "X LLC", "SALEDATE": "05222023", "SALEPRIC": 250000}
    assert parcels.row(a, SPEC, "Baltimore City", "MD")["sale_date"] == ""  # as before: the guess drops it
    assert parcels.row(a, {**SPEC, "sale_date_format": "MMDDYYYY"}, "Baltimore City", "MD")["sale_date"] == "2023-05-22"


def _mmddyyyy(d):
    return d.strftime("%m%d%Y")


def test_cash_buyers_with_baltimore_shaped_parcels():
    spec = {**SPEC, "sale_date_format": "MMDDYYYY", "map": {**SPEC["map"], "mail": "M"}}
    t = dt.date.today()
    recent, older, ancient = t - dt.timedelta(days=20), t - dt.timedelta(days=200), t - dt.timedelta(days=30 * 19)
    raw = [("A", "ALPHA HOMES LLC", recent, 150000), ("B", "ALPHA HOMES LLC", older, 90000),
           ("C", "BETA CAPITAL LLC", recent, 80000), ("D", "BETA CAPITAL LLC", older, 0), ("E", "BETA CAPITAL LLC", older, 70000),
           ("F", "GAMMA PROPERTIES LLC", recent, 60000), ("G", "GAMMA PROPERTIES LLC", ancient, 60000)]
    ps = [parcels.row({"T": t_, "O": o, "M": "1 MAIN ST", "SALEDATE": _mmddyyyy(d), "SALEPRIC": p}, spec, "Baltimore City", "MD") for t_, o, d, p in raw]
    b = score.cash_buyers(ps)
    assert [(x["name"], x["buys"], x["last"]) for x in b] == [("BETA CAPITAL LLC", 2, recent.isoformat())]


def test_baltimore_city_config_opts_in_and_county_does_not():
    c = {x["name"]: x["parcels"] for x in metros.METROS["baltimor_md"]["counties"]}
    assert c["Baltimore City"].get("sale_date_format") == "MMDDYYYY"
    assert "sale_date_format" not in c["Baltimore County"]
    others = [k for k, m in metros.METROS.items() if k != "baltimor_md" and any(x["parcels"].get("sale_date_format") for x in m["counties"])]
    assert others == []  # opt-in: no other market changes
