"""Public pages must never show raw internal tokens: snake_case status keys, TODO, null/undefined/NaN, internal doc paths."""
import html
import json
import re
from pathlib import Path

from sfdeals import site

ROOT = Path(__file__).resolve().parent.parent
RAW = re.compile(r"\b[a-z0-9]+_[a-z0-9_]+\b|\bTODO\b|\bFIXME\b|\bundefined\b|\bnull\b|\bNaN\b|\bNone\b|docs/|\.md\b|\bparked\b|\{[A-Za-z_]+\}|\blorem\b|\bTBD\b|\b0 houses\b")


def visible_text(page):
    page = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", page)
    metas = " ".join(re.findall(r'<meta (?:name="description"|property="og:[a-z]+") content="([^"]*)"', page))
    title = " ".join(re.findall(r"<title>([^<]*)</title>", page))
    return html.unescape(re.sub(r"<[^>]+>", " ", page) + " " + metas + " " + title)


def test_labels_map_to_plain_text_and_never_leak_raw_keys():
    assert site.human("not_run") == "Not checked yet"
    assert site.human("tag_only") == ""
    assert site.human("some_new_status") == "Some new status"
    for x in (None, "", "None", "undefined", "NaN"):
        assert site.human(x) == ""


def test_sources_text_drops_internal_notes():
    out = site.clean_sources("Shelby County certified tax parcels (owner, mailing address). Distress layers parked, see docs/sources-memphis_tn.md.")
    assert out == "Shelby County certified tax parcels (owner, mailing address)."


def test_generated_pages_have_no_raw_tokens(tmp_path, monkeypatch):
    monkeypatch.setattr(site, "OUT", tmp_path / "site")
    n = site.build()
    site.finalize("https://sfdeals.vercel.app")
    assert n > 50
    bad = {}
    for f in (tmp_path / "site").rglob("*.html"):
        for m in RAW.findall(visible_text(f.read_text())):
            bad.setdefault(m, str(f.relative_to(tmp_path)))
    assert not bad, bad


def test_empty_metros_get_a_calm_noindex_page(tmp_path, monkeypatch):
    monkeypatch.setattr(site, "OUT", tmp_path / "site")
    site.build()
    for f in (tmp_path / "site" / "metros").glob("*/index.html"):
        t = f.read_text()
        if "still adding public distress records" in t:
            assert 'name="robots" content="noindex"' in t and "<table></table>" not in t


def test_static_shell_files_are_clean():
    for name in ("offline.html", "manifest.json"):
        txt = (ROOT / name).read_text()
        text = visible_text(txt) if name.endswith(".html") else " ".join(str(v) for v in json.loads(txt).values() if isinstance(v, str))
        assert not RAW.findall(text), (name, RAW.findall(text))
