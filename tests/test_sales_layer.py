"""cash-buyer S4: sales layer joined to parcels by tag (virginia_va Property_Sales)."""
import datetime as dt
import json

from sfdeals import util
from sfdeals.metro import metros, parcels, score

D1 = int(dt.datetime(2026, 3, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)
D2 = int(dt.datetime(2026, 6, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)
D0 = int(dt.datetime(2025, 9, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)


def parcel(tag, owner="ALPHA LLC"):
    return {"tag": tag, "owner": owner, "sale_date": "", "sale_price": None, "mail": "1 MAIN ST", "mail_city": "Virginia Beach", "mail_state": "VA"}


def test_join_keeps_leading_zeros_latest_sale_and_drops_unknown_gpin():
    ps = [parcel("00012345670000"), parcel("00099999990000")]
    sales = [{"GPIN": "00012345670000", "Sales_Date": D0, "Sale_Price": 150000},
             {"GPIN": "00012345670000", "Sales_Date": D2, "Sale_Price": 210000},
             {"GPIN": "00012345670000", "Sales_Date": D1, "Sale_Price": 180000},
             {"GPIN": "55555555555555", "Sales_Date": D2, "Sale_Price": 300000},
             {"GPIN": "12345670000", "Sales_Date": D2, "Sale_Price": 300000}]  # no leading zeros: a different string
    assert parcels.join_sales(ps, sales) == 1
    assert ps[0]["sale_date"] == "2026-06-01" and ps[0]["sale_price"] == 210000
    assert ps[1]["sale_date"] == "" and ps[1]["sale_price"] is None


def test_future_sale_rejected():
    ps = [parcel("A")]
    fut = int(dt.datetime(2202, 11, 20, tzinfo=dt.timezone.utc).timestamp() * 1000)
    parcels.join_sales(ps, [{"GPIN": "A", "Sales_Date": fut, "Sale_Price": 100000}])
    assert ps[0]["sale_date"] == ""


def test_cash_buyers_from_joined_parcels():
    ps = [parcel("A"), parcel("B"), parcel("C", "BETA INC"), parcel("D", "BETA INC"), parcel("E", "GAMMA LLC"), parcel("F", "GAMMA LLC")]
    sales = [{"GPIN": "A", "Sales_Date": D1, "Sale_Price": 150000}, {"GPIN": "B", "Sales_Date": D2, "Sale_Price": 170000},
             {"GPIN": "C", "Sales_Date": D1, "Sale_Price": 90000}, {"GPIN": "D", "Sales_Date": D2, "Sale_Price": 95000},
             {"GPIN": "E", "Sales_Date": D1, "Sale_Price": 5000}, {"GPIN": "F", "Sales_Date": D2, "Sale_Price": 5000}]
    parcels.join_sales(ps, sales)
    assert [(b["name"], b["buys"], b["typical"]) for b in score.cash_buyers(ps)] == [("ALPHA LLC", 2, 170000), ("BETA INC", 2, 95000)]


def test_sales_layer_error_is_nonblocking_and_keeps_previous_buyers(tmp_path, monkeypatch):
    monkeypatch.setattr(util, "DATA", tmp_path)
    util.set_market("v")
    (tmp_path / "v").mkdir()
    prev = [{"name": "OLD LLC", "buys": 2, "typical": 1, "last": "2026-01-01", "mail": ""}]
    (tmp_path / "v" / "buyers.json").write_text(json.dumps(prev))

    def boom(*a, **k):
        raise RuntimeError("timeout")
    monkeypatch.setattr(parcels, "arcgis", boom)
    cfg = {"counties": [{"sales_layer": {"url": "https://example.test/0", "where": "Sale_Price >= 10000"}}]}
    ps = [parcel("A")]
    parcels.join_sales_layers("v", cfg, ps)  # does not raise
    assert (tmp_path / "v" / "sales_layer_failed.json").exists() and ps[0]["sale_date"] == ""
    util.set_market("sf")


def test_only_virginia_beach_has_a_sales_layer():
    on = sorted(k for k, m in metros.METROS.items() if any(c.get("sales_layer") for c in m["counties"]))
    assert on == ["virginia_va"]
    sl = metros.METROS["virginia_va"]["counties"][0]["sales_layer"]
    assert "Land_USE_yes_or_no <> 'Yes'" in sl["where"] and "Sale_Price >= 10000" in sl["where"]
    assert sl["join"] == {"sales_field": "GPIN", "parcel_tag": "tag"}
