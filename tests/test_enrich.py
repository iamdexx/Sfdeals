import json
from pathlib import Path

import pytest

from sfdeals.enrich import dossier, guard, narrative

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = json.loads((ROOT / "sfdeals/enrich/dossier.schema.json").read_text())

OC = {"tag": "126-031-18", "cid": "126-031-18", "addr": "125 S STINSON ST", "zip": "92801", "county": "Orange County", "muni": "Anaheim",
      "owner": "FIELD, THOMAS ROSS", "mail": "11421 BOWLES AVE GARDEN GROVE", "mail_city": "", "mail_state": "CA", "mail_zip": "92841",
      "units": 1, "value": 50357, "mkt": 50357, "sale_date": "", "score": 90,
      "why": ["absentee", "open city code enforcement case", "tax defaulted 5+ years, on the Treasurer's power to sell notice"],
      "signals": {"code": [{"sig": "code", "weight": 25, "label": "open city code enforcement case", "case": "COD2026-11547", "status": "Received", "opened": 1796601600000}],
                  "taxsale": [{"sig": "taxsale", "weight": 45, "label": "tax defaulted 5+ years, on the Treasurer's power to sell notice", "owed": 27250.6, "as_of": "2026-06-30",
                               "link": "https://www.octreasurer.gov/x.pdf"}]}, "as_of": "2026-12-11", "tags": []}
NONAME = {**OC, "owner": "", "mail": "", "mail_state": ""}


def validate(obj, schema):
    """Small structural validator (required keys + types) so tests need no extra dependency."""
    t = schema.get("type")
    types = {"object": dict, "array": list, "string": str, "number": (int, float), "integer": int, "boolean": bool, "null": type(None)}
    if t:
        ok = any(isinstance(obj, types[x]) and not (x in ("number", "integer") and isinstance(obj, bool)) for x in ([t] if isinstance(t, str) else t))
        assert ok, (obj, t)
    if "enum" in schema:
        assert obj in schema["enum"], obj
    if isinstance(obj, dict):
        for k in schema.get("required", []):
            assert k in obj, k
        for k, s in schema.get("properties", {}).items():
            if k in obj:
                validate(obj[k], s)
    if isinstance(obj, list) and "items" in schema:
        for x in obj:
            validate(x, schema["items"])


def test_dossier_fields_and_breakdown_sum():
    d = dossier.build(OC, "orangeco_ca", today="2026-12-11", state="CA")
    assert d["owner"]["absentee"] and not d["owner"]["out_of_state"]
    assert {e["category"] for e in d["signals"]} == {"code", "tax_sale"}
    assert d["latest_signal_date"] == "2026-12-07" and d["equity"]["public_claims"] == 27250.6
    assert sum(p["points"] for p in d["score"]["breakdown"]) == 90
    assert d["possible_deceased_owner"] is None


def test_breakdown_never_invents_points():
    d = dossier.build({**OC, "score": 100}, "orangeco_ca", state="CA")
    assert d["score"]["breakdown"][-1] == {"label": "other scorer components (e.g. citation count)", "points": 10, "unattributed": True}


def test_template_narrative_passes_guard_and_has_no_promises():
    d = dossier.build(OC, "orangeco_ca", today="2026-12-11", state="CA")
    n = narrative.generate(d)
    assert n["provider"] == "template" and n["guard"] == "pass"
    assert "Thomas Field" in n["opener"] and "$27,251 owed" in n["why_now"]
    for k in ("why_this_lead", "why_now", "opener"):
        assert not guard.check(n[k], d)


def test_no_owner_name_goes_mail_first():
    d = dossier.build(NONAME, "losangel_ca", state="CA")
    assert narrative.generate(d)["opener"].startswith("Owner name not published")


def test_unordered_name_is_not_guessed():
    d = dossier.build({**OC, "owner": "TREGO DENNIS-KYUNG S"}, "ventura_ca", state="CA")
    assert "trying to reach the owner" in narrative.generate(d)["opener"]


def test_deceased_slot_is_mail_first_and_unconfirmed():
    d = dossier.build(OC, "orangeco_ca", state="CA", deceased={"obit_name": "Thomas R Field", "obit_city": "Anaheim", "died": "2026-11-30", "source": "test", "match_basis": "surname FIELD", "confidence": "medium"})
    n = narrative.generate(d)
    assert n["opener"].startswith("Mail first") and "unconfirmed" in n["why_now"]


@pytest.mark.parametrize("text", ["We call back same day.", "We can close in 2 weeks.", "Guaranteed offer!", "Get cash in 7 days"])
def test_guard_blocks_promises(text):
    d = dossier.build(OC, "orangeco_ca", state="CA")
    assert any(p.startswith("banned") for p in guard.check(text, d))


def test_guard_blocks_invented_facts():
    d = dossier.build(OC, "orangeco_ca", state="CA")
    assert guard.check("Owes $99,999 since 2011.", d)
    assert guard.check("Owner JOHNSON is behind.", d)
    assert not guard.check("Owes $27,251; case COD2026-11547.", d)


def test_llm_off_by_default_and_falls_back_on_invented_facts():
    assert narrative.provider({}).name == "template"
    assert narrative.provider({"SFD_NARRATIVE_PROVIDER": "llm"}).name == "template"  # no key -> stays off
    d = dossier.build(OC, "orangeco_ca", state="CA")
    fake = lambda body: {"choices": [{"message": {"content": json.dumps({"why_this_lead": "Owes $1,000,000.", "why_now": "x", "opener": "We close in 2 weeks."})}}]}  # noqa: E731
    n = narrative.generate(d, narrative.LLMProvider("k", "http://invalid", "m", transport=fake))
    assert n["provider"] == "template"
    good = lambda body: {"choices": [{"message": {"content": json.dumps({"why_this_lead": "Absentee owner with $27,251 owed.", "why_now": "Code case opened 2026-12-07.", "opener": "Hi, do you still own 125 S STINSON ST?"})}}]}  # noqa: E731
    assert narrative.generate(d, narrative.LLMProvider("k", "http://invalid", "m", transport=good))["provider"] == "llm"


def test_shard_rule_matches_js():
    assert dossier.shard("126-031-18") == "%02x" % (sum(map(ord, "126-031-18")) % 16)


def test_run_writes_index_and_shards(tmp_path, monkeypatch):
    from sfdeals import util
    monkeypatch.setattr(util, "DATA", tmp_path)
    (tmp_path / "orangeco_ca").mkdir()
    (tmp_path / "orangeco_ca/leads.json").write_text(json.dumps({"as_of": "2026-12-11", "updated": "2026-12-11T00:00:00Z", "leads": [OC, {**NONAME, "tag": "x1"}]}))
    assert dossier.run("orangeco_ca") == "2 dossiers"
    idx = json.loads((tmp_path / "orangeco_ca/dossiers/index.json").read_text())
    assert idx["count"] == 2 and idx["schema_version"] == dossier.SCHEMA_VERSION and len(idx["files"]) == 16
    sh = json.loads((tmp_path / "orangeco_ca/dossiers" / (dossier.shard(OC["tag"]) + ".json")).read_text())
    validate(sh[OC["tag"]], SCHEMA)


@pytest.mark.parametrize("market", ["orangeco_ca", "losangel_ca", "ventura_ca", "sf"])
def test_real_market_dossiers_validate_and_pass_guard(market):
    f = ROOT / "data" / market / "leads.json"
    if not f.exists():
        pytest.skip("no data")
    d = json.loads(f.read_text())
    tw, state = dossier.tag_weights_for(market)
    for lead in d["leads"][:400]:
        x = dossier.build(lead, market, today=d.get("as_of"), tag_weights=tw, state=state or "SD")
        x["narrative"] = narrative.generate(x)  # raises if the template ever fails the guard
        validate(dossier.compact(x), SCHEMA)
        assert sum(p["points"] for p in x["score"]["breakdown"]) == lead["score"]


OBIT_FIXTURE = ROOT / "tests/fixtures/obit_matches_ventura_sample.json"  # two real records (high + medium) from sfdeals.metro.score output


def test_obit_matches_fixture_maps_onto_dossier_slot():
    doc = json.loads(OBIT_FIXTURE.read_text())
    slots = dossier.deceased_slots(doc)
    assert set(slots) == {m["tag"] for m in doc["matches"]} and {s["confidence"] for s in slots.values()} == {"high", "medium"}
    hi = slots["090010109"]
    assert hi["obit_name"] == "Joaquin Gonzales Castor" and hi["obit_city"] == "Ventura" and hi["died"] == "2026-11-04"
    assert hi["source_url"].startswith("https://www.echovita.com/") and "surname CASTOR" in hi["match_basis"] and hi["score"] == 115
    assert dossier.deceased_slots({}) == {} and dossier.deceased_slots(None) == {}
    assert dossier.deceased_slots({"matches": [{"tag": "t", "confidence": "low", "obit_name": "X"}]}) == {}


@pytest.mark.parametrize("tag,conf", [("090010109", "high"), ("070005221", "medium")])
def test_dossier_from_real_obit_matches_file(tmp_path, monkeypatch, tag, conf):
    """data/<market>/obit_matches.json (the obituary branch's format) -> dossier slot -> unconfirmed, letter-only narrative."""
    from sfdeals import util
    monkeypatch.setattr(util, "DATA", tmp_path)
    (tmp_path / "ventura_ca").mkdir()
    (tmp_path / "ventura_ca/obit_matches.json").write_text(OBIT_FIXTURE.read_text())
    lead = {**OC, "tag": tag, "cid": tag, "owner": "CASTOR JOAQUIN G-MARIA ET AL", "county": "Ventura County", "muni": "Ventura"}
    other = {**OC, "tag": "no-match", "cid": "no-match"}
    (tmp_path / "ventura_ca/leads.json").write_text(json.dumps({"as_of": "2026-12-11", "updated": "2026-12-11T00:00:00Z", "leads": [lead, other]}))
    assert dossier.run("ventura_ca") == "2 dossiers"
    shards = {}
    for t in (tag, "no-match"):
        shards.update(json.loads((tmp_path / "ventura_ca/dossiers" / (dossier.shard(t) + ".json")).read_text()))
    d = shards[tag]
    validate(d, SCHEMA)
    pdo = d["possible_deceased_owner"]
    assert pdo["confidence"] == conf and pdo["died"] and pdo["obit_name"] and pdo["source_url"] and pdo["match_basis"]
    n = d["narrative"]
    assert n["guard"] == "pass" and "unconfirmed" in n["why_now"] and pdo["obit_name"] in n["why_now"] and pdo["died"] in n["why_now"]
    assert n["opener"].startswith("Mail first, no call") and "unconfirmed" in n["why_now"]
    assert shards["no-match"]["possible_deceased_owner"] is None and not shards["no-match"]["narrative"]["opener"].startswith("Mail first")
