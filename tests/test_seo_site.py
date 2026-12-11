"""Acceptance tests for the programmatic SEO pages (sfdeals/seo): seller situation pages, investor metro pages,
sitemap, robots, 404, JSON-LD, privacy and compliance gates."""
import json
import re
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

import pytest

from sfdeals import site
from sfdeals.seo import aggregate, build, config, gate, investor, investor_gate, mdrender
from sfdeals.seo.profiles import METROS

BASE = "https://example.test"
ROOT = Path(site.__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.h1, self.title, self.meta, self.canonical, self.robots, self.ld = [], "", "", "", "", []
        self.links, self.summaries, self.lang, self.viewport, self.inputs = [], [], "", False, []
        self._t = None
        self._ld = False

    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == "html":
            self.lang = a.get("lang", "")
        if tag in ("h1", "title", "summary"):
            self._t = tag
            self._buf = ""
        if tag == "meta":
            if a.get("name") == "description":
                self.meta = a.get("content", "")
            if a.get("name") == "robots":
                self.robots = a.get("content", "")
            if a.get("name") == "viewport":
                self.viewport = True
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag == "script" and a.get("type") == "application/ld+json":
            self._ld = True
            self._ldbuf = ""
        if tag in ("input", "textarea"):
            self.inputs.append((a.get("name"), a.get("type"), a.get("value")))

    def handle_endtag(self, tag):
        if tag == self._t:
            {"h1": self.h1, "summary": self.summaries}.get(tag, []).append(self._buf.strip()) if tag != "title" else setattr(self, "title", self._buf.strip())
            self._t = None
        if tag == "script" and self._ld:
            self.ld.append(json.loads(self._ldbuf))
            self._ld = False

    def handle_data(self, d):
        if self._t:
            self._buf += d
        if self._ld:
            self._ldbuf += d


def parse(f):
    p = Page()
    p.feed(f.read_text())
    return p


@pytest.fixture(scope="module", autouse=True)
def _phase2():
    """Tests cover the full (phase 2) set; PUBLISH_PHASE in config.py is the shipping switch."""
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(config, "PUBLISH_PHASE", 2)
        yield


@pytest.fixture(scope="module")
def out(tmp_path_factory, _phase2):
    d = tmp_path_factory.mktemp("site")
    site.OUT = d
    site.build()
    site.finalize(BASE)
    return d


def seo_files(out):
    """(url path, file) for every page this generator owns."""
    pages, _ = build.make_pages()
    return [(p, out / (p["path"].strip("/") + "/index.html") if p["path"] != "/404.html" else out / "404.html") for p in pages]


def test_phase1_and_phase2_url_sets(monkeypatch):
    monkeypatch.setattr(config, "PUBLISH_PHASE", 1)
    p1, _ = build.make_pages(1)
    sell1 = {p["path"] for p in p1 if p["path"].startswith("/sell/")}
    assert len([p for p in p1 if p["kind"] == "spoke"]) == 12 and len([p for p in p1 if p["kind"] == "hub"]) == 5
    assert "/situations/" not in {p["path"] for p in p1} and "/sell/" in sell1
    p2, skipped = build.make_pages(2)
    kinds = [p["kind"] for p in p2]
    assert kinds.count("spoke") == 25 and kinds.count("hub") == 5 and kinds.count("guide") == 5 and kinds.count("index") == 1
    assert not [s for s in skipped if s[0].startswith("/sell/") or s[0].startswith("/situations")], skipped


def test_foreclosure_held_and_no_orange_county(out):
    assert not (out / "sell" / "sioux-falls-sd" / "foreclosure").exists()
    for _, f in seo_files(out):
        t = f.read_text().lower()
        assert "orange county" not in t and "/oc/" not in t and "pilot" not in t


def test_page_basics(out):
    for page, f in seo_files(out):
        p = parse(f)
        assert p.lang == "en" and p.viewport
        assert len(p.h1) == 1 if page["path"] != "/404.html" else True, page["path"]
        assert len(p.title) <= 60 and len(p.meta) <= 155, page["path"]
        if page.get("noindex"):
            assert "noindex" in p.robots
        else:
            assert "noindex" not in p.robots
            assert p.canonical == BASE + page["path"], page["path"]


def test_unique_titles_metas_h1s(out):
    seen = {"t": {}, "m": {}, "h": {}}
    for page, f in seo_files(out):
        p = parse(f)
        if page.get("noindex"):
            continue
        for k, v in (("t", p.title), ("m", p.meta), ("h", p.h1[0])):
            assert v not in seen[k], (page["path"], seen[k].get(v))
            seen[k][v] = page["path"]


def test_no_banned_or_unsafe_claims(out):
    for page, f in seo_files(out):
        html = f.read_text()
        vis = gate.visible_text(html)
        assert not gate.BANNED_RE.search(vis), (page["path"], gate.BANNED_RE.search(vis).group(0))
        assert not re.search(r"close in \d|fair cash offer|same[- ]day", vis, re.I)
        assert "{SITE}" not in html and "[[" not in html and "${" not in html


def test_no_street_addresses_regex(out):
    for page, f in seo_files(out):
        m = gate.ADDRESS_RE.search(gate.visible_text(f.read_text()))
        assert not m, (page["path"], m.group(0))
    # the regex itself catches the usual shapes
    for s in ("123 Main St", "4500 N 7th Ave", "2420 S 2ND AVE", "12 Oak Park Dr."):
        assert gate.ADDRESS_RE.search(s), s
    assert not gate.ADDRESS_RE.search("358 properties in St. Louis")


def test_no_lead_addresses_or_owner_names_in_output(out):
    n_addr, n_own = investor_gate.privacy_guard([{"path": p["path"], "html": f.read_text()} for p, f in seo_files(out)], ROOT, config.SEO_METROS)
    assert n_addr > 0 or not (ROOT / "data" / "sf" / "leads.json").exists()


def test_privacy_guard_fails_the_build(tmp_path):
    (tmp_path / "data" / "sf").mkdir(parents=True)
    (tmp_path / "data" / "sf" / "leads.json").write_text(json.dumps({"leads": [{"addr": "9999 SENTINEL RD", "owner": "ZZ SENTINEL, OWNERNAME"}]}))
    ok = {"path": "/x/", "html": "<p>Nothing here</p>"}
    investor_gate.privacy_guard([ok], tmp_path, ["sf"])
    for html in ("<p>Visit 9999 Sentinel Rd today</p>", "<p>Owner: zz sentinel ownername</p>", "<p>1234 Elm St</p>", '<script>{"owner": "x"}</script>'):
        with pytest.raises(investor_gate.PrivacyError):
            investor_gate.privacy_guard([{"path": "/x/", "html": html}], tmp_path, ["sf"])


def test_aggregates_contain_no_personal_fields_and_suppress_small_cells():
    leads = [{"addr": f"{i} ELM ST", "owner": f"OWNER {i}", "mail": "PO BOX 1", "tag": str(i), "cid": str(i), "zip": "57105", "units": 1, "muni": "X", "why": ["absentee", "tax delinquent $5"]} for i in range(30)]
    leads += [{"addr": "1 RARE RD", "owner": "SOLO", "zip": "57999", "units": 2, "why": ["absentee"]}]
    a = aggregate.from_leads({"as_of": "2026-12-11", "hot": 31, "count": 100, "leads": leads})
    blob = json.dumps(a)
    assert aggregate.forbidden_in(a) == []
    for needle in ("ELM", "OWNER", "SOLO", "RARE", "PO BOX", "57999"):
        assert needle not in blob
    assert ["57105", 30] in [list(r) for r in a["by_signal"]["absentee"]["zip"]]


def test_jsonld_valid_and_faq_matches_visible(out):
    for page, f in seo_files(out):
        p = parse(f)
        if page.get("noindex"):
            assert not p.ld
            continue
        assert len(p.ld) == 1 and p.ld[0]["@context"] == "https://schema.org"
        graph = p.ld[0]["@graph"]
        types = [n["@type"] if isinstance(n["@type"], str) else n["@type"][0] for n in graph]
        assert "LocalBusiness" in types and "WebPage" in types and "BreadcrumbList" in types, page["path"]
        raw = json.dumps(graph)
        assert "aggregateRating" not in raw and '"review"' not in raw and "Review" not in types
        assert BASE in raw and "{SITE}" not in raw
        crumb = next(n for n in graph if n["@type"] == "BreadcrumbList")
        assert crumb["itemListElement"][-1]["item"] == BASE + page["path"]
        faq = [n for n in graph if n["@type"] == "FAQPage"]
        if faq:
            assert [q["name"] for q in faq[0]["mainEntity"]] == p.summaries, page["path"]
        elif page["kind"] in ("spoke", "hub", "guide", "inv-hub", "inv-signal"):
            raise AssertionError("missing FAQPage " + page["path"])


def test_sitemap_and_robots(out):
    root = ET.parse(out / "sitemap.xml").getroot()
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [u.find("s:loc", ns).text for u in root.findall("s:url", ns)]
    assert len(locs) == len(set(locs)) and all(l.startswith(BASE) for l in locs)
    assert not any("/api/" in l or "privacy" in l or "404" in l for l in locs)
    for u in root.findall("s:url", ns):
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", u.find("s:lastmod", ns).text)
    pages, _ = build.make_pages()
    for p in pages:
        if not p.get("noindex"):
            assert BASE + p["path"] in locs, p["path"]
        else:
            assert BASE + p["path"] not in locs
    lm = {u.find("s:loc", ns).text: u.find("s:lastmod", ns).text for u in root.findall("s:url", ns)}
    assert lm[BASE + "/sell/sioux-falls-sd/code-violations/"] == config.CONTENT_DATE
    robots = (out / "robots.txt").read_text()
    assert "Disallow: /api/" in robots and f"Sitemap: {BASE}/sitemap.xml" in robots
    assert (out / "404.html").exists()


def test_internal_links_resolve_and_no_orphans(out):
    built = set()
    for f in out.rglob("index.html"):
        built.add("/" + str(f.parent.relative_to(out)).strip(".") + "/" if f.parent != out else "/")
    built = {b.replace("//", "/") for b in built}
    linked = set()
    for page, f in seo_files(out):
        for href in parse(f).links:
            if href.startswith("/") and not href.startswith(("/api/", "/assets/")):
                target = href.split("#")[0].split("?")[0]
                assert target in built, (page["path"], href)
                linked.add(target)
            elif href.startswith("http"):
                assert not href.startswith(BASE.replace("https", "http"))
    for page, f in seo_files(out):
        if page["kind"] in ("spoke", "hub", "guide", "inv-signal", "inv-hub") and not page.get("noindex"):
            assert page["path"] in linked, "orphan " + page["path"]
    # homepage and metros index link to the seller pages
    home = parse(out / "index.html").links
    assert "/sell/" in home and all(f"/sell/{METROS[k]['slug']}/" in home for k in config.SEO_METROS)


def test_seller_form_fields_and_inbound_function(out):
    for page, f in seo_files(out):
        if page["kind"] not in ("spoke", "hub"):
            continue
        names = {n for n, _, _ in parse(f).inputs}
        assert {"market", "src_metro", "src_situation", "src_path", "address", "phone", "consent", "website", "situation"} <= names, page["path"]
        vals = {n: v for n, _, v in parse(f).inputs if n and n.startswith("src_")}
        assert vals["src_path"] == page["path"] and vals["src_metro"] == METROS[page["metro"]]["slug"]
    js = (ROOT / "sfdeals/pages_functions/api/inbound.js").read_text()
    assert "src_situation" in js and "src_metro" in js and "src_path" in js


def test_reviewed_copy_used_verbatim_for_phase1():
    pages, _ = build.make_pages()
    from_copy = [p for p in pages if p.get("copy")]
    assert len(from_copy) == 12
    for p in from_copy:
        text = (build.CONTENT / p["copy"]).read_text()
        meta, _ = mdrender.front_matter(text)
        assert p["h1"] == meta["h1"] and p["meta"] == meta["meta_description"] and p["title"].startswith(meta["title"])
    # open items from the copy team stay visible to the reviewer, not to visitors
    html = (build.CONTENT / "sioux-falls-sd--inherited-house.md").read_text()
    out_html = mdrender.render(html)[1]
    assert "<!-- OFFICIAL URL NEEDED" in out_html and "[FILL: licensing and disclosure lines" in out_html


def test_placeholders_centralized_and_canonical_switches(monkeypatch, tmp_path):
    assert config.placeholders_left() == ["BRAND", "DOMAIN", "CONTACT_EMAIL"]
    monkeypatch.setattr(site, "OUT", tmp_path)
    monkeypatch.setattr(config, "BRAND", "Acme Homes")
    monkeypatch.setattr(config, "DOMAIN", "acme.example")
    monkeypatch.setattr(config, "CONTACT_EMAIL", "hello@acme.example")
    site.build()
    site.finalize("https://deals-site.pages.dev")          # the deploy URL no longer wins once DOMAIN is set
    f = tmp_path / "sell" / "sioux-falls-sd" / "code-violations" / "index.html"
    p = parse(f)
    assert p.canonical == "https://acme.example/sell/sioux-falls-sd/code-violations/"
    assert "[BRAND]" not in f.read_text() and "Acme Homes" in f.read_text()
    assert "mailto:hello@acme.example" in f.read_text()
    assert "https://acme.example/sell/" in (tmp_path / "sitemap.xml").read_text()
    assert "deals-site.pages.dev" not in (tmp_path / "robots.txt").read_text()


def test_gate_failures():
    base = {"title": "t", "meta": "m", "text": "word " * 600, "html": "<p>Not legal, tax or financial advice</p>"}
    assert gate.check_page(base, 450) == []
    assert any("thin" in b for b in gate.check_page({**base, "text": "few words"}, 450))
    assert any("banned" in b for b in gate.check_page({**base, "html": base["html"] + "<p>We close in 7 days</p>"}, 450))
    assert any("banned" in b for b in gate.check_page({**base, "html": base["html"] + "<p>same day callback</p>"}, 450))
    assert any("address" in b for b in gate.check_page({**base, "html": base["html"] + "<p>421 Elm Street</p>"}, 450))
    assert any("placeholder" in b for b in gate.check_page({**base, "html": base["html"] + "[[X]]"}, 450))
    assert any("title" in b for b in gate.check_page({**base, "title": "x" * 61}, 450))
    assert any("disclaimer" in b for b in gate.check_page({**base, "html": "<p>hi</p>"}, 450))
    assert any("review" in b for b in gate.check_page({**base, "review_required": True}, 450))
    # the licensing FILL line is the only allowed placeholder
    ok = base["html"] + "[FILL: licensing and disclosure lines required for X.]"
    assert gate.check_page({**base, "html": ok}, 450) == []


def test_foreclosure_pages_need_review_and_flag(monkeypatch):
    monkeypatch.setattr(config, "PUBLISH_FORECLOSURE_PAGES", True)
    pages, skipped = build.make_pages(2)
    assert not [p for p in pages if p.get("situation") == "foreclosure"]       # no reviewed copy, no reviewer: gate skips them
    assert any("foreclosure" in s[0] for s in skipped)


# ---- investor pages -------------------------------------------------------------------------------------------------
def inv_pages():
    pages, _ = build.make_pages()
    return [p for p in pages if p["kind"].startswith("inv-")]


def test_investor_url_set_and_phase1_counts():
    pages = inv_pages()
    kinds = [p["kind"] for p in pages]
    assert kinds.count("inv-hub") == 5 and kinds.count("inv-index") == 1
    assert 20 <= kinds.count("inv-signal") <= 23
    paths = {p["path"] for p in pages}
    assert "/metros/" in paths and "/metros/charlotte-nc/absentee/" in paths and "/metros/phoenix-az/tax-lien-unsold/" in paths
    assert not any("orange" in p for p in paths)


def test_investor_rows_suppressed_and_no_dollar_amounts_outside_plan_card(out):
    for p in inv_pages():
        html = (out / (p["path"].strip("/") + "/index.html")).read_text()
        if p["kind"] != "inv-index":
            for cell in re.findall(r"<td>(\d[\d,]*)</td>", html):
                assert int(cell.replace(",", "")) >= aggregate.K, p["path"]
        assert not investor_gate.DOLLAR.search(investor_gate.PLAN_SECTION.sub("", html)), p["path"]
        for k in aggregate.FORBIDDEN_KEYS:
            assert f'"{k}"' not in html or k in ("email",), (p["path"], k)


def test_small_signal_pages_are_noindex_and_out_of_sitemap(monkeypatch, tmp_path):
    a = aggregate.from_leads({"as_of": "2026-12-11", "updated": "2026-12-11T00:00:00Z", "hot": 40, "count": 90,
                              "leads": [{"zip": "63118", "units": 1, "muni": "St. Louis", "why": ["absentee"]}] * 20 + [{"zip": "63118", "units": 2, "muni": "St. Louis", "why": ["absentee", "vacant building since 2020"]}] * 12})
    assert a["by_signal"]["vacant"]["n"] == 12 < aggregate.MIN_PAGE
    monkeypatch.setattr(investor, "agg_all", lambda: {"stl": a})
    pages, skipped = investor.make_pages()
    vac = [p for p in pages if p["path"].endswith("/vacant/")]
    assert vac and vac[0]["noindex"] is True


def test_pricing_card_reads_billing_config_and_gates_trace_claims(monkeypatch, tmp_path):
    cfg = tmp_path / "config.json"
    cfg.write_text(json.dumps({"legal_approved": False, "trial": {"days": 7}, "plans": {
        "free": {"list_cap": 25, "metros": 1}, "pro": {"name": "Pro", "price_cents": 12300, "included_traces": 321, "interval": "month"}}}))
    monkeypatch.setattr(investor, "BILLING_CONFIG", cfg)
    card = investor.plan_card("stl-hub", "stl")
    assert "$123" in card and "Pro" in card and "Join the founding list" in card
    assert "321" not in card and "traces" not in card.lower()                  # claims are off by default
    monkeypatch.setattr(config, "SHOW_TRACE_CLAIMS", True)
    assert "321 skip traces" in investor.plan_card("stl-hub", "stl")
    cfg.write_text(json.dumps({"legal_approved": True, "trial": {"days": 7}, "plans": {"free": {"list_cap": 25, "metros": 1}, "pro": {"name": "Pro", "price_cents": 45600}}}))
    card = investor.plan_card("stl-hub", "stl")
    assert "$456" in card and "$123" not in card and "Start 7 day trial" in card
    monkeypatch.setattr(investor, "BILLING_CONFIG", tmp_path / "missing.json")
    assert "$" not in investor.plan_card("stl-hub", "stl")                       # no plan file: no prices at all
    assert "utm_source=seo" in card and "utm_campaign=stl-hub" in card and "utm_content=primary" in card


def test_siblings_do_not_duplicate_core_text(out):
    sig = [p for p in inv_pages() if p["kind"] == "inv-signal"]
    sh = {p["path"]: gate.shingles(investor.core_text(p)) for p in sig}
    paths = list(sh)
    worst = max(gate.similarity(sh[a], sh[b]) for i, a in enumerate(paths) for b in paths[i + 1:])
    assert worst <= build.INV_MAX_SIMILARITY


def test_seller_spokes_similarity_bound():
    pages, _ = build.make_pages()
    sp = [p for p in pages if p["kind"] == "spoke"]
    sh = {p["path"]: gate.shingles(p["text"]) for p in sp}
    paths = list(sh)
    worst = max(gate.similarity(sh[a], sh[b]) for i, a in enumerate(paths) for b in paths[i + 1:])
    assert worst <= build.MAX_SIMILARITY
    assert all(len(gate.words(p["text"])) >= build.MIN_WORDS["spoke"] for p in sp)


def test_legacy_site_still_builds_and_links_to_sell(out):
    assert (out / "index.html").exists() and (out / "metros" / "index.html").exists()
    assert "/metros/" in parse(out / "index.html").links and "/sell/" in parse(out / "index.html").links


def test_no_addresses_on_any_page_of_the_five_metros(out):
    slugs = [METROS[k]["slug"] for k in config.SEO_METROS]
    for f in (out / "metros").rglob("index.html"):
        if f.relative_to(out / "metros").parts[0] in slugs:
            assert not gate.ADDRESS_RE.search(gate.visible_text(f.read_text())), f
    root = ET.parse(out / "sitemap.xml").getroot()
    for u in root.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc"):
        assert (out / u.text.replace(BASE, "").strip("/") / "index.html").exists() or u.text == BASE + "/", u.text
