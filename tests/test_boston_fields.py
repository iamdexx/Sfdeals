import json
from pathlib import Path

CFG = Path(__file__).resolve().parent.parent / "sfdeals" / "metro" / "configs" / "boston_ma.json"


def test_suffolk_assessing_fields_are_lowercase():
    """The FY26 Boston assessing layer returns lower-case attribute names; an upper-case map key silently yields
    one row (every tag None), which is how Suffolk collapsed to 1 parcel and tripped the derived-rule guard."""
    c = [x for x in json.loads(CFG.read_text())["counties"] if x["name"] == "Suffolk County"][0]
    p = c["parcels"]
    names = []
    for v in p["map"].values():
        names += v if isinstance(v, list) else [v]
    names += p["extra"]
    assert all(n == n.lower() for n in names), names
    for r in c["derived"]:
        assert r["field"] in p["extra"], r
