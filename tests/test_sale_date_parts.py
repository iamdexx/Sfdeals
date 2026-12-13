"""cash-buyer S1 Change 2: opt-in sale_date_parts (Jacksonville SALESLYY/SALESLMM/SALESLDD)."""
import datetime as dt

import pytest

from sfdeals.metro import parcels, score

P = {"year": "Y", "month": "M", "day": "D"}


@pytest.mark.parametrize("y,m,d,want", [(2026, 11, 23, "2026-11-23"), (2020, 1, 5, "2020-01-05"), ("2024", "2", "29", "2024-02-29"), (2024.0, 3.0, 1.0, "2024-03-01")])
def test_parts_build_a_date(y, m, d, want):
    assert parcels.sale_date_parts({"Y": y, "M": m, "D": d}, P) == want


@pytest.mark.parametrize("y,m,d", [(0, 0, 0), (0, 5, 5), (1800, 1, 1), (1880, 12, 29), (100, 1, 1), (26, 5, 1), (99, 5, 1)])
def test_placeholder_zero_and_two_digit_years_are_empty(y, m, d):
    assert parcels.sale_date_parts({"Y": y, "M": m, "D": d}, P) == ""


@pytest.mark.parametrize("a", [{"Y": 2023, "M": 0, "D": 5}, {"Y": 2023, "M": 13, "D": 5}, {"Y": 2023, "M": 2, "D": 30}, {"Y": 2023, "M": 4, "D": 32},
                               {"Y": 2023, "M": 4}, {"Y": None, "M": 4, "D": 1}, {"Y": "", "M": 4, "D": 1}, {"Y": "x", "M": 4, "D": 1}])
def test_missing_or_impossible_parts_are_empty(a):
    assert parcels.sale_date_parts(a, P) == ""


def test_future_parts_rejected():
    assert parcels.sale_date_parts({"Y": 2099, "M": 1, "D": 1}, P) == ""


def test_row_reads_parts_only_with_the_key_and_requests_the_fields():
    spec = {"map": {"tag": "T", "owner": "O", "sale_price": "CAMA_VAL"}, "extra": ["SALESLYY", "SALESLMM"]}
    a = {"T": "1", "O": "X LLC", "CAMA_VAL": 240000, "SALESLYY": 2025, "SALESLMM": 6, "SALESLDD": 9}
    assert parcels.row(a, spec, "Duval County", "FL")["sale_date"] == ""
    s2 = {**spec, "sale_date_parts": {"year": "SALESLYY", "month": "SALESLMM", "day": "SALESLDD"}}
    r = parcels.row(a, s2, "Duval County", "FL")
    assert r["sale_date"] == "2025-06-09" and r["sale_price"] == 240000
    assert "SALESLDD" in parcels.fields(s2).split(",") and "SALESLDD" not in parcels.fields(spec).split(",")


def test_cash_buyers_drop_nominal_100_deeds():
    t = dt.date.today() - dt.timedelta(days=30)
    spec = {"map": {"tag": "T", "owner": "O", "sale_price": "CAMA_VAL"}, "sale_date_parts": {"year": "Y", "month": "M", "day": "D"}}
    ps = [parcels.row({"T": str(i), "O": o, "CAMA_VAL": p, "Y": t.year, "M": t.month, "D": t.day}, spec, "Duval County", "FL")
          for i, (o, p) in enumerate([("DELTA LLC", 150000), ("DELTA LLC", 120000), ("EPSILON LLC", 100), ("EPSILON LLC", 100)])]
    assert [(b["name"], b["buys"], b["typical"]) for b in score.cash_buyers(ps)] == [("DELTA LLC", 2, 150000)]
