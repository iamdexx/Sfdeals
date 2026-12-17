"""East Texas (longview_tx): Gregg, Upshur and Harrison CAD layers (BIS hosted), Rusk CAD (P&A hosted), City of Longview liens.
Estate owners are read off the owner name with a regex rule (derived "match"/"not_match")."""
import json
from pathlib import Path

from sfdeals.metro import score

CFG = json.loads((Path(__file__).resolve().parent.parent / "sfdeals/metro/configs/longview_tx.json").read_text())
CO = {c["name"]: c for c in CFG["counties"]}


def _rule(county, name):
    return next(r for r in CO[county]["derived"] if r["name"] == name)


def test_counties_and_no_smith_yet():
    assert list(CO) == ["Gregg County", "Upshur County", "Harrison County", "Rusk County"]
    assert "Smith County (Tyler) is not loaded yet" in CFG["ui"]["prefc"]


def test_tags_cannot_collide_across_counties():
    # Gregg keeps the numeric CAD prop_id (the Longview lien layers key on it); Upshur and Harrison prop_ids are also
    # numeric, so they use the CAD geo_id instead, and Rusk uses its dashed account number
    assert CO["Gregg County"]["parcels"]["map"]["tag"] == "prop_id_text"
    for c in ("Upshur County", "Harrison County"):
        p = CO[c]["parcels"]
        assert p["map"]["tag"] == "geo_id" and "geo_id IS NOT NULL" in p["where"]
    assert CO["Rusk County"]["parcels"]["map"]["tag"] == "DBO.Accounts.Account"


def test_backfill_keeps_the_residential_filter():
    for c in CO.values():
        p = c["parcels"]
        assert p["res_where"] and p["where"].startswith(p["res_where"])


def test_longview_liens_are_hot_signals_keyed_by_gregg_prop_id():
    s = {x["name"]: x for x in CO["Gregg County"]["signals"]}
    assert set(s) == {"lien", "abatement_lien"}
    for x in s.values():
        assert not x.get("tag_only") and x["weight"] >= 25
        assert x["map"]["tag"] == "PROP_ID" and "COUNTY = 'GREGG'" in x["where"]
        assert x["url"].startswith("https://services2.arcgis.com/L4ywDaHbEfVZyfpl/")
    for c in ("Upshur County", "Harrison County", "Rusk County"):
        assert CO[c]["signals"] == []


def _hits(county, owner):
    p = {"x": {"file_as_name": owner, "DBO.Accounts.Owner_Name": owner}}
    return set(score.derived(p, CO[county]["derived"], 0))


def test_estate_rule_reads_cad_owner_names():
    assert _hits("Gregg County", "PAYNE GEORGE DOUGLAS EST") == {"estate"}
    assert _hits("Upshur County", "ESTATE OF HAROLD M DEWITT") == {"estate"}
    assert _hits("Harrison County", "SHAW LUCY CAROLINE EST                  ") == {"estate"}
    assert _hits("Rusk County", "SMITH ARCHIE WILLIE EST") == {"estate"}
    assert _hits("Gregg County", "SMEAD HEIRS") == {"estate"}
    assert _hits("Upshur County", "WILLIAMS ANGIE M LIFE ESTATE") == {"life_estate"}


def test_estate_rule_skips_lookalikes():
    for owner in ("ESTRADA GERARDO & PATRICIA", "WESTERN MARKETING INC", "RUDD ESTATE LP", "SMEAD HEIRS LLC",
                  "COOPER PROPERTIES FAMILY ESTATE LLC SERIES-", "RAINWATER ESTATE TRUST", "ACME REAL ESTATE",
                  "LILLY EARNEST", "PINE ESTATES HOA"):
        assert _hits("Gregg County", owner) == set(), owner


def test_derived_contains_and_in_rules_unchanged():
    rules = [{"name": "a", "weight": 1, "label": "a", "field": "f", "contains": "ESTATE OF"},
             {"name": "b", "weight": 1, "label": "b", "field": "f", "in": ["Poor"]}]
    assert set(score.derived({"x": {"f": "ESTATE OF JOHN"}}, rules, 0)) == {"a"}
    assert set(score.derived({"x": {"f": "poor"}}, rules, 0)) == {"b"}


def test_no_auth_or_secrets_in_config():
    blob = json.dumps(CFG).lower()
    for w in ("token", "password", "apikey", "api_key"):
        assert w not in blob
