import json
import pytest
from sfdeals import site

LEADS = [
    {"addr": "2420 S 2ND AVE", "mail": "2115 S 4TH AVE", "muni": "Phoenix", "units": 1, "why": ["tax delinquent $1"], "score": 90},
    {"addr": "77 MAIN ST", "muni": "Phoenix", "units": "2", "why": ["tax delinquent $2"], "score": 80},
    {"addr": "15 ELM DR", "muni": "Phoenix", "units": None, "why": ["tax delinquent $3"], "score": 70},
    {"addr": "9 OAK LN", "muni": "Tempe", "units": 1, "why": ["tax delinquent $4"], "score": 60},
]


def test_aggregate_has_no_addresses_and_folds_small_areas():
    out = site.aggregate_html(LEADS)
    for l in LEADS:
        assert l["addr"].title() not in out and l["addr"] not in out
    assert "Phoenix" in out and "Tempe" not in out and "Other areas" in out


def test_guard_catches_property_and_mailing_addresses(tmp_path):
    (tmp_path / "a.html").write_text("<td>2420 S 2nd Ave</td>")
    with pytest.raises(SystemExit):
        site.assert_no_addresses(tmp_path, LEADS)
    (tmp_path / "a.html").write_text("<p>mail to 2115 S 4th Avenue</p>")
    with pytest.raises(SystemExit):
        site.assert_no_addresses(tmp_path, LEADS)


def test_guard_passes_clean_output(tmp_path):
    (tmp_path / "a.html").write_text("<td>Phoenix</td><td>3</td>")
    assert site.assert_no_addresses(tmp_path, LEADS) == 0


def test_describe_is_anonymous():
    assert site.describe(LEADS[1]) == "a two-family in Phoenix"
