"""fix-future-sale-dates: sale, deed and buyer dates later than today + 1 day (UTC) or before 1900 are empty and never count."""
import datetime as dt
import json

import pytest

from sfdeals import status, util
from sfdeals.metro import parcels, score
from sfdeals.metro.dates import parse_date
from sfdeals.metro.rank import last_signal_ms

TODAY = dt.datetime.now(dt.timezone.utc).date()


def d(n):
    return (TODAY + dt.timedelta(days=n)).isoformat()


@pytest.mark.parametrize("raw", ["2202-11-20", "12/31/2099", 7_900_000_000_000, "1899-12-31", "0001-01-01"])
def test_future_and_pre_1900_dates_are_empty(raw):
    assert parcels.sale_date(raw) == ""


def test_cap_is_today_plus_one_day():
    assert parcels.sale_date(d(0)) == d(0)
    assert parcels.sale_date(d(1)) == d(1)
    assert parcels.sale_date(d(2)) == ""


def test_existing_formats_unchanged():
    assert parcels.sale_date("03/01/2013") == "2013-03-01" and parcels.sale_date(1678147200000) == "2023-03-07"
    assert parcels.sale_date(None) == "" and parcels.sale_date("2013-03-01T10:00:00") == "2013-03-01"


def test_future_rejections_are_counted_per_market_run():
    parcels.reset_future_rejected()
    assert parcels.FUTURE_REJECTED == 0
    parcels.sale_date("2202-11-20"); parcels.sale_date("1899-12-31"); parcels.sale_date(d(0))
    assert parcels.FUTURE_REJECTED == 1  # only the future one; pre-1900 is not a future date
    parcels.reset_future_rejected()
    assert parcels.FUTURE_REJECTED == 0


def _p(owner, date, price=100000):
    return {"owner": owner, "sale_date": date, "sale_price": price, "mail": "1 MAIN ST", "mail_city": "Detroit", "mail_state": "MI"}


def test_cash_buyers_skips_future_rows_set_another_way():
    parcels.reset_future_rejected()
    ps = [_p("A CAPITAL LLC", d(-10)), _p("A CAPITAL LLC", d(-40)), _p("A CAPITAL LLC", "2202-11-20"),
          _p("B HOLDINGS LLC", "2202-11-20"), _p("B HOLDINGS LLC", "2199-01-01"), _p("C LLC", "1850-01-01"), _p("C LLC", "1850-02-01")]
    b = score.cash_buyers(ps)
    assert b == [{"name": "A CAPITAL LLC", "buys": 2, "typical": 100000, "last": d(-10), "mail": "1 MAIN ST, Detroit MI"}]
    assert parcels.FUTURE_REJECTED == 3


def test_signal_dates_are_not_capped():
    future = d(30)
    assert parse_date(future) == future  # a sheriff sale or auction date stays as written
    import time
    assert last_signal_ms([[{"sale_date": future}]], int(time.time() * 1000)) > 0


def test_coverage_gets_future_dates_rejected_and_status_keeps_it(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("a")
    parcels.reset_future_rejected()
    (tmp_path / "a").mkdir()
    (tmp_path / "a" / "leads.json").write_text(json.dumps({"updated": "2026-12-11T05:00:00Z", "hot": 3, "count": 9}))
    score.write_future_dates_rejected()
    assert json.loads((tmp_path / "a" / "coverage.json").read_text())["future_dates_rejected"] == 0
    parcels.sale_date("2202-11-20")
    score.write_future_dates_rejected()
    monkeypatch.setattr(status, "DATA", tmp_path)
    status.main()
    c = json.loads((tmp_path / "a" / "coverage.json").read_text())
    assert c["future_dates_rejected"] == 1 and c["market"] == "a" and c["status"] == "ok"
    util.set_market("sf")
