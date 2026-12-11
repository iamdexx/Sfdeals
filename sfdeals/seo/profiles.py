"""Static facts per public SEO metro. Names of local offices only; no deep links unless verified.
Nothing here is legal advice and nothing here names a property or an owner."""
import re

HUD_COUNSELOR_URL = "https://www.hud.gov/findacounselor"


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# key -> profile. `key` is the repo market key (data/<key>/leads.json).
METROS = {
    "sf": {
        "city": "Sioux Falls", "st": "SD", "state": "South Dakota", "county": "Minnehaha County",
        "area": "the Sioux Falls area, including Minnehaha and Lincoln counties",
        "tax_office": "Minnehaha County Treasurer", "records_office": "Minnehaha County Register of Deeds",
        "code_office": "City of Sioux Falls code enforcement", "court": "the circuit court that handles probate for Minnehaha County",
        "offices": [("City of Sioux Falls", "https://www.siouxfalls.gov/"), ("Minnehaha County", "https://www.minnehahacounty.gov/")],
        "sources": "the Sioux Falls city parcel layer, Minnehaha and Lincoln County sheriff foreclosure sale notices, City of Sioux Falls code enforcement citations and the Minnehaha County delinquent property tax list",
        "local": {
            "inherited-house": "Sioux Falls has long-held family homes in older neighborhoods as well as newer subdivisions, and heirs often live out of town. Probate for Minnehaha County estates goes through the local circuit court, and the Register of Deeds records transfers of title once an estate is settled.",
            "behind-on-property-taxes": "In Minnehaha County, unpaid property taxes are collected through the County Treasurer, and the county publishes a delinquent tax list. If you are unsure what is owed, the Treasurer's office can tell you the balance and the dates that apply to your parcel.",
            "code-violations": "In Sioux Falls, code enforcement cases usually begin with a complaint or an inspection and a written notice. Common items include overgrown vegetation, health nuisance complaints, exterior maintenance and unsafe structures. The notice names the issue and the date to respond.",
            "vacant-house": "A house that sits empty through a South Dakota winter carries extra risk: frozen pipes, snow load and insurance questions. Owners often want to know what a vacant property costs to keep, and what their options are for an empty house they do not plan to occupy.",
            "foreclosure": "Mortgage foreclosure sales in Minnehaha and Lincoln counties are conducted by the county sheriff and announced in a public notice. Your lender or servicer's letters state the dates that apply to your loan.",
            "tired-landlord": "Sioux Falls rentals range from single-family houses to small multi-unit buildings. Owners who live elsewhere, or who are simply ready to stop managing tenants, often ask whether a house with a lease in place can be sold.",
        },
    },
    "stl": {
        "city": "St. Louis", "st": "MO", "state": "Missouri", "county": "St. Louis City and St. Louis County",
        "area": "the City of St. Louis and surrounding St. Louis County",
        "tax_office": "St. Louis Collector of Revenue", "records_office": "St. Louis Recorder of Deeds",
        "code_office": "the City of St. Louis Building Division", "court": "the probate division of the circuit court",
        "offices": [("City of St. Louis", "https://www.stlouis-mo.gov/"), ("St. Louis City Collector of Revenue", "https://www.stlouis-mo.gov/government/departments/collector/")],
        "sources": "the City of St. Louis parcel and vacant building registry, Building Division inspections, city and county tax records, the Recorder of Deeds index and public Missouri trustee sale reports",
        "local": {
            "inherited-house": "St. Louis has many older brick homes and two-family buildings passed down through families. The City of St. Louis and St. Louis County are separate jurisdictions with separate offices, so heirs first need to know which one the property sits in.",
            "behind-on-property-taxes": "The City of St. Louis and St. Louis County each collect property taxes through their own offices, and each has its own process for unpaid balances and tax sales. Confirm which one applies to your address before you compare options.",
            "code-violations": "In the City of St. Louis, the Building Division issues violation letters, notices to secure and, in serious cases, condemnation orders. The letter lists each item and a response date, and it is worth reading closely before deciding what to do.",
            "vacant-house": "The City of St. Louis keeps a vacant building registry, and owners of registered vacant buildings can face inspections and fees. If you own an empty building, check whether it is on the registry and what the city expects of you.",
            "foreclosure": "In Missouri, many foreclosures are handled through a trustee sale announced in a public notice, and the Recorder of Deeds records the filings. The notice and your servicer's letters state the dates that apply to your loan.",
            "tired-landlord": "St. Louis has a large stock of rental duplexes and small multi-family buildings, and many owners live out of the area. Selling a rental often raises questions about tenants, leases and rental registration, which a local professional can answer for your address.",
        },
    },
    "phx": {
        "city": "Phoenix", "st": "AZ", "state": "Arizona", "county": "Maricopa County",
        "area": "Phoenix and the surrounding Maricopa County communities",
        "tax_office": "Maricopa County Treasurer", "records_office": "Maricopa County Recorder",
        "code_office": "City of Phoenix Neighborhood Services", "court": "the Maricopa County Superior Court probate division",
        "offices": [("Maricopa County Treasurer", "https://treasurer.maricopa.gov/"), ("City of Phoenix", "https://www.phoenix.gov/")],
        "sources": "the Maricopa County Assessor parcel layer and the Maricopa County Treasurer's delinquent tax and state-held lien lists",
        "local": {
            "inherited-house": "Many Phoenix-area homes are inherited by relatives who live in another state. Estates for Maricopa County properties go through the Maricopa County Superior Court, and heirs often ask how to handle a house from a distance.",
            "behind-on-property-taxes": "In Arizona, unpaid property taxes can lead a county to sell a tax lien, which is a claim against the property, to an investor. The Maricopa County Treasurer's website shows the status and amounts for a parcel, and is the best place to confirm your own balance.",
            "code-violations": "Phoenix Neighborhood Services handles property maintenance and zoning complaints in the city. A notice lists what needs to be corrected and by when. Neighboring cities in the Valley, such as Mesa or Glendale, have their own code offices.",
            "vacant-house": "A vacant house in the Phoenix heat needs attention: summer temperatures, monsoon storms and unattended landscaping can all cause damage or complaints. Owners often ask what an empty property costs to maintain, and what their choices are.",
            "foreclosure": "Arizona foreclosures commonly proceed through a trustee's sale announced by public notice. Your lender or servicer's letters state the dates that apply to your loan, and a HUD-approved counselor can explain what they mean.",
            "tired-landlord": "Phoenix has a very large rental market, with many single-family rentals owned by people who live elsewhere. Owners who are ready to step back from managing tenants often ask how selling a house with tenants in place works.",
        },
    },
    "tpa": {
        "city": "Tampa", "st": "FL", "state": "Florida", "county": "Hillsborough County",
        "area": "Tampa and the surrounding Hillsborough County communities",
        "tax_office": "Hillsborough County Tax Collector", "records_office": "Hillsborough County Clerk of the Circuit Court",
        "code_office": "City of Tampa code enforcement", "court": "the Hillsborough County probate court",
        "offices": [("Hillsborough County", "https://www.hillsboroughcounty.org/"), ("City of Tampa", "https://www.tampa.gov/")],
        "sources": "the Hillsborough County Property Appraiser parcel records, including homestead status, building condition ratings and deed types",
        "local": {
            "inherited-house": "Tampa-area homes are often inherited from family members who retired to Florida, and the heirs may live elsewhere. Probate for Hillsborough County estates goes through the county's probate court, and the Property Appraiser's records show how a property is currently titled.",
            "behind-on-property-taxes": "In Florida, unpaid property taxes can result in the county selling a tax certificate on the property. The Hillsborough County Tax Collector can tell you what is owed and which dates apply to your parcel.",
            "code-violations": "The City of Tampa and Hillsborough County each run code enforcement for their own areas. Notices describe the issue, such as unsafe structures, overgrowth or unpermitted work, and the date by which it must be addressed.",
            "vacant-house": "A vacant Florida house faces heat, humidity, storm exposure and insurance questions. Owners often ask whether an empty home needs special coverage and what it costs to keep it in order while they decide what to do.",
            "foreclosure": "Florida foreclosures are generally handled through the courts, which means filings appear in the county Clerk of the Circuit Court's records. A HUD-approved counselor can explain your lender's notices at no cost.",
            "tired-landlord": "The Tampa Bay rental market includes many single-family homes owned by out-of-area investors and retirees. Owners who want to stop managing a rental often ask about selling with tenants in place or after a lease ends.",
        },
    },
    "clt": {
        "city": "Charlotte", "st": "NC", "state": "North Carolina", "county": "Mecklenburg County",
        "area": "Charlotte and the surrounding Mecklenburg County communities",
        "tax_office": "Mecklenburg County Tax Collector", "records_office": "Mecklenburg County Register of Deeds",
        "code_office": "City of Charlotte code enforcement", "court": "the Mecklenburg County Clerk of Superior Court (estates)",
        "offices": [("Mecklenburg County Tax Collector", "https://tax.mecknc.gov/"), ("City of Charlotte", "https://charlottenc.gov/")],
        "sources": "the Mecklenburg County ownership layer and City of Charlotte code enforcement cases, including nuisance, housing and demolition orders",
        "local": {
            "inherited-house": "Charlotte's older neighborhoods have many family-held homes, and heirs frequently live in other states. Estates in Mecklenburg County go through the Clerk of Superior Court, and the Register of Deeds records the transfer of title.",
            "behind-on-property-taxes": "In Mecklenburg County, property taxes are collected by the County Tax Collector. If you have fallen behind, the Tax Collector's office can confirm what is owed and explain the collection steps that apply to your parcel.",
            "code-violations": "Charlotte code enforcement handles both nuisance cases, such as overgrowth or debris, and housing code cases about the condition of the building. A notice lists the items and the date to respond, and the city's records show whether a case is open.",
            "vacant-house": "An empty house in Charlotte can draw nuisance complaints if the yard or exterior is not kept up. Owners of vacant properties often ask what the city expects of them, and what their options are if they do not plan to return.",
            "foreclosure": "North Carolina foreclosures typically proceed through a hearing before the Clerk of Superior Court, followed by a public sale notice. Your servicer's letters state the dates that apply to your loan, and a HUD-approved counselor can explain them for free.",
            "tired-landlord": "Charlotte has a large and growing rental market, with many houses owned by investors who live out of state. Owners who are ready to stop managing tenants often ask how selling a rental house with a lease in place works.",
        },
    },
}

for _k, _m in METROS.items():
    _m["key"] = _k
    _m["slug"] = slug(f"{_m['city']} {_m['st']}")
    _m["name"] = f"{_m['city']}, {_m['st']}"
