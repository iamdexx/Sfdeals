"""San Diego development-permit distress signals: CSV filters (regex, empty, before_today, year files) and config guarantees."""
import json
from pathlib import Path
from sfdeals.metro import signals

CFG = Path(__file__).resolve().parent.parent / "sfdeals" / "metro" / "configs" / "sandiego_ca.json"
H = "GIS_APN,GIS_ADDRESS,APPROVAL_ID,APPROVAL_TYPE,APPROVAL_STATUS,APPROVAL_SCOPE,APPROVAL_CREATE_DATE,APPROVAL_CLOSE_DATE,APPROVAL_EXPIRE_DATE,APPROVAL_PERMIT_HOLDER\n"


def cfg(source):
    return next(s for s in json.loads(CFG.read_text())["counties"][0]["signals"] if s.get("source") == source)


def rows(source, text, monkeypatch, years=None):
    seen = []
    def fake(url, timeout=0):
        seen.append(url)
        if "2025" in url:
            raise RuntimeError("404")  # an older year file not present is skipped
        return text
    import sfdeals.util as u
    monkeypatch.setattr(u, "fetch_text", fake)
    s = cfg(source)
    out = [signals.row(a, s) for a in signals.source_rows(s)]
    return [r for r in out if signals.keep(r, s)], seen


def test_year_template_expands_to_this_and_last_year():
    urls = signals.csv_urls(cfg("sd_dsd_approvals_fire"))
    assert len(urls) == 2 and all("{year}" not in u for u in urls) and urls[0] != urls[1]


def test_fire_damage_needs_building_permit_with_fire_scope_and_live_status(monkeypatch):
    t = H + "4676200700,\"6457 Acorn St, San Diego, CA 92115\",PMT-1,Building Permit,Issued,Repair fire damage to kitchen,2026-02-16,,2027-01-01,Jordan\n" \
            "1111111111,1 A St,PMT-2,Building Permit,Cancelled,Repair fire damage,2026-02-16,,,\n" \
            "2222222222,2 B St,PMT-3,Electrical Pmt,Issued,Repair fire damage,2026-02-16,,,\n" \
            "3333333333,3 C St,PMT-4,Building Permit,Issued,kitchen remodel,2026-02-16,,,\n"
    r, seen = rows("sd_dsd_approvals_fire", t, monkeypatch)
    assert [x["tag"] for x in r] == ["4676200700"] and r[0]["addr"].startswith("6457 ACORN")
    assert "holder" not in json.dumps(r).lower() and "Jordan" not in json.dumps(r)  # permit holder (a person) is never stored


def test_expired_permit_is_open_past_expiry_and_unfinished(monkeypatch):
    t = H + "1111111111,1 A St,P1,Building Permit,Issued,remodel,2024-01-01,,2025-06-01,x\n" \
            "2222222222,2 B St,P2,Building Permit,Issued,remodel,2024-01-01,2025-05-01,2025-06-01,x\n" \
            "3333333333,3 C St,P3,Building Permit,Issued,remodel,2024-01-01,,2099-01-01,x\n" \
            "4444444444,4 D St,P4,Building Permit,Issued,remodel,2024-01-01,,,x\n" \
            "5555555555,5 E St,P5,Building Permit,Closed,remodel,2024-01-01,,2025-06-01,x\n"
    r, _ = rows("sd_dsd_approvals_expired", t, monkeypatch)
    assert [x["tag"] for x in r] == ["1111111111"]  # closed, future-expiry, no-expiry and closed-status rows are not abandoned projects


def test_config_weights_and_flags():
    f, d, e = cfg("sd_dsd_approvals_fire"), cfg("sd_dsd_approvals_demo"), cfg("sd_dsd_approvals_expired")
    assert f["weight"] == 25 and not f.get("tag_only")  # fire damage is a real distress signal
    assert d["tag_only"] and e["tag_only"] and all(s["optional"] for s in (f, d, e))
    for s in (f, d, e):
        assert not any(v and "PERMIT_HOLDER" in str(v) for v in s["map"].values())
