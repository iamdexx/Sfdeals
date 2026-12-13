"""Write data/markets.json: the per-metro UI blocks the app loads at startup.

The two home markets, Sioux Falls (sf) and St. Louis (stl), have no metro config: their blocks are
built into index.html for the classic app. The Next app builds /m/<market> only from data/markets.json,
so their blocks are added here too (same text as the index.html built-ins) and both get a metro page."""
import json
from ..util import DATA
from .metros import METROS

# Copied from the MARKETS built-ins in index.html. Keep the two in sync.
# "key" is the classic app's localStorage slot for notes; Sioux Falls has always used "sfdeals".
# lookup is an HTML string with {tag}/{addr} placeholders (the Next app fills those in), not a JS function.
HOME = {
    "sf": {
        "key": "sfdeals", "name": "Sioux Falls", "st": "SD", "q": " Sioux Falls SD",
        "sigs": ["all", "sheriff", "tax", "citation", "absentee", "out of state"],
        "lookup": '<a href="https://beacon.schneidercorp.com/Application.aspx?AppID=94&amp;LayerID=887&amp;PageTypeID=2&amp;KeyValue={tag}" target="_blank">Beacon</a>',
        "title_cos": "DakotAbstract, First American, Midwest Land Title in Sioux Falls",
        "title_call": "DakotAbstract or First American Title",
        "law": "Never use an option agreement, only a purchase agreement. South Dakota treats options as broker work.",
        "groups": '"Sioux Falls Real Estate Investors", "SD Wholesale Deals"',
        "prefc": "<b>Pre-foreclosure</b>: bank has sued, sheriff sale is scheduled, owner can still sell before that date.",
        "sos": '<a href="https://sosenterprise.sd.gov/BusinessServices/Business/FilingSearch.aspx" target="_blank">SD SOS search</a>',
        "buyers_h": "Active cash buyers from sheriff sales",
        "buyers_note": "Investors who outbid the bank at Minnehaha sheriff sales. Look them up on the SD Secretary of State business search, call the registered agent, ask what they buy.",
        "buyers_empty": "No sheriff results loaded yet.",
        "repairs": "Repairs, Sioux Falls rough numbers per house: cosmetic 15-25k, kitchen+baths 35-50k, roof 12-18k, furnace+AC 8-12k, full gut 60-90k.",
        "sources": "city parcel layer, Minnehaha sheriff sales, city code citations, Minnehaha delinquent tax list (December), Lincoln County sheriff calendar",
        "contracts": "sd",
    },
    "stl": {
        "key": "sfdeals_stl", "name": "St. Louis", "st": "MO", "q": " St. Louis MO",
        "sigs": ["all", "pre-foreclosure", "trustee sale", "tax sale", "tax", "vacant", "condemned", "secure", "violation", "land tax", "absentee", "out of state"],
        "lookup": '<a href="https://www.stlouis-mo.gov/data/address-search/index.cfm?addr={addr}" target="_blank">City records</a> · '
                   '<a href="https://revenue.stlouisco.com/IAS/" target="_blank">County records (locator {tag})</a>',
        "title_cos": "Investors Title, Continental Title, Title Partners Agency, all in St. Louis",
        "title_call": "Investors Title or Continental Title",
        "law": "Missouri lets you assign your own purchase contract. Never advertise the house itself, only your contract, and tell the seller in writing that you may assign it.",
        "groups": '"St. Louis Real Estate Investors", "STL REIA", "St. Louis Wholesale Deals"',
        "prefc": "<b>Pre-foreclosure</b>: in the city, the lender records a successor trustee appointment first (the pre-foreclosure tag), then the trustee posts a sale notice in the newspaper about 20 days ahead, no court. The owner can still sell up to the sale day.",
        "sos": '<a href="https://bsd.sos.mo.gov/BusinessEntity/BESearch.aspx" target="_blank">MO SOS search</a>',
        "buyers_h": "Cash buyers",
        "buyers_note": 'There is no free public list of St. Louis sheriff sale buyers yet, so build your own. Every "We Buy Houses" sign and bandit sign is a buyer, and so is every LLC you see on recent sold listings in Zillow. Look up LLC owners on the Missouri Secretary of State site.',
        "buyers_empty": "",
        "repairs": "Repairs, St. Louis rough numbers per house: cosmetic 15-25k, kitchen+baths 30-50k, roof 10-18k, furnace+AC 8-12k, tuckpointing 5-15k, full gut 60-100k.",
        "sources": "city assessor parcel layer (owner, mailing address, tax balance, vacant building year), city vacant building registry, city building division inspections (condemnations, notices to secure, violation letters), sheriff land tax sale list when posted, county parcel layer (owner occupancy flag), county 2022 vacancy survey, county tax sale leftovers (post third sale and trustee parcels), trustee foreclosure sale report (SouthLaw), city Recorder of Deeds index (successor trustee appointments, notices of sale)",
        "contracts": "mo",
    },
}


def run():
    out = {k: {"key": "sfdeals_" + k, **m["ui"]} for k, m in METROS.items() if m.get("ui")}
    for k, block in HOME.items():
        out.setdefault(k, dict(block))  # a future sf/stl metro config with its own ui block wins
    out = dict(sorted(out.items()))
    DATA.mkdir(exist_ok=True)
    (DATA / "markets.json").write_text(json.dumps(out, separators=(",", ":")))
    return len(out)
