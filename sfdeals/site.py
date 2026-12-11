"""Build the public marketing/SEO site into site/: one page per metro and per signal, with live counts
from data/<market>/leads.json. Static, no framework. python -m sfdeals.site"""
import datetime as dt
import html
import json
import re
import shutil
from collections import Counter
from pathlib import Path
from .markets import MARKETS
from .util import ROOT

OUT = ROOT / "site"
APP = "https://sfdeals.vercel.app"
BRAND = "Deals"
SIGNAL_COPY = {
    "pre-foreclosure": ("Pre-foreclosure", "The lender has recorded a successor trustee or a notice of sale. The newspaper notice and auction usually follow in 3 to 8 weeks. The owner can still sell."),
    "trustee sale": ("Trustee sale scheduled", "A foreclosure auction date is set. Two to four weeks of lead time to reach the owner."),
    "tax sale": ("Tax sale", "The county has already offered the parcel at tax sale, or it is headed there. Years of unpaid taxes."),
    "tax delinquent": ("Tax delinquent", "Property tax balance more than a year behind."),
    "delinquent tax": ("Delinquent tax, lien list", "On the county treasurer's delinquent list; the lien was or will be sold at auction."),
    "tax lien unsold": ("Tax lien unsold, state held", "Nobody bought the lien at auction. The most distressed parcels on the list."),
    "vacant": ("Vacant building", "On the city's vacant building registry or the county vacancy survey."),
    "condemned": ("Condemned", "The building division has condemned the structure."),
    "code violation": ("Code violations", "Open building code violation letters in the last 18 months."),
    "sheriff": ("Sheriff sale", "Mortgage foreclosure sale scheduled with the sheriff."),
    "citation": ("Code citations", "City code enforcement citations on the property."),
    "condition poor": ("Condition poor", "The appraiser's own field inspection rated the building Poor."),
    "estate": ("Estate transfer", "Personal representative or guardian deed in the last 2 years. Heirs who may want out."),
    "quit claim": ("Quit claim transfer", "Quit claim deed in the last 2 years, often a family or distress transfer."),
    "absentee": ("Absentee owner", "The tax bill goes somewhere other than the house."),
    "out of state": ("Out of state owner", "The owner's mailing address is in another state."),
}
# Central label map (Python twin of SFDMetro.human() in metro-template.js): every status or internal key printed on a public page
# goes through human(). Known keys get a plain label ("" hides it); unknown snake_case keys become Title-cased words, never the raw key.
LABELS = {"not_run": "Not checked yet", "ok": "Up to date", "stale": "Out of date", "unavailable": "Unavailable", "partial": "Partly updated",
          "failed": "Update failed", "tag_only": "", "optional": "", "unverified": "Not verified", "research_only": ""}
INTERNAL_SENTENCE = re.compile(r"parked|docs/|\.md\b|\bTODO\b|\bFIXME\b|_[a-z]{2}\b", re.I)


def human(s):
    s = str(s if s is not None else "").strip()
    if not s or s in ("None", "undefined", "null", "NaN"):
        return ""
    if s in LABELS:
        return LABELS[s]
    if "_" in s and " " not in s:
        t = s.replace("_", " ").strip()
        return t[:1].upper() + t[1:]
    return s


def clean_sources(txt):
    """The 'where the data comes from' text is written for engineers (market config). Public pages drop sentences that point at
    internal docs or say a layer is parked; what remains is the list of sources actually used."""
    parts = re.split(r"(?<=[.;])\s+", str(txt or "").strip())
    return " ".join(p for p in parts if p and not INTERNAL_SENTENCE.search(p)).strip()


STATE = {"sf": ("Sioux Falls", "SD"), "stl": ("St. Louis", "MO"), "phx": ("Phoenix", "AZ"), "tpa": ("Tampa", "FL")}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def page(title, desc, body, path, canonical):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}"><link rel="canonical" href="{canonical}">
<meta property="og:title" content="{html.escape(title)}"><meta property="og:description" content="{html.escape(desc)}">
<style>body{{margin:0;background:#0f1115;color:#f2f4f8;font:17px/1.5 -apple-system,system-ui,sans-serif}}main{{max-width:760px;margin:0 auto;padding:24px 16px 60px}}a{{color:#3ddc84}}
h1{{font-size:30px;line-height:1.2;margin:8px 0}}h2{{font-size:22px;margin:28px 0 8px}}.big{{font-size:44px;font-weight:700;color:#3ddc84}}.mut{{color:#8b93a3}}
.card{{background:#1a1d24;border:1px solid #2a2f3a;border-radius:12px;padding:14px 16px;margin:10px 0}}.cta{{display:inline-block;background:#3ddc84;color:#000;font-weight:700;padding:12px 18px;border-radius:10px;text-decoration:none;margin:10px 0}}
table{{width:100%;border-collapse:collapse}}td,th{{text-align:left;padding:8px 4px;border-bottom:1px solid #2a2f3a}}nav a{{margin-right:14px}}</style></head>
<body><main><nav><a href="/">Home</a><a href="/metros/">Metros</a><a href="{APP}">Open the app</a></nav>{body}
<p class="mut" style="margin-top:40px">Public records only. Not a consumer report, not for credit, tenant or employment screening. Call rules: honor Do Not Call requests.</p></main></body></html>"""


NOT_FOUND = """<h1>Page not found</h1><p>That page doesn't exist or has moved.</p><p><a class="cta" href="/">Go to the home page</a> <a href="/metros/">See all metros</a></p>"""


def signal_counts(leads):
    c = Counter()
    for l in leads:
        seen = set()
        for w in l.get("why", []):
            for key in SIGNAL_COPY:
                if key in w and key not in seen:
                    seen.add(key); c[key] += 1
    return c


def build():
    OUT.mkdir(exist_ok=True)
    (OUT / "metros").mkdir(exist_ok=True)
    urls, metro_rows = [], []
    today = dt.date.today().isoformat()
    for key, m in MARKETS.items():
        f = ROOT / "data" / key / "leads.json"
        if not f.exists():
            continue
        d = json.loads(f.read_text())
        leads = d.get("leads", [])
        city, st = (m["ui"]["name"], m["ui"]["st"]) if m.get("ui") else STATE.get(key, (m["name"], ""))
        counts = signal_counts(leads)
        mslug = slug(f"{city} {st}")
        mdir = OUT / "metros" / mslug
        mdir.mkdir(parents=True, exist_ok=True)
        updated = d.get("updated", "")[:16].replace("T", " ") + " UTC"
        rows = "".join(f'<tr><td><a href="/metros/{mslug}/{slug(k)}/">{html.escape(SIGNAL_COPY[k][0])}</a></td><td>{v:,}</td></tr>' for k, v in counts.most_common())
        empty = not d.get("hot", 0) and not counts   # nothing to show yet: a short, honest page instead of "0 houses" and an empty table
        stat = (f"""<div class="card"><div class="big">{d.get('hot', 0):,}</div><div>houses with a real distress signal right now<br><span class="mut">updated {updated}, refreshed every 2 hours from public records</span></div></div>"""
                if not empty else f"""<div class="card"><div>We're still adding public distress records for {city}. Check back soon, or open the app to see what's available now.</div></div>""")
        by_sig = f"<h2>By signal</h2><table>{rows}</table>" if rows else ""
        body = f"""<p class="mut">{city}, {st}</p><h1>Distressed property leads in {city}, {st}</h1>
{stat}
<a class="cta" href="{APP}/?m={key}">Open the {city} list</a>
{by_sig}
<h2>Where the data comes from</h2><p class="mut">{html.escape(clean_sources((m.get('ui') or m).get('sources', '')))}</p>
<h2>How wholesalers use it</h2><p>Call the owners most likely to sell, agree on a price in writing, assign the contract to a cash buyer. The app holds your call list steady, logs every call, and gives you the follow-up date. Phone numbers are added on demand with prepaid skip trace credits.</p>"""
        title = f"{city} {st} distressed property leads: {d.get('hot', 0):,} houses, updated every 2 hours" if not empty else f"{city} {st} distressed property leads"
        desc = (f"Pre-foreclosure, tax sale, vacant and absentee owner leads in {city}, {st} from public records, refreshed every 2 hours. {d.get('hot', 0):,} houses with a distress signal today." if not empty
                else f"Distressed property leads in {city}, {st} from public records. Records are being added.")
        html_page = page(title, desc, body, f"/metros/{mslug}/", f"{{SITE}}/metros/{mslug}/")
        if empty:
            html_page = html_page.replace("<head>", '<head><meta name="robots" content="noindex">', 1)
        (mdir / "index.html").write_text(html_page)
        if not empty:
            urls.append(f"/metros/{mslug}/")
        metro_rows.append((city, st, mslug, d.get("hot", 0)))
        for k, v in counts.items():
            name, blurb = SIGNAL_COPY[k]
            sdir = mdir / slug(k)
            sdir.mkdir(exist_ok=True)
            sample = [l for l in leads if any(k in w for w in l.get("why", []))][:5]
            ex = "".join(f'<tr><td>{html.escape(l["addr"].title())}</td><td>{html.escape((l.get("muni") or "").title())}</td><td>{l["score"]}</td></tr>' for l in sample)
            body = f"""<p class="mut"><a href="/metros/{mslug}/">{city}, {st}</a></p><h1>{html.escape(name)} properties in {city}, {st}</h1>
<div class="card"><div class="big">{v:,}</div><div>houses tagged "{html.escape(name.lower())}" right now<br><span class="mut">updated {updated}</span></div></div>
<p>{html.escape(blurb)}</p><a class="cta" href="{APP}/?m={key}">See the full list in the app</a>
<h2>Examples from the list</h2><table><tr><th>Address</th><th>City</th><th>Score</th></tr>{ex}</table>
<p class="mut">Owner names, mailing addresses and the full ranked list are in the app.</p>"""
            title = f"{name} properties in {city}, {st}: {v:,} today"
            desc = f"{v:,} {name.lower()} houses in {city}, {st} from public records, updated every 2 hours. {blurb}"
            (sdir / "index.html").write_text(page(title, desc, body, f"/metros/{mslug}/{slug(k)}/", f"{{SITE}}/metros/{mslug}/{slug(k)}/"))
            urls.append(f"/metros/{mslug}/{slug(k)}/")
        # seller landing page per metro
        sdir = OUT / "sell" / mslug
        sdir.mkdir(parents=True, exist_ok=True)
        # Calm seller copy: no urgency, no hardship hooks, no promises on speed, price or closing date.
        sell = f"""<p class="mut">{city}, {st}</p><h1>Thinking about selling your {city} house? Start with a conversation.</h1>
<p>Every homeowner's situation is different, and there's no right timeline but your own. If you're thinking about selling a house in {city}, you can share a few details below. We'll follow up to learn about the property and explain how an as-is sale could work, including what to expect and what questions to ask.</p>
<p>An as-is sale usually means no repairs, no cleaning and no showings. Whether that's the right fit depends on your situation, and you're free to compare it with listing through an agent or any other option.</p>
<p>There's no obligation to accept any offer, and you can stop the conversation at any time. Before making a decision, consider talking with a licensed real estate professional, an attorney, a tax professional, or a HUD-approved housing counselor. Housing counselors offer free or low-cost, independent guidance.</p>
<form class="card" method="post" action="/api/inbound" onsubmit="return send(event)">
<p class="mut">Share the property address and the best way to reach you. Add anything about the house or your timing if you'd like. We'll follow up at a pace that suits you. Sending this form doesn't commit you to anything.</p>
<input type="hidden" name="market" value="{key}"><input type="text" name="website" style="display:none" tabindex="-1" autocomplete="off">
<label>Property address<br><input name="address" required placeholder="Street address, {city}"></label><br>
<label>Your name<br><input name="name" placeholder="First and last"></label><br>
<label>Phone<br><input name="phone" type="tel" required placeholder="(555) 555-5555"></label><br>
<label>Email (optional)<br><input name="email" type="email"></label><br>
<label>Anything you'd like to share about the house or your timing? (optional)<br><textarea name="situation" rows="3"></textarea></label><br>
<label style="font-size:14px"><input type="checkbox" name="consent" value="1" required> You may call or text me about my property. Message and data rates may apply. Reply STOP to opt out.</label><br>
<button class="cta" type="submit">Send my details</button><div id="msg" class="mut"></div>
<p class="mut" style="font-size:13px;margin:4px 0 0">No obligation. Submitting this form does not guarantee an offer, a price or a closing date. Timelines and any offer depend on the property, its condition, title, and market conditions.</p></form>
<h2>Questions</h2>
<p><b>Do I have to sell if I send the form?</b><br>No. Sending the form only starts a conversation. You decide whether to continue, and you can stop at any time.</p>
<p><b>Do I need to make repairs or clean the house?</b><br>Not for an as-is sale. You can share the house as it is. If you'd prefer to repair and list it, that's a valid option too, and an agent can help you compare.</p>
<p><b>How quickly would I need to decide?</b><br>There's no deadline from us. Take the time you need, and talk it over with family or an advisor if that helps.</p>
<p><b>How is an offer determined?</b><br>A buyer typically looks at the property's condition, recent comparable sales and repair needs. You're welcome to get more than one opinion, including from a licensed agent or appraiser.</p>
<p><b>Who can help me understand my options?</b><br>A licensed real estate professional, a real estate attorney, a tax professional, or a HUD-approved housing counselor.</p>
<p><b>Can you advise me on taxes, an inherited property or a loan issue?</b><br>We can't give legal, tax or financial advice. A housing counselor, attorney or tax professional can walk you through the options specific to your situation.</p>
<style>input,textarea{{width:100%;box-sizing:border-box;background:#0f1115;color:#f2f4f8;border:1px solid #2a2f3a;border-radius:8px;padding:10px;font-size:16px;margin:4px 0 10px}}input[type=checkbox]{{width:auto}}label{{display:block}}</style>
<script>async function send(e){{e.preventDefault();const f=e.target,b=Object.fromEntries(new FormData(f).entries());b.consent=!!b.consent;const m=document.getElementById('msg');m.textContent='Sending...';
const r=await fetch('/api/inbound',{{method:'POST',headers:{{'content-type':'application/json'}},body:JSON.stringify(b)}});m.textContent=r.ok?"Thank you. We've got your details and will be in touch. If you'd rather not hear from us, just let us know.":'Something went wrong. Please try again later.';if(r.ok)f.reset();return false}}</script>"""
        (sdir / "index.html").write_text(page(f"Thinking about selling your {city}, {st} house?", f"Share a few details about your {city} house. We'll follow up to explain how an as-is sale could work. No obligation.", sell, f"/sell/{mslug}/", f"{{SITE}}/sell/{mslug}/"))
        urls.append(f"/sell/{mslug}/")
    fn = Path(__file__).parent / "pages_functions"
    if fn.exists():
        shutil.copytree(fn, OUT / "functions", dirs_exist_ok=True)
    metro_list = "".join(f'<div class="card"><a href="/metros/{s}/"><b>{c}, {st}</b></a> · {(f"{h:,} distressed houses" if h else "records being added")}</div>' for c, st, s, h in metro_rows)
    (OUT / "metros" / "index.html").write_text(page(f"{BRAND}: metros", "Every metro we cover, with live counts.", f"<h1>Metros</h1>{metro_list}<p class='mut'>Want your metro? Request it in the app.</p>", "/metros/", "{SITE}/metros/"))
    total = sum(h for *_, h in metro_rows)
    home = f"""<h1>Today's distressed owners, before anyone else calls them</h1>
<p>Public records in each metro, pulled every 2 hours: pre-foreclosure filings, tax liens, condemnations, vacant buildings, estate transfers. Ranked, with a phone-first call list that never reshuffles under you.</p>
<div class="card"><div class="big">{total:,}</div><div>houses with a distress signal across {len(metro_rows)} metros right now</div></div>
<a class="cta" href="{APP}">Open the app, free</a>
<h2>Metros</h2>{metro_list}
<h2>Why it beats a monthly list</h2><p>PropStream and the national list sellers refresh weekly or monthly from aggregators. We read the county's own records every 2 hours, so a successor trustee filed this morning is on your list this afternoon, weeks before the newspaper notice.</p>"""
    (OUT / "index.html").write_text(page(f"{BRAND}: distressed property leads updated every 2 hours", f"{total:,} distressed houses across {len(metro_rows)} metros, from public records, refreshed every 2 hours. Phone-first CRM for wholesalers.", home, "/", "{SITE}/"))
    urls.insert(0, "/")
    urls.insert(1, "/metros/")
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(f"<url><loc>{{SITE}}{u}</loc><lastmod>{today}</lastmod></url>" for u in urls) + "</urlset>")
    (OUT / "robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
    # 404.html is served with a real 404 status for unknown paths on static hosts (no soft-404 homepage)
    (OUT / "404.html").write_text(page(f"{BRAND}: page not found", "Page not found.", NOT_FOUND, "/404", "{SITE}/").replace("<head>", '<head><meta name="robots" content="noindex">', 1))
    return len(urls)


def finalize(site_url):
    """Replace the {SITE} placeholder once the deploy URL is known."""
    for f in OUT.rglob("*"):
        if f.is_file() and f.suffix in (".html", ".xml", ".txt"):
            f.write_text(f.read_text().replace("{SITE}", site_url.rstrip("/")))


if __name__ == "__main__":
    import sys
    n = build()
    finalize(sys.argv[1] if len(sys.argv) > 1 else APP)
    print(n, "pages ->", OUT)
