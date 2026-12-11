"""Investor-side pages: /metros/ index, five metro hubs and the P1 signal pages. Aggregates only (see aggregate.py).

Never reads addr/owner/mail fields into output. build.make_pages() calls make_pages() here and runs the privacy guard
in investor_gate.py, which raises (fails the build) on any address, owner string or forbidden key."""
import csv
import json
from pathlib import Path
from urllib.parse import urlencode

from . import aggregate, config
from .investor_signals import METRO_INTRO, METRO_LIMITS, SIGNALS
from .profiles import METROS, slug

HERE = Path(__file__).parent
BILLING_CONFIG = Path(__file__).resolve().parents[2] / "billing" / "config.json"
MAP_CSV = HERE / "investor_map.csv"
DISCLOSURE = ("Public records only. Not a consumer report, and not for credit, tenant, employment or insurance decisions. "
              "A signal is a flag in a public record, not proof of distress or of any intent to sell. "
              "Not legal, tax or financial advice. Follow Do Not Call and texting rules when you contact anyone.")
e = None  # set below (html.escape), kept out of the signature noise
import html as _html
e = _html.escape


def investor_map():
    with open(MAP_CSV, newline="") as f:
        return {r["id"]: r for r in csv.DictReader(f)}


def plan_info():
    """Plan numbers come from billing/config.json only. Returns None when the file is absent (no pricing card is rendered)."""
    if not BILLING_CONFIG.exists():
        return None
    c = json.loads(BILLING_CONFIG.read_text())
    pro, free = c["plans"]["pro"], c["plans"]["free"]
    return {"name": pro["name"], "price": pro["price_cents"] / 100, "interval": pro.get("interval", "month"), "traces": pro.get("included_traces"),
            "trial_days": c.get("trial", {}).get("days"), "free_cap": free.get("list_cap"), "free_metros": free.get("metros"),
            "legal_approved": bool(c.get("legal_approved"))}


def money(x):
    return f"${x:,.0f}" if float(x).is_integer() else f"${x:,.2f}"


def cta_url(page_id, key, cta="primary"):
    q = urlencode({"m": key or "", "utm_source": "seo", "utm_medium": "organic", "utm_campaign": page_id, "utm_content": cta, "sfm": key or ""})
    return f"{config.APP_URL}/?{q}"


def plan_card(page_id, key):
    p = plan_info()
    label = "Start free"
    if p and p["legal_approved"] and p["trial_days"]:
        label = f"Start {p['trial_days']} day trial"
    elif p:
        label = "Join the founding list"
    lines = []
    if p:
        lines.append(f"<li>{e(p['name'])}: {money(p['price'])} per {e(p['interval'])}</li>")
        if config.SHOW_TRACE_CLAIMS and p["traces"]:
            lines.append(f"<li>Includes {int(p['traces'])} skip traces each period</li>")
        if p["free_cap"]:
            lines.append(f"<li>Free plan: {int(p['free_cap'])} leads in {int(p['free_metros'] or 1)} metro</li>")
    card = ('<section class="plan"><h2>Plans</h2><ul>' + "".join(lines) + "</ul>" if lines else '<section class="plan"><h2>Try it</h2>')
    return card + f'<p><a class="btn" href="{e(cta_url(page_id, key))}" data-cta="{e(page_id)}">{label}</a></p></section>'


def fmt_n(n):
    return f"{n:,}"


def rows_table(rows, head):
    if not rows:
        return ""
    return ('<div class="tbl"><table><thead><tr><th>' + e(head) + '</th><th>Properties</th></tr></thead><tbody>'
            + "".join(f"<tr><td>{e(str(k))}</td><td>{fmt_n(n)}</td></tr>" for k, n in rows) + "</tbody></table></div>")


def agg_all():
    out = {}
    root = HERE.parents[1]
    for k in config.SEO_METROS:
        a = aggregate.load(root, k)
        if a:
            out[k] = a
    return out


def pages_map():
    return investor_map()


def hub_faq(m, a):
    sources = m["sources"]
    return [
        (f"What does {m['city']} distressed property data include?",
         f"It is built from {sources}. Each count is the number of properties carrying a flag in those public records."),
        ("Is this a list of motivated sellers?",
         "No. A signal is a flag in a public record, such as a tax balance or a code case. It does not show that an owner wants to sell, and many flagged owners resolve the issue and keep the property."),
        ("How current are the counts?",
         f"The counts on this page are as of {a['as_of']} and are refreshed whenever the data run completes. The page shows its own date so you can judge how current it is."),
        ("Why are some areas missing from the tables?",
         f"Any row with fewer than {aggregate.K} properties is hidden, so a count can never point at one house. Hidden rows are folded out of the table, and the totals above are not affected."),
        ("Can I see the properties themselves?",
         "This page shows aggregate counts only. Property-level lists with owner details are in the app, which is a separate product."),
    ]


def faq_block(faq):
    return '<section class="faq"><h2>Frequently asked questions</h2>' + "".join(
        f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in faq) + "</section>"


def sig_label_plural(key):
    return SIGNALS[key]["noun"]


def hub_page(k, a, rows, indexable_signals, page_map):
    m = METROS[k]
    row = page_map[f"{k}-hub"]
    path = f"/metros/{m['slug']}/"
    ov = a["overall"]
    sig_rows = []
    for key, d in sorted(a["by_signal"].items(), key=lambda kv: -kv[1]["n"]):
        if key not in SIGNALS or d["n"] < aggregate.K:
            continue
        label = e(SIGNALS[key]["label"])
        link = f'<a href="{path}{slug(key)}/">{label}</a>' if key in indexable_signals else label
        sig_rows.append(f"<tr><td>{link}</td><td>{fmt_n(d['n'])}</td><td>{d['n'] / max(1, ov['n']) * 100:.0f}%</td></tr>")
    sig_table = ('<div class="tbl"><table><thead><tr><th>Signal</th><th>Properties</th><th>Share of published list</th></tr></thead><tbody>'
                 + "".join(sig_rows) + "</tbody></table></div>")
    zip_t = rows_table(ov["zip"][:10], "ZIP code")
    muni_t = rows_table(ov["muni"][:8], "City or town")
    units_t = rows_table(ov["units"], "Building size")
    own = a["by_signal"]
    def share(key):
        n = own.get(key, {}).get("n", 0)
        return f"{n / max(1, ov['n']) * 100:.0f}%" if n >= aggregate.K else None
    own_bits = [f"{share(x)} {t}" for x, t in (("absentee", "have an absentee owner"), ("out of state", "have an out-of-state owner"), ("investor owned", "appear investor-owned")) if share(x)]
    own_p = f"<p>Among the {fmt_n(ov['n'])} properties in the published list, " + ", ".join(own_bits) + ".</p>" if own_bits else ""
    faq = hub_faq(m, a)
    body = f"""<h1>{e(row['h1'])}</h1>
<p class="lead">{e(METRO_INTRO[k])}</p>
<div class="stat"><strong>{fmt_n(a['hot'])}</strong> properties in {e(m['city'])} carry at least one distress signal in public records, out of {fmt_n(a['count'])} parcels scored. As of {e(a['as_of'])}.</div>
<h2>Counts by signal</h2><p>The table counts properties in the published list of the highest-scoring {e(m['city'])} properties ({fmt_n(ov['n'])} today). A property can carry more than one signal, so rows overlap.</p>{sig_table}
<h2>Ownership and building mix</h2>{own_p}{units_t}
{('<h2>By ZIP code</h2>' + zip_t) if zip_t else ''}{('<h2>By city or town</h2>' + muni_t) if muni_t else ''}
<h2>How investors use these counts</h2><p>Most buyers use aggregates like these to choose where to research first: which signals are common in a market, how they overlap, and which areas deserve a closer look. Counts are a starting point for work with the county's own records, not a list of sellers.</p>
<h2>What the data does not show</h2><p>{e(METRO_LIMITS[k])}</p>
<h2>Where the data comes from</h2><p>{e(m['sources'][0].upper() + m['sources'][1:])}.</p>
{plan_card(row['id'], k)}
{faq_block(faq)}
<p class="small">{e(DISCLOSURE)}</p>
<section class="related"><h2>More on {e(m['city'])}</h2><ul>{''.join(f'<li><a href="{path}{slug(x)}/">{e(SIGNALS[x]["label"])} in {e(m["city"])}</a></li>' for x in indexable_signals)}<li><a href="/metros/">All metros</a></li><li><a href="/sell/{m['slug']}/">Thinking of selling a house in {e(m['city'])}?</a></li></ul></section>"""
    text = body.split('<section class="plan">')[0] + faq_block(faq)
    return {"kind": "inv-hub", "audience": "investor", "id": row["id"], "path": path, "title": row["title"], "meta": row["meta"], "h1": row["h1"],
            "html": body, "text_html": text, "faq": faq, "metro": k, "situation": "",
            "crumbs": [("Home", "/"), ("Metros", "/metros/"), (m["name"], path)],
            "links": [f"{path}{slug(x)}/" for x in indexable_signals] + ["/metros/", f"/sell/{m['slug']}/"],
            "lastmod": (a["updated"] or a["as_of"])[:10], "graph_extra": [dataset_node(row["h1"], m, a, path)]}


def dataset_node(name, m, a, path):
    return {"@type": "Dataset", "name": name, "description": f"Aggregate counts of properties carrying public-record signals in {m['city']}, {m['st']}.",
            "url": "{SITE}" + path, "isAccessibleForFree": True, "creator": {"@id": "{SITE}/#business"},
            "temporalCoverage": a["as_of"], "spatialCoverage": {"@type": "Place", "name": m["name"]}}


def signal_faq(m, key, d, a):
    s = SIGNALS[key]
    return [
        (f"What counts as {s['label'].lower()} in {m['city']}?", s["define"]),
        (f"Does {s['label'].lower()} mean the owner wants to sell?", "No. It is a flag in a public record. Owners resolve many of these issues or keep the property, so use it as one input to your research, never as proof."),
        ("Where does this count come from?", f"The count is built from {m['sources']}. It is as of {a['as_of']}."),
        ("Why are some areas not listed?", f"Rows with fewer than {aggregate.K} properties are hidden so no count can point at a single house."),
    ]


def signal_page(k, key, a, siblings, others, page_map):
    m = METROS[k]
    s = SIGNALS[key]
    d = a["by_signal"][key]
    row = page_map[f"{k}-{slug(key)}"]
    path = f"/metros/{m['slug']}/{slug(key)}/"
    ov_n = a["overall"]["n"]
    also = [(SIGNALS[o]["label"], n) for o, n in d["also"] if o in SIGNALS]
    ranked = sorted((kk for kk, v in a["by_signal"].items() if kk in SIGNALS and v["n"] >= aggregate.K), key=lambda kk: -a["by_signal"][kk]["n"])
    rank = ranked.index(key) + 1 if key in ranked else None
    local_bits = []
    if rank:
        local_bits.append(f"In {m['city']} it is the number {rank} signal by count, out of {len(ranked)} signals with at least {aggregate.K} properties")
    if d["units"]:
        ub, un = d["units"][0]
        local_bits.append(f"{un / max(1, sum(n for _, n in d['units'])) * 100:.0f}% of the properties with a known building size are {ub}s" if False else f"the most common building size is {ub} ({fmt_n(un)} properties)")
    if d["zip"]:
        local_bits.append(f"the largest ZIP code, {d['zip'][0][0]}, holds {fmt_n(d['zip'][0][1])}")
    local_p = ("<p>" + e("; ".join(local_bits)) + ".</p>") if local_bits else ""
    also_p = ""
    if also:
        also_p = f"<p>Within this group, " + ", ".join(f"{fmt_n(n)} also carry the {e(lab.lower())} flag" for lab, n in also[:3]) + ".</p>"
    share = d["n"] / max(1, ov_n) * 100
    faq = signal_faq(m, key, d, a)
    zip_t, muni_t, units_t = rows_table(d["zip"][:10], "ZIP code"), rows_table(d["muni"][:8], "City or town"), rows_table(d["units"], "Building size")
    body = f"""<h1>{e(row['h1'])}</h1>
<p class="lead">{fmt_n(d['n'])} {e(s['noun'])} appear in the published {e(m['city'])} list as of {e(a['as_of'])}, {share:.0f}% of the {fmt_n(ov_n)} highest-scoring properties.</p>
<h2>What this signal means</h2><p>{e(s['define'])}</p>{local_p}{also_p}
<h2>Counts by building size</h2>{units_t or '<p>Not enough properties for a breakdown.</p>'}
{('<h2>Counts by ZIP code</h2>' + zip_t) if zip_t else ''}{('<h2>Counts by city or town</h2>' + muni_t) if muni_t else ''}
<h2>About the {e(m['city'])} data</h2><p>{e(METRO_INTRO[k])}</p>
<h2>How investors use it</h2><p>{e(s['use'])}</p>
<h2>Check the record yourself</h2><p>Before relying on any count, confirm the underlying record with the source office. For {e(m['city'])} that means checking the official records kept by {e(' or '.join(n for n, _ in m['offices']))}. Counts describe public-record flags in aggregate and change as owners and agencies update their records.</p>
<h2>What it does not show</h2><p>{e(s['limits'])} {e(METRO_LIMITS[k])}</p>
{plan_card(row['id'], k)}
{faq_block(faq)}
<p class="small">{e(DISCLOSURE)}</p>
<section class="related"><h2>Related</h2><ul><li><a href="/metros/{m['slug']}/">{e(m['city'])} distressed property overview</a></li>{''.join(f'<li><a href="/metros/{m["slug"]}/{slug(x)}/">{e(SIGNALS[x]["label"])} in {e(m["city"])}</a></li>' for x in siblings)}{''.join(f'<li><a href="/metros/{METROS[o]["slug"]}/{slug(key)}/">{e(s["label"])} in {e(METROS[o]["city"])}</a></li>' for o in others)}</ul></section>"""
    text = body.split('<section class="plan">')[0] + faq_block(faq)
    indexable = d["n"] >= aggregate.MIN_PAGE
    return {"kind": "inv-signal", "audience": "investor", "id": row["id"], "path": path, "title": row["title"], "meta": row["meta"], "h1": row["h1"],
            "html": body, "text_html": text, "faq": faq, "metro": k, "situation": "", "noindex": not indexable,
            "crumbs": [("Home", "/"), ("Metros", "/metros/"), (m["name"], f"/metros/{m['slug']}/"), (s["label"], path)],
            "links": [f"/metros/{m['slug']}/"] + [f"/metros/{m['slug']}/{slug(x)}/" for x in siblings] + [f"/metros/{METROS[o]['slug']}/{slug(key)}/" for o in others],
            "lastmod": (a["updated"] or a["as_of"])[:10], "graph_extra": [dataset_node(row["h1"], m, a, path)]}


def index_page(aggs, hubs, legacy_metros, page_map):
    row = page_map["metros-index"]
    cards = []
    for k in config.SEO_METROS:
        if k in hubs:
            m, a = METROS[k], aggs[k]
            cards.append(f'<article class="card"><h3><a href="/metros/{m["slug"]}/">{e(m["name"])}</a></h3><p>{fmt_n(a["hot"])} properties with a public-record signal, as of {e(a["as_of"])}.</p></article>')
    seo_slugs = {METROS[k]["slug"] for k in config.SEO_METROS}
    more = [(c, st, s) for c, st, s, h in (legacy_metros or []) if s not in seo_slugs and h]
    more_html = ("<h2>More metros</h2><ul>" + "".join(f'<li><a href="/metros/{s}/">{e(c)}, {e(st)}</a></li>' for c, st, s in more) + "</ul>") if more else ""
    body = f"""<h1>{e(row['h1'])}</h1>
<p class="lead">Public records show where tax balances, code cases, vacancy and ownership flags are concentrated. These pages give aggregate counts only, by metro and by signal, so you can choose where to research first.</p>
<h2>Metros with detailed counts</h2><div class="cards">{''.join(cards)}</div>{more_html}
<h2>How to read the counts</h2><p>A signal is a flag in a public record, not proof of distress or of any intent to sell. Counts come from the published list of highest-scoring properties in each metro and are shown with their as-of date. Areas with fewer than {aggregate.K} properties are never shown.</p>
{plan_card(row['id'], '')}
<p class="small">{e(DISCLOSURE)}</p>"""
    return {"kind": "inv-index", "audience": "investor", "id": row["id"], "path": "/metros/", "title": row["title"], "meta": row["meta"], "h1": row["h1"],
            "html": body, "text_html": body.split('<section class="plan">')[0], "faq": [], "crumbs": [("Home", "/"), ("Metros", "/metros/")],
            "links": [f"/metros/{METROS[k]['slug']}/" for k in hubs] + [f"/metros/{s}/" for _, _, s in more],
            "lastmod": max((a["updated"] or a["as_of"])[:10] for a in aggs.values()), "graph_extra": [{"@type": "CollectionPage", "name": row["h1"], "url": "{SITE}/metros/"}]}


def make_pages(legacy_metros=None):
    """Returns (pages, skipped). Metros without data (no agg.json or leads.json) or with a zero count get no investor pages
    (silent-empty guard)."""
    pm = pages_map()
    aggs = {k: a for k, a in agg_all().items() if a["hot"] > 0 and a["published"] > 0}
    pages, skipped = [], []
    wanted = {k: [key for key in SIGNALS if f"{k}-{slug(key)}" in pm and pm[f"{k}-{slug(key)}"]["phase"] == "P1"] for k in aggs}
    indexable = {k: [x for x in wanted[k] if aggs[k]["by_signal"].get(x, {}).get("n", 0) >= aggregate.MIN_PAGE] for k in aggs}
    for k, a in aggs.items():
        pages.append(hub_page(k, a, None, indexable[k], pm))
        for key in wanted[k]:
            d = a["by_signal"].get(key)
            if not d or d["n"] < aggregate.K:
                skipped.append((f"/metros/{METROS[k]['slug']}/{slug(key)}/", [f"signal count {d['n'] if d else 0} under {aggregate.K}"]))
                continue
            sibs = [x for x in indexable[k] if x != key][:2]
            others = [o for o in aggs if o != k and key in indexable[o]][:2]
            pages.append(signal_page(k, key, a, sibs, others, pm))
    if aggs:
        pages.append(index_page(aggs, aggs, legacy_metros, pm))
    return pages, skipped


import re as _re


def core_text(page):
    """Non-templated text of a signal page: without the shared 'about the data' and 'check the record' blocks and the FAQ."""
    from . import gate
    h = page["text_html"]
    h = _re.sub(r"<h2>About the .*?</p>", "", h, flags=_re.S)
    h = _re.sub(r"<h2>Check the record yourself</h2><p>.*?</p>", "", h, flags=_re.S)
    h = _re.sub(r'<section class="faq">.*', "", h, flags=_re.S)
    return gate.visible_text(h)
