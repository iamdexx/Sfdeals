"""Build the SEO pages (seller hubs, situation spokes, situation guides, index, privacy placeholder, 404),
sitemap.xml and robots.txt into the static site directory. stdlib only.

    python -m sfdeals.seo.build [site-url] [out-dir]   # standalone SEO-only build into site/ (default)

Used by sfdeals/site.py after the legacy pages are written. {SITE} tokens are replaced by finalize()."""
import csv
import html
import json
import shutil
import sys
from pathlib import Path

from . import config, gate, investor, investor_gate, mdrender
from .local_content import HUB_INTRO, LOCAL
from .profiles import HUD_COUNSELOR_URL, METROS, slug
from .situations import DISCLAIMER, OPTIONS, SIBLINGS, SITUATIONS, STEPS

HERE = Path(__file__).parent
ORDER = list(config.SEO_METROS)                                  # linking order, wraps around
PHASE1 = {("sf", "behind-on-property-taxes"), ("sf", "code-violations"), ("sf", "inherited-house"),
          ("stl", "vacant-house"), ("stl", "code-violations"), ("stl", "behind-on-property-taxes"),
          ("phx", "behind-on-property-taxes"), ("phx", "tired-landlord"),
          ("tpa", "inherited-house"), ("tpa", "tired-landlord"),
          ("clt", "code-violations"), ("clt", "tired-landlord")}
MIN_WORDS = {"spoke": 450, "hub": 350, "guide": 300, "index": 0, "sell-index": 0, "privacy": 0, "404": 0}
INV_MAX_SIMILARITY = 0.40     # investor signal pages, non-templated text only
MAX_SIMILARITY = 0.40          # 5-word-shingle Jaccard between any two spokes (plan target 0.35; see docs/seo-pages.md)
e = html.escape


def phase_of(metro, sit):
    return 1 if (metro, sit) in PHASE1 else 2


def keyword_map():
    out = {}
    with open(HERE / "keyword_map.csv", newline="") as f:
        for r in csv.DictReader(f):
            out[(r["metro_key"], r["situation"])] = r
    return out


def fmt(s, m):
    return s.format(**m)


def with_brand(title):
    t = f"{title} | {config.BRAND}"
    return t if len(t) <= 60 else title


# ---------------------------------------------------------------------------------------- layout
def nav_html(has_situations=True, audience="seller"):
    if audience == "investor":
        return (f'<header class="top"><a class="brand" href="/">{e(config.BRAND)}</a>'
                '<nav aria-label="Main"><a href="/metros/">Metros</a></nav></header>')
    sit = '<a href="/situations/">Situations</a>' if has_situations else ""
    return (f'<header class="top"><a class="brand" href="/">{e(config.BRAND)}</a>'
            f'<nav aria-label="Main"><a href="/sell/">Sell a house</a>{sit}</nav></header>')


def crumbs_html(crumbs):
    parts = []
    for i, (name, path) in enumerate(crumbs):
        parts.append(f'<li><a href="{path}">{e(name)}</a></li>' if i < len(crumbs) - 1 else f'<li aria-current="page">{e(name)}</li>')
    return '<nav class="crumbs" aria-label="Breadcrumb"><ol>' + "".join(parts) + "</ol></nav>"


def footer_html(published, audience="seller"):
    if audience == "investor":
        links = "".join(f'<li><a href="/metros/{m["slug"]}/">{e(m["city"])} distressed property counts</a></li>' for m in published)
        contact = config.CONTACT_EMAIL
        contact_html = e(contact) if config.is_placeholder(contact) else f'<a href="mailto:{e(contact)}">{e(contact)}</a>'
        return (f'<footer class="foot"><ul class="cities">{links}</ul><p>Questions? Email {contact_html}.</p>'
                f'<p class="small">{e(investor.DISCLOSURE)}</p></footer>')
    cities = "".join(f'<li><a href="/sell/{m["slug"]}/">Sell a house in {e(m["city"])}</a></li>' for k in ORDER for m in [METROS[k]])
    contact = config.CONTACT_EMAIL
    contact_html = e(contact) if config.is_placeholder(contact) else f'<a href="mailto:{e(contact)}">{e(contact)}</a>'
    return (f'<footer class="foot"><ul class="cities">{cities}</ul>'
            f'<p>Questions? Email {contact_html}. <a href="/privacy/">Privacy</a></p>'
            f'<p class="small">{e(DISCLAIMER)} Public records are used for research only.</p></footer>')


def form_html(m, sit_slug, path, heading=True):
    """Lead form. `situation` is the free-text field the inbox already stores; attribution goes in src_* fields."""
    city = e(m["city"])
    intro = ('<h2>Tell us about your house</h2>\n<p>Share the property address and the best way to reach you. Add anything about the house or your timing if you would like. We follow up at a pace that suits you. Sending this form does not commit you to anything.</p>'
             if heading else "")
    return f"""<section class="formbox" id="request">{intro}
<form method="post" action="/api/inbound" data-seller-form>
<input type="hidden" name="market" value="{e(m['key'])}"><input type="hidden" name="src_metro" value="{e(m['slug'])}">
<input type="hidden" name="src_situation" value="{e(sit_slug or '')}"><input type="hidden" name="src_path" value="{e(path)}">
<input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<label>Property address<input name="address" required autocomplete="street-address" placeholder="Street, {city}"></label>
<label>Your name<input name="name" autocomplete="name" placeholder="First and last name"></label>
<label>Phone<input name="phone" type="tel" required autocomplete="tel" placeholder="Best number to reach you"></label>
<label>Email (optional)<input name="email" type="email" autocomplete="email"></label>
<label>Anything you would like us to know about the house? (optional)<textarea name="situation" rows="3"></textarea></label>
<label class="check"><input type="checkbox" name="consent" value="1" required> You may call me about my property. I can ask you to stop at any time.</label>
<button type="submit">Send my details</button><p class="msg" role="status" aria-live="polite"></p>
</form><p class="small">We use these details only to respond to your request. See the <a href="/privacy/">privacy page</a>.</p></section>
<script src="/assets/seller-form.js" defer></script>"""


def jsonld(page, metros_served):
    site = "{SITE}"
    biz = {"@type": "LocalBusiness", "@id": f"{site}/#business", "name": config.BRAND, "url": f"{site}/",
           "areaServed": [{"@type": "City", "name": m["name"]} for m in metros_served]}
    if not config.is_placeholder(config.CONTACT_EMAIL):
        biz["email"] = config.CONTACT_EMAIL
    graph = [biz,
             {"@type": "WebSite", "@id": f"{site}/#site", "url": f"{site}/", "name": config.BRAND, "publisher": {"@id": f"{site}/#business"}},
             {"@type": "WebPage", "@id": f"{site}{page['path']}#page", "url": f"{site}{page['path']}", "name": page["title"],
              "description": page["meta"], "isPartOf": {"@id": f"{site}/#site"}, "about": {"@id": f"{site}/#business"},
              "inLanguage": "en-US"}]
    graph.extend(page.get("graph_extra", []))
    if page["crumbs"]:
        graph.append({"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": f"{site}{p}"} for i, (n, p) in enumerate(page["crumbs"])]})
    if page.get("faq"):
        graph.append({"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in page["faq"]]})
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1).replace("</", "<\\/")


def wrap(page, published_metros, has_situations=True):
    aud = page.get("audience", "seller")
    robots = '<meta name="robots" content="noindex,follow">' if page.get("noindex") else ""
    canonical = "" if page.get("noindex") else f'<link rel="canonical" href="{{SITE}}{page["path"]}">'
    ld = "" if page.get("noindex") else f'<script type="application/ld+json">{jsonld(page, published_metros)}</script>'
    og = "" if page.get("noindex") else (f'<meta property="og:type" content="website"><meta property="og:title" content="{e(page["title"])}">'
                                         f'<meta property="og:description" content="{e(page["meta"])}"><meta property="og:url" content="{{SITE}}{page["path"]}">'
                                         f'<meta property="og:site_name" content="{e(config.BRAND)}">')
    crumbs = crumbs_html(page["crumbs"]) if page["crumbs"] else ""
    ft = '<script src="/assets/first-touch.js" defer></script>' if aud == "investor" else ""
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{e(page["title"])}</title><meta name="description" content="{e(page["meta"])}">{robots}{canonical}{og}'
            f'<link rel="stylesheet" href="/assets/seo.css">{ld}</head><body>{nav_html(has_situations, aud)}<main>{crumbs}{page["html"]}</main>{ft}{footer_html(published_metros, aud)}</body></html>')


def faq_html(faq):
    return '<section class="faq"><h2>Frequently asked questions</h2>' + "".join(
        f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in faq) + "</section>"


def li(items):
    return "<ul>" + "".join(f"<li>{e(i)}</li>" for i in items) + "</ul>"


def resources_html(m):
    offices = "".join(f'<li><a href="{e(u)}" rel="noopener">{e(n)}</a></li>' for n, u in m["offices"])
    return (f'<section><h2>Free and official resources</h2><ul><li><a href="{HUD_COUNSELOR_URL}" rel="noopener">HUD-approved housing counselors</a>: free or low-cost, independent guidance</li>'
            f"{offices}</ul><p class=\"small\">Office names are listed for convenience. Confirm details on each official site.</p></section>")


# ---------------------------------------------------------------------------------------- pages
class Skip(Exception):
    pass


def published_set(max_phase):
    pub = set()
    for k in ORDER:
        for s in SITUATIONS:
            if s == "foreclosure" and not config.PUBLISH_FORECLOSURE_PAGES:
                continue
            if (k, s) not in LOCAL and s != "foreclosure":
                continue
            if phase_of(k, s) <= max_phase:
                pub.add((k, s))
    return pub


CONTENT = HERE / "content"


def copy_file(k, s):
    f = CONTENT / f"{METROS[k]['slug']}--{slug(s)}.md"
    return f if f.exists() else None


def related_html(m, s, sit, sibs, cross, max_phase, have=()):
    """Computed internal links (hub, siblings, cross-metro, guide); links already in the page copy are not repeated."""
    items = [(f"/sell/{m['slug']}/", f"Sell a house in {m['city']}: all situations")]
    items += [(f"/sell/{m['slug']}/{slug(x)}/", f"{SITUATIONS[x]['label']} in {m['city']}") for _, x in sibs]
    items += [(f"/sell/{METROS[o]['slug']}/{slug(x)}/", f"{sit['label']} in {METROS[o]['city']}") for o, x in cross]
    if max_phase >= 2:
        items.append((f"/situations/{slug(s)}/", f"{sit['label']}: general guide"))
    return items


def spoke_from_copy(k, s, f, km, pub, max_phase):
    """Page whose body is the reviewed Markdown copy (sfdeals/seo/content), verbatim; title, meta and H1 come from its front matter."""
    m, sit = METROS[k], SITUATIONS[s]
    path = f"/sell/{m['slug']}/{slug(s)}/"
    sibs = [(k, x) for x in SIBLINGS[s] if (k, x) in pub]
    cross, i = [], ORDER.index(k)
    for step in range(1, len(ORDER)):
        o = ORDER[(i + step) % len(ORDER)]
        if (o, s) in pub and len(cross) < 2:
            cross.append((o, s))
    meta, body, faq, main = mdrender.render(f.read_text(), form_html(m, s, path, heading=False), faq_html)
    items = related_html(m, s, sit, sibs, cross, max_phase)
    more = '<section class="related"><h2>More in this area</h2><ul>' + "".join(f'<a href="{u}">{e(t)}</a>'.join(["<li>", "</li>"]) for u, t in items) + "</ul></section>"
    return {"kind": "spoke", "path": path, "title": with_brand(meta["title"]), "meta": meta["meta_description"], "h1": meta["h1"],
            "html": f"<h1>{e(meta['h1'])}</h1>" + body + more, "text_html": f"<h1>{e(meta['h1'])}</h1>" + main, "faq": faq,
            "metro": k, "situation": s, "copy": f.name,
            "crumbs": [("Home", "/"), ("Sell a house", "/sell/"), (m["name"], f"/sell/{m['slug']}/"), (sit["label"], path)],
            "links": [u for u, _ in items], "lastmod": config.CONTENT_DATE}


def spoke_page(k, s, km, pub, max_phase):
    f = copy_file(k, s)
    if f:
        return spoke_from_copy(k, s, f, km, pub, max_phase)
    m, sit = METROS[k], SITUATIONS[s]
    row = km[(k, s)]
    loc = LOCAL.get((k, s))
    if not loc:
        raise Skip("no local content written")
    path = f"/sell/{m['slug']}/{slug(s)}/"
    faq = [(q, fmt(a, m)) for q, a in sit["faq"]] + [loc["faq"]]
    sibs = [(k, x) for x in SIBLINGS[s] if (k, x) in pub]
    cross = []
    i = ORDER.index(k)
    for step in range(1, len(ORDER)):
        o = ORDER[(i + step) % len(ORDER)]
        if (o, s) in pub and len(cross) < 2:
            cross.append((o, s))
    sib_links = "".join(f'<li><a href="/sell/{m["slug"]}/{slug(x)}/">{e(SITUATIONS[x]["label"])} in {e(m["city"])}</a></li>' for _, x in sibs)
    cross_links = "".join(f'<li><a href="/sell/{METROS[o]["slug"]}/{slug(x)}/">{e(sit["label"])} in {e(METROS[o]["city"])}</a></li>' for o, x in cross)
    guide = f'<li><a href="/situations/{slug(s)}/">{e(sit["label"])}: general guide</a></li>' if max_phase >= 2 else ""
    body = f"""<h1>{e(row['h1'])}</h1>
<p class="lead">{e(fmt(sit['intro'], m))}</p>
<p>{e(m['local'][s])}</p>
<h2>What {e(sit['noun'])} usually involves</h2>{li([x.format(**m) for x in sit['involves']])}
<h2>What to know in {e(m['city'])}</h2>{li(loc['notes'])}
<h2>{e(sit['tips_hdr'])}</h2>{li([x.format(**m) for x in sit['questions']])}
<p>For your specific case, consider speaking with {e(sit['pro'])} in {e(m['city'])}.</p>
<h2>A practical next step in {e(m['city'])}</h2><p>{e(loc['tip'])}</p>
<p>Want to compare an as-is sale with listing or keeping the house? The <a href="/sell/{m['slug']}/">{e(m['city'])} guide</a> sets the options side by side. {e(DISCLAIMER)}</p>
{form_html(m, s, path)}
{faq_html(faq)}
{resources_html(m)}
<section class="related"><h2>Related pages</h2><ul><li><a href="/sell/{m['slug']}/">Sell a house in {e(m['city'])}: all situations</a></li>{sib_links}{cross_links}{guide}</ul></section>"""
    text_html = body.split('<section class="formbox"')[0] + faq_html(faq)  # main copy only: no form, resources or related links
    return {"kind": "spoke", "path": path, "title": with_brand(row["title"]), "meta": row["meta_description"], "h1": row["h1"],
            "html": body, "text_html": text_html, "faq": faq, "metro": k, "situation": s,
            "crumbs": [("Home", "/"), ("Sell a house", "/sell/"), (m["name"], f"/sell/{m['slug']}/"), (sit["label"], path)],
            "links": ([f"/sell/{m['slug']}/"] + [f"/sell/{m['slug']}/{slug(x)}/" for _, x in sibs] + [f"/sell/{METROS[o]['slug']}/{slug(x)}/" for o, x in cross]
                      + ([f"/situations/{slug(s)}/"] if max_phase >= 2 else [])),
            "lastmod": config.CONTENT_DATE, "review_required": s == "foreclosure", "reviewed_by": config.FORECLOSURE_REVIEWED_BY if s == "foreclosure" else ""}


def hub_page(k, km, pub, max_phase):
    m = METROS[k]
    row = km[(k, "")] if (k, "") in km else None
    path = f"/sell/{m['slug']}/"
    cards = []
    links = []
    for s, sit in SITUATIONS.items():
        if (k, s) in pub:
            p = f"/sell/{m['slug']}/{slug(s)}/"
            links.append(p)
            cards.append(f'<article class="card"><h3><a href="{p}">{e(sit["label"])} in {e(m["city"])}</a></h3><p>{e(m["local"][s])}</p></article>')
    faq = [("How does an as-is sale work?", f"An as-is sale means the buyer takes the house in its current condition, so you would not repair, clean out or stage it. After you share a few details, we follow up, explain how it could work for your {m['city']} property and answer questions. You then compare it with other options and decide."),
           ("Is there any obligation?", "No. Sending the form only starts a conversation. You decide whether to continue, you can stop at any time, and you are free to compare other options, including listing with an agent."),
           ("Who can help me compare my options?", f"A licensed real estate agent, a real estate attorney, a tax professional or a HUD-approved housing counselor can each help. In {m['city']}, the {m['tax_office']} can confirm tax balances and {m['code_office']} can explain a notice. We do not give legal, tax or financial advice.")]
    body = f"""<h1>{e(row['h1'])}</h1>
<p class="lead">{e(HUB_INTRO[k])}</p>
<h2>Choose your situation in {e(m['city'])}</h2><div class="cards">{''.join(cards)}</div>
<h2>How an as-is sale works</h2><ol>{''.join(f'<li>{e(x)}</li>' for x in STEPS)}</ol>
<h2>Options to compare</h2><ul>{''.join(f'<li><strong>{e(n)}.</strong> {e(d)}</li>' for n, d in OPTIONS)}</ul>
<p>We serve {e(m['area'])}. {e(DISCLAIMER)}</p>
{form_html(m, '', path)}
{faq_html(faq)}
{resources_html(m)}
<section class="related"><h2>Other cities</h2><ul>{''.join(f'<li><a href="/sell/{METROS[o]["slug"]}/">Sell a house in {e(METROS[o]["city"])}</a></li>' for o in ORDER if o != k)}</ul></section>"""
    text_html = body.split('<section class="formbox"')[0] + faq_html(faq)  # main copy only: no form, resources or related links
    return {"kind": "hub", "path": path, "title": with_brand(row["title"]), "meta": row["meta_description"], "h1": row["h1"], "html": body,
            "text_html": text_html, "faq": faq, "metro": k, "situation": "",
            "crumbs": [("Home", "/"), ("Sell a house", "/sell/"), (m["name"], path)],
            "links": links + [f"/sell/{METROS[o]['slug']}/" for o in ORDER if o != k], "lastmod": config.CONTENT_DATE}


def sell_index(pub):
    items = "".join(f'<li><a href="/sell/{METROS[k]["slug"]}/">Sell a house in {e(METROS[k]["name"])}</a></li>' for k in ORDER)
    body = f"""<h1>Thinking about selling your house? Start here.</h1>
<p class="lead">Every situation is different, and there is no right timeline but your own. Pick your city to read about common situations, compare your options and decide whether to share your details. There is no obligation.</p>
<h2>Cities we serve</h2><ul class="big">{items}</ul>
<p class="small">{e(DISCLAIMER)}</p>"""
    return {"kind": "sell-index", "path": "/sell/", "title": with_brand("Sell Your House: Options by City"),
            "meta": "Read about common selling situations by city, compare options and request a no-obligation conversation. Not legal, tax or financial advice.",
            "h1": "Thinking about selling your house? Start here.", "html": body, "text_html": body, "faq": [],
            "crumbs": [("Home", "/"), ("Sell a house", "/sell/")], "links": [f"/sell/{METROS[k]['slug']}/" for k in ORDER], "lastmod": config.CONTENT_DATE}


def guide_page(s, pub):
    sit = SITUATIONS[s]
    m0 = {"city": "your area", "county": "your county", "state": "your state", "tax_office": "your county tax office", "code_office": "your local code enforcement office",
          "court": "the local probate court", "records_office": "the county recorder", "area": "your area"}
    path = f"/situations/{slug(s)}/"
    spokes = [(k, s) for k in ORDER if (k, s) in pub]
    cities = "".join(f'<li><a href="/sell/{METROS[k]["slug"]}/{slug(s)}/">{e(sit["label"])} in {e(METROS[k]["name"])}</a></li>' for k, _ in spokes)
    faq = [(q, a.format(**m0)) for q, a in sit["faq"]]
    body = f"""<h1>{e(sit['label'])}: a plain-language guide to your options</h1>
<p class="lead">{e(sit['intro'].format(**m0))}</p>
<h2>What {e(sit['noun'])} usually involves</h2>{li([x.format(**m0) for x in sit['involves']])}
<h2>Options to compare</h2><ul>{''.join(f'<li><strong>{e(n)}.</strong> {e(d)}</li>' for n, d in OPTIONS)}</ul>
<h2>{e(sit['tips_hdr'])}</h2>{li([x.format(**m0) for x in sit['questions']])}
<p>For your specific case, consider speaking with {e(sit['pro'])}. {e(DISCLAIMER)}</p>
{faq_html(faq)}
<section><h2>Local pages</h2><ul>{cities}</ul></section>
<p><a href="/sell/">All cities</a> · <a href="/situations/">All situations</a></p>"""
    return {"kind": "guide", "path": path, "title": with_brand(f"{sit['label']}: Your Options Explained"),
            "meta": f"A plain-language guide to {sit['label'].lower()}: what it involves, options and questions to ask. Not legal, tax or financial advice.",
            "h1": f"{sit['label']}: a plain-language guide to your options", "html": body, "text_html": body, "faq": faq,
            "crumbs": [("Home", "/"), ("Situations", "/situations/"), (sit["label"], path)],
            "links": [f"/sell/{METROS[k]['slug']}/{slug(s)}/" for k, _ in spokes] + ["/sell/", "/situations/"], "lastmod": config.CONTENT_DATE}


def situations_index(pub):
    items = "".join(f'<li><a href="/situations/{slug(s)}/">{e(sit["label"])}</a>: {e(sit["card"])}</li>' for s, sit in SITUATIONS.items()
                    if any((k, s) in pub for k in ORDER))
    body = f"""<h1>Selling situations: plain-language guides</h1>
<p class="lead">Short guides to common reasons people consider selling a house, with the questions worth asking first. Pick the one that sounds most like yours.</p>
<ul class="big">{items}</ul><p><a href="/sell/">Find your city</a></p><p class="small">{e(DISCLAIMER)}</p>"""
    links = [f"/situations/{slug(s)}/" for s in SITUATIONS if any((k, s) in pub for k in ORDER)] + ["/sell/"]
    return {"kind": "index", "path": "/situations/", "title": with_brand("Selling Situations: Guides and Options"),
            "meta": "Plain-language guides to common selling situations, from inherited houses to tax balances. Not legal, tax or financial advice.",
            "h1": "Selling situations: plain-language guides", "html": body, "text_html": body, "faq": [],
            "crumbs": [("Home", "/"), ("Situations", "/situations/")], "links": links, "lastmod": config.CONTENT_DATE}


def privacy_page():
    body = f"""<h1>Privacy</h1>
<p class="lead">This is a placeholder. A full privacy policy will be published here after legal review. Until then, this is how the form on our seller pages works.</p>
<ul><li>The form collects the property address, your phone number, optional name, optional email and optional notes.</li>
<li>We use these details only to respond to your request.</li>
<li>Our research uses public records and does not appear on seller pages.</li>
<li>To ask us not to contact you, or to ask what we hold, email {e(config.CONTACT_EMAIL)}.</li></ul>
<p class="small">{e(DISCLAIMER)}</p>"""
    return {"kind": "privacy", "path": "/privacy/", "title": with_brand("Privacy"), "meta": "How the seller form handles your information.",
            "h1": "Privacy", "html": body, "text_html": body, "faq": [], "noindex": True, "crumbs": [("Home", "/"), ("Privacy", "/privacy/")],
            "links": [], "lastmod": config.CONTENT_DATE}


def not_found_page(max_phase=2):
    sit = ' · <a href="/situations/">Browse situations</a>' if max_phase >= 2 else ''
    body = f"""<h1>We could not find that page</h1><p class="lead">The address may have changed or been typed incorrectly.</p>
<p><a href="/sell/">Browse cities</a>{sit} · <a href="/">Home</a></p>"""
    return {"kind": "404", "path": "/404.html", "title": with_brand("Page not found"), "meta": "This page could not be found.", "h1": "We could not find that page",
            "html": body, "text_html": body, "faq": [], "noindex": True, "crumbs": [], "links": ["/sell/", "/"] + (["/situations/"] if max_phase >= 2 else []), "lastmod": config.CONTENT_DATE}


def make_pages(max_phase=None, legacy_metros=None):
    """Pure function: returns (pages, skipped) where skipped is a list of (path, reasons). No I/O besides reading the CSV."""
    max_phase = max_phase or config.PUBLISH_PHASE
    km = keyword_map()
    pub = published_set(max_phase)
    cand, skipped = [], []
    for k in ORDER:
        if any((k, s) in pub for s in SITUATIONS):
            cand.append(hub_page(k, km, pub, max_phase))
        for s in SITUATIONS:
            if (k, s) in pub:
                try:
                    cand.append(spoke_page(k, s, km, pub, max_phase))
                except Skip as ex:
                    skipped.append((f"/sell/{METROS[k]['slug']}/{slug(s)}/", [str(ex)]))
    cand.append(sell_index(pub))
    if max_phase >= 2:
        for s in SITUATIONS:
            if any((k, s) in pub for k in ORDER):
                cand.append(guide_page(s, pub))
        cand.append(situations_index(pub))
    pages = []
    for p in cand:
        p["text"] = gate.visible_text(p["text_html"])
        bad = gate.check_page({**p, "disclaimer_required": p["kind"] not in ("404",)}, MIN_WORDS[p["kind"]])
        if bad:
            skipped.append((p["path"], bad))
        else:
            pages.append(p)
    # cross-page checks: unique title / meta / h1, shingle similarity between spokes
    seen = {}
    final = []
    for p in pages:
        dup = [f for f in ("title", "meta", "h1") if seen.setdefault((f, p[f]), p["path"]) != p["path"]]
        if dup:
            skipped.append((p["path"], [f"duplicate {d}" for d in dup]))
        else:
            final.append(p)
    spokes = [p for p in final if p["kind"] == "spoke"]
    sh = {p["path"]: gate.shingles(p["text"]) for p in spokes}
    drop = set()
    for i, a in enumerate(spokes):
        for b in spokes[i + 1:]:
            if a["path"] in drop or b["path"] in drop:
                continue
            sim = gate.similarity(sh[a["path"]], sh[b["path"]])
            if sim > MAX_SIMILARITY:
                drop.add(b["path"])
                skipped.append((b["path"], [f"similar to {a['path']} ({sim:.2f})"]))
    final = [p for p in final if p["path"] not in drop]
    # links may only target built pages (or legacy/known roots); drop links to skipped ones
    built = {p["path"] for p in final}
    for p in final:
        p["links"] = [l for l in p["links"] if l in built or l in ("/",)]
    priv = privacy_page()
    priv["text"] = gate.visible_text(priv["text_html"])
    nf = not_found_page(max_phase)
    nf["text"] = gate.visible_text(nf["text_html"])
    final = final + [priv, nf]
    if config.PUBLISH_INVESTOR_PAGES:
        inv, inv_skipped = investor.make_pages(legacy_metros)
        skipped += inv_skipped
        keep = []
        for p in inv:
            p["text"] = gate.visible_text(p["text_html"])
            bad = investor_gate.quality(p)
            if bad:
                skipped.append((p["path"], bad))
            else:
                keep.append(p)
        sig = [p for p in keep if p["kind"] == "inv-signal"]
        sh = {p["path"]: gate.shingles(investor.core_text(p)) for p in sig}
        drop = set()
        for i, x in enumerate(sig):
            for y in sig[i + 1:]:
                if x["path"] in drop or y["path"] in drop:
                    continue
                sim = gate.similarity(sh[x["path"]], sh[y["path"]])
                if sim > INV_MAX_SIMILARITY:
                    drop.add(y["path"])
                    skipped.append((y["path"], [f"similar to {x['path']} ({sim:.2f})"]))
        keep = [p for p in keep if p["path"] not in drop]
        built = {p["path"] for p in keep} | {p["path"] for p in final}
        for p in keep:
            p["links"] = [l for l in p["links"] if l in built or l == "/"]
        final += keep
    # privacy: fails the build (raises), it never skips
    investor_gate.privacy_guard(final, investor.HERE.parents[1], config.SEO_METROS)
    return final, skipped


def render_all(pages):
    metros = [METROS[k] for k in ORDER]
    has_sit = any(p["path"] == "/situations/" for p in pages)
    return {p["path"]: wrap(p, metros, has_sit) for p in pages}


ASSETS = HERE / "assets"


def write(out, pages, legacy_urls=(), today=None, log=None):
    out = Path(out)
    for path, doc in render_all(pages).items():
        if path == "/404.html":
            f = out / "404.html"
        else:
            f = out / path.strip("/") / "index.html"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(doc)
    (out / "assets").mkdir(exist_ok=True)
    for a in ASSETS.iterdir():
        (out / "assets" / a.name).write_text(a.read_text())
    # Legacy per-signal pages in the five SEO metros that this generator did not rebuild (sheriff, estate, trustee sale...)
    # still come from the old template; any that show a street address are removed so no address is ever published there.
    built = {p["path"] for p in pages}
    removed = []
    if config.PUBLISH_INVESTOR_PAGES:
        for k in config.SEO_METROS:
            mdir = out / "metros" / METROS[k]["slug"]
            for d in sorted(mdir.glob("*/")) if mdir.exists() else []:
                url = f"/metros/{METROS[k]['slug']}/{d.name}/"
                f = d / "index.html"
                if url not in built and f.exists() and gate.ADDRESS_RE.search(gate.visible_text(f.read_text())):
                    shutil.rmtree(d)
                    removed.append(url)
    legacy_urls = [u for u in legacy_urls if u not in removed]
    for u in removed:
        print("SEO: removed legacy page with street addresses:", u, file=sys.stderr)
    mine = [p for p in pages if not p.get("noindex")]
    lm = {p["path"]: p["lastmod"] for p in mine}
    urls = list(dict.fromkeys(list(legacy_urls) + [p["path"] for p in mine]))
    for u in urls:
        lm.setdefault(u, today or config.CONTENT_DATE)
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                                     + "".join(f"<url><loc>{{SITE}}{u}</loc><lastmod>{lm[u]}</lastmod></url>" for u in urls) + "</urlset>")
    (out / "robots.txt").write_text("User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {SITE}/sitemap.xml\n")
    for path, reasons in (log or []):
        print("SEO page skipped:", path, "->", "; ".join(reasons), file=sys.stderr)
    return urls


def build(out, legacy_urls=(), today=None, legacy_metros=None):
    """Write all SEO pages + sitemap + robots into `out`; returns the full URL list for the sitemap."""
    pages, skipped = make_pages(legacy_metros=legacy_metros)
    return write(out, pages, legacy_urls, today, skipped)


def finalize(out, site_url=None):
    base = config.canonical_base(site_url)
    for f in Path(out).rglob("*"):
        if f.is_file() and f.suffix in (".html", ".xml", ".txt"):
            f.write_text(f.read_text().replace("{SITE}", base))
    return base


if __name__ == "__main__":
    from ..util import ROOT
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "site"
    out.mkdir(parents=True, exist_ok=True)
    urls = build(out)
    base = finalize(out, sys.argv[1] if len(sys.argv) > 1 else None)
    print(len(urls), "urls ->", out, base)
