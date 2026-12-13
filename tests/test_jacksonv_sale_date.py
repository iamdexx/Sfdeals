"""cash-buyer S1 Change 2 config: jacksonv_fl builds sale_date from SALESLYY/SALESLMM/SALESLDD; CAMA_VAL stays the price."""
from sfdeals.metro import metros


def test_jacksonville_config_opts_in_and_keeps_cama_val():
    ps = [c["parcels"] for c in metros.METROS["jacksonv_fl"]["counties"]]
    assert len(ps) == 1
    p = ps[0]
    assert p["sale_date_parts"] == {"year": "SALESLYY", "month": "SALESLMM", "day": "SALESLDD"}
    assert p["map"]["sale_price"] == "CAMA_VAL" and "sale_date" not in p["map"]
    assert "SALESLDD" in p["extra"]
    others = [k for k, m in metros.METROS.items() if k != "jacksonv_fl" and any(c["parcels"].get("sale_date_parts") for c in m["counties"])]
    assert others == []
