"""Buyer lists group entity names that differ only by punctuation, case or spacing."""
import datetime as dt

from sfdeals.metro import score

RECENT = (dt.date.today() - dt.timedelta(days=30)).isoformat()


def p(owner, price=100000, mail="1 MAIN ST"):
    return {"owner": owner, "sale_date": RECENT, "sale_price": price, "mail": mail, "mail_city": "Baltimore", "mail_state": "MD"}


def test_key_normalizes():
    assert score.buyer_key("AAIA RML, LLC") == score.buyer_key("AAIA RML LLC") == "AAIA RML LLC"
    assert score.buyer_key("jrj legacy  management ohio llc") == "JRJ LEGACY MANAGEMENT OHIO LLC"
    assert score.buyer_key("VIVA16 LLC") != score.buyer_key("VIVA 16 LLC")  # a real space is kept


def test_cash_buyers_merge_punctuation_variants_and_show_most_frequent_spelling():
    ps = [p("AAIA RML, LLC")] * 3 + [p("AAIA RML LLC", mail="2 OAK ST")] * 2 + [p("OTHER LLC")] * 2
    b = score.cash_buyers(ps)
    assert [(x["name"], x["buys"]) for x in b] == [("AAIA RML, LLC", 5), ("OTHER LLC", 2)]
    assert b[0]["mail"] == "1 MAIN ST, Baltimore MD"


def test_cash_buyers_merge_can_reach_min_buys():
    b = score.cash_buyers([p("SOLO, LLC"), p("SOLO LLC")])
    assert [(x["name"], x["buys"]) for x in b] == [("SOLO LLC", 2)]  # tie on frequency: spelling that sorts first


def test_recent_entity_buyers_merge_variants():
    ps = [p("HDZ - INTERIORS LLC"), p("HDZ - INTERIORS LLC"), p("HDZ INTERIORS LLC"), p("PERSON NAME")]
    r = score.recent_entity_buyers(ps, {})
    assert [(x["name"], x["buys"]) for x in r["buyers"]] == [("HDZ - INTERIORS LLC", 3)]


def test_key_deletes_straight_and_curly_apostrophes():
    assert score.buyer_key("SCHNEIDER'S PROPERTIES LLC") == score.buyer_key("SCHNEIDERS PROPERTIES LLC") == "SCHNEIDERS PROPERTIES LLC"
    assert score.buyer_key("SCHNEIDER\u2019S PROPERTIES LLC") == "SCHNEIDERS PROPERTIES LLC"
    assert score.buyer_key("o'brien \u2019 holdings, llc") == "OBRIEN HOLDINGS LLC"


def test_cash_buyers_merge_apostrophe_variants():
    b = score.cash_buyers([p("SCHNEIDERS PROPERTIES LLC")] * 7 + [p("SCHNEIDER'S PROPERTIES LLC")] * 3)
    assert [(x["name"], x["buys"]) for x in b] == [("SCHNEIDERS PROPERTIES LLC", 10)]
