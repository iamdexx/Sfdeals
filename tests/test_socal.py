from sfdeals.metro import parcels, signals


def test_zip_state():
    assert parcels.zip_state("92801") == "CA" and parcels.zip_state("89121") == "NV"
    assert parcels.zip_state("80129") == "CO" and parcels.zip_state("") == "" and parcels.zip_state("ABCDE") == ""


def test_mail_tail_one_line_address():
    spec = {"mail_tail": True, "map": {"tag": "AssessmentNo", "addr": "SiteAddress", "mail": "MailAddress"}}
    away = parcels.row({"AssessmentNo": "034-202-22", "SiteAddress": "532 N JANSS WAY", "MailAddress": "163  CAHILL PARK DR  SAN JOSE 95126-4846"}, spec, "Orange County", "CA")
    assert away["mail_zip"] == "95126" and away["mail_state"] == "CA" and away["mail"] != away["addr"]
    home = parcels.row({"AssessmentNo": "034-495-03", "SiteAddress": "570 N DWYER DR", "MailAddress": "570 N DWYER DR  ANAHEIM 92801-5925"}, spec, "Orange County", "CA")
    assert home["mail"] == home["addr"]
    out = parcels.row({"AssessmentNo": "1", "SiteAddress": "1 A ST", "MailAddress": "9249 S BROADWAY  300 HIGHLANDS RANCH 80129-5693"}, spec, "Orange County", "CA")
    assert out["mail_state"] == "CO"


def test_dash332_tag_and_addr_only():
    s = {"name": "code", "weight": 25, "label": "x", "tag_fmt": "dash332", "addr_only": True, "map": {"tag": "parcel", "addr": "address"}}
    assert signals.row({"parcel": "3514301", "address": "912 N Topeka St"}, s)["tag"] == "035-143-01"
    assert signals.row({"parcel": "03504205", "address": ""}, s)["tag"] == "035-042-05"
    r = signals.row({"parcel": None, "address": "2142 Michelson Dr"}, {**s, "map": {"tag": None, "addr": "address"}})
    assert r["tag"] == "" and signals.keep(r, s)
