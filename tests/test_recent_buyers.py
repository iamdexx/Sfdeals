"""cash-buyer S2a: recent_buyers.json for markets with a date but no public price (houston_tx, austin_tx)."""
import datetime as dt
import json

from sfdeals.metro import metros, score

T = dt.date.today()


def ago(days):
    return (T - dt.timedelta(days=days)).isoformat()


def p(owner, days, price=None):
    return {"owner": owner, "sale_date": ago(days) if isinstance(days, int) else days, "sale_price": price,
            "mail": "1 MAIN ST", "mail_city": "Houston", "mail_state": "TX"}


def test_entity_date_only_list():
    ps = [p("ALPHA LLC", 10), p("ALPHA LLC", 100), p("BETA INC", 20),
          p("GAMMA LP", 5), p("GAMMA LP", 30 * 20),
          p("FIRST BANK", 5), p("FIRST BANK", 6), p("DELTA BUILDERS LLC", 5), p("DELTA BUILDERS LLC", 6),
          p("JOHN SMITH", 5), p("JOHN SMITH", 6),
          p("ZETA LLC", 30), p("ZETA LLC", "2202-11-20"),
          p("ALPHA LLC", 20, price=0)]
    r = score.recent_entity_buyers(ps, {"name": "Houston, TX"})
    assert r["label"] == "Recent entity buyers (price not public)" and r["basis"] == "owner-change date" and r["window_months"] == 18
    assert r["buyers"] == [{"name": "ALPHA LLC", "buys": 3, "last": ago(10), "mail": "1 MAIN ST, Houston TX"}]
    assert score.cash_buyers(ps) == []  # no price: nothing leaks into the price list


def test_label_rule_no_cash_wording():
    r = score.recent_entity_buyers([], {})
    assert "cash" not in json.dumps(r).lower()
    keys = set()
    for b in score.recent_entity_buyers([p("A LLC", 1), p("A LLC", 2)], {})["buyers"]:
        keys |= set(b)
    assert keys == {"name", "buys", "last", "mail"}  # no typical, total or price


def test_only_houston_and_austin_opt_in():
    on = sorted(k for k, m in metros.METROS.items() if any(c["parcels"].get("buyers_mode") == "entity_date_only" for c in m["counties"]))
    assert on == ["austin_tx", "houston_tx"]
