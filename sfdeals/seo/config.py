"""ONE place for everything that is not decided yet: brand, domain, contact email.

Replace the three placeholders below once Deaven picks them. Nothing else in the repo needs to change:
canonical URLs, sitemap, robots, JSON-LD and page text all read from here.
"""
import re

# --- the three things to fill in ---------------------------------------------------------------
BRAND = "[BRAND]"
DOMAIN = "[DOMAIN]"                  # bare host, no scheme, e.g. "example.com"
CONTACT_EMAIL = "[CONTACT EMAIL]"    # public inbox shown on seller pages, e.g. "hello@example.com"
# -----------------------------------------------------------------------------------------------

APP_URL = "https://sfdeals.vercel.app"   # the CRM app (investor call to action)
CONTENT_DATE = "2026-12-11"              # bump when seller copy changes; used as sitemap <lastmod> for static pages

# Publish pre-foreclosure seller pages? Off by default: the audience is the most vulnerable and several
# states regulate foreclosure-related home purchase services. Ad Pilot's plan holds them until counsel review.
PUBLISH_FORECLOSURE_PAGES = False

# Investor pages (/metros/ index, five hubs, signal pages). Aggregates only; needs data/<key>/leads.json or agg.json.
PUBLISH_INVESTOR_PAGES = True

# Which phase of pages to publish: 1 = 12 situation pages + 5 metro hubs; 2 = adds the other 13 situation pages,
# 6 situation guides and the guides index. Phase 3 (pre-foreclosure, Orange County) is held for compliance review.
PUBLISH_PHASE = 2

# Name of the person who reviewed pre-foreclosure copy; the gate refuses to publish those pages without it.
FORECLOSURE_REVIEWED_BY = ""

# Skip-trace claims ("N traces included", provider names) stay off until the provider's resale terms are cleared in writing
# (W2 in the billing spec). Pricing cards always show plan name and price, read from billing/config.json.
SHOW_TRACE_CLAIMS = False

# Public SEO metros only. Orange County stays out of every public page.
SEO_METROS = ("sf", "stl", "phx", "tpa", "clt")

PLACEHOLDER = re.compile(r"\[(BRAND|DOMAIN|CONTACT EMAIL)\]")


def is_placeholder(value):
    return bool(PLACEHOLDER.fullmatch(value.strip())) or value.strip().startswith("[")


def canonical_base(deploy_url=None):
    """Base URL for canonicals, sitemap and schema.
    A real DOMAIN wins (single config change). While DOMAIN is a placeholder, use the deploy URL passed on the
    command line (today https://deals-site.pages.dev), and fall back to the placeholder host."""
    if not is_placeholder(DOMAIN):
        return "https://" + DOMAIN.strip().strip("/")
    if deploy_url:
        return deploy_url.rstrip("/")
    return "https://" + DOMAIN


def placeholders_left():
    """Names of config placeholders that still need a value."""
    return [n for n, v in (("BRAND", BRAND), ("DOMAIN", DOMAIN), ("CONTACT_EMAIL", CONTACT_EMAIL)) if is_placeholder(v)]
