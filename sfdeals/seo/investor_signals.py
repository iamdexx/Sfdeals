"""Hand-written definitions for each public-record signal shown on investor pages.
A signal is a flag in a public record. It is not proof of distress or of any intent to sell."""

SIGNALS = {
    "absentee": {
        "label": "Absentee owner", "noun": "absentee-owned properties",
        "define": "The county record sends the tax bill to an address other than the property itself.",
        "use": "Investors rarely act on this flag alone. They tend to pair it with a second signal, such as a tax balance or an open code case, to decide which areas to research first.",
        "limits": "Where a bill is mailed says nothing about whether an owner wants to sell. Many absentee owners are landlords or families who are content with the property.",
    },
    "out of state": {
        "label": "Out-of-state owner", "noun": "properties with an out-of-state owner",
        "define": "The owner's mailing address in the county record is in a different state from the property.",
        "use": "Out-of-state ownership is a research filter. Buyers who work with remote owners often look at it next to condition, tax or code signals, and plan their outreach around the owner's time zone and preferences.",
        "limits": "A mailing address can reflect an old record or a property manager. The flag does not show intent to sell and should be verified before any contact.",
    },
    "investor owned": {
        "label": "Investor-owned", "noun": "investor-owned properties",
        "define": "The ownership record suggests an entity or an owner holding several parcels.",
        "use": "Some buyers study this group to understand how much of an area is held as rental stock.",
        "limits": "The classification is inferred from record patterns and can be wrong.",
    },
    "tax delinquent": {
        "label": "Tax delinquent", "noun": "tax delinquent properties",
        "define": "The county's tax record shows a property tax balance that is past due.",
        "use": "Investors use delinquency data to see where unpaid balances cluster, and many treat it as a reason to look closer, not a reason to call.",
        "limits": "Balances change as owners pay, set up plans or settle estates. The record on any given day may already be out of date.",
    },
    "delinquent tax": {
        "label": "Delinquent tax, lien list", "noun": "properties on the delinquent tax lien list",
        "define": "The county treasurer's published list includes the parcel for unpaid property taxes, and a lien was or will be offered at auction.",
        "use": "Buyers studying Arizona tax liens use the list to size the market and to see which areas carry the most delinquent parcels.",
        "limits": "A lien is a claim for unpaid taxes. It is not a sale of the property, and a parcel can leave the list when taxes are paid.",
    },
    "tax lien unsold": {
        "label": "Unsold tax lien", "noun": "properties with an unsold tax lien",
        "define": "The treasurer's records show a tax lien that was offered at auction and not purchased, so the county holds it.",
        "use": "This is one of the narrower lists in Maricopa County, and investors look at how it is distributed across the county.",
        "limits": "Holding a lien does not change who owns the house. Redemption rules are set by state law and an attorney can explain how they apply.",
    },
    "tax sale": {
        "label": "Tax sale", "noun": "properties offered at tax sale",
        "define": "The county or city has offered the parcel at a tax sale, or it is on a sale-related list such as leftovers after a third offering.",
        "use": "Investors use tax sale lists to understand where long-running tax balances sit, and which rules apply to each sale type.",
        "limits": "Each sale type has its own rules for buyers and owners. Check the official notice for any parcel before relying on a count.",
    },
    "pre-foreclosure": {
        "label": "Pre-foreclosure filing", "noun": "properties with a pre-foreclosure filing",
        "define": "The Recorder of Deeds index shows a recorded filing, such as a successor trustee appointment or notice of sale, linked to the parcel.",
        "use": "Recorded filings can precede public notices by several weeks, so investors watch counts to see how the pipeline of filings is changing.",
        "limits": "A filing is a step in a process that many owners resolve. It is not proof the property will be sold, and owners have options. Counts here are for research, and contact rules apply.",
    },
    "trustee sale": {
        "label": "Trustee sale", "noun": "properties with a scheduled trustee sale",
        "define": "A public Missouri trustee sale report lists the parcel with a scheduled sale date.",
        "use": "Investors watch scheduled sale counts to see how many auctions are on the calendar in a given period.",
        "limits": "Sales are frequently postponed, cancelled or resolved. A scheduled date is not an outcome.",
    },
    "sheriff": {
        "label": "Sheriff sale", "noun": "properties with a sheriff sale",
        "define": "A sheriff foreclosure sale notice lists the property.",
        "use": "Counts are used to track the volume of foreclosure sales.",
        "limits": "The number is small and changes with each notice.",
    },
    "vacant": {
        "label": "Vacant", "noun": "vacant properties",
        "define": "The parcel appears on a city vacant building registry or a county vacancy survey.",
        "use": "Buyers who rehab or hold vacant buildings use the counts to see where vacancy is concentrated.",
        "limits": "Registries and surveys are snapshots. A building may have been occupied, sold or demolished since the record was made, and some surveys are several years old.",
    },
    "condemned": {
        "label": "Condemned", "noun": "condemned properties",
        "define": "The city building division has condemned the structure according to its inspection records.",
        "use": "Investors use these counts to understand where buildings are in the worst condition, and to plan how much rehab or demolition work an area may involve.",
        "limits": "Condemnation status can change when an owner repairs, secures or demolishes the building. Always confirm with the city.",
    },
    "code violation": {
        "label": "Code violation", "noun": "properties with a code violation",
        "define": "The city building division has issued a violation letter on the parcel within the last 18 months.",
        "use": "Investors use violation counts to see where maintenance problems cluster, which can point to a rehab opportunity.",
        "limits": "Violations range from trash to structural problems and many are resolved quickly. A count says little about how serious any single item is.",
    },
    "citation": {
        "label": "Code citation", "noun": "properties with code citations",
        "define": "City code enforcement has issued one or more citations on the parcel, for matters such as vegetation or health nuisance complaints.",
        "use": "Citation counts show where enforcement activity is concentrated, which investors compare with tax and ownership data.",
        "limits": "Many citations concern minor upkeep. A repeated citation is more informative than a single one, and neither shows intent to sell.",
    },
    "notice to secure": {
        "label": "Notice to secure", "noun": "properties with a notice to secure",
        "define": "The city has asked the owner to secure an unoccupied building against entry.",
        "use": "Used to understand how many unoccupied buildings are drawing city attention.",
        "limits": "The notice is cleared once the building is secured.",
    },
    "open nuisance case": {
        "label": "Open nuisance case", "noun": "properties with an open nuisance case",
        "define": "City code enforcement lists an open nuisance case, such as overgrowth or debris, on the parcel.",
        "use": "Buyers compare nuisance case counts across areas to gauge where upkeep is a challenge.",
        "limits": "Nuisance cases are usually minor and are closed once the issue is corrected.",
    },
    "open housing code case": {
        "label": "Open housing code case", "noun": "properties with an open housing code case",
        "define": "City code enforcement lists an open housing case, which concerns the condition of the building itself.",
        "use": "Housing cases are a stronger condition signal than nuisance cases, and investors read them alongside ownership data.",
        "limits": "Open cases may be resolved at any time, and a count does not describe the work involved.",
    },
    "order to demolish": {
        "label": "Order to demolish", "noun": "properties with a demolition order",
        "define": "City code enforcement has issued an order to demolish the structure.",
        "use": "This is a very small, serious group, and is mostly relevant to land buyers.",
        "limits": "Owners often have rights to repair or appeal. An order is not the same as a completed demolition.",
    },
    "condition poor": {
        "label": "Poor condition", "noun": "properties rated in poor condition",
        "define": "The county appraiser's own field inspection rated the building as Poor.",
        "use": "Investors use the appraiser's rating to find areas where older, run-down stock is concentrated, then confirm condition in person.",
        "limits": "Ratings come from periodic inspections and may be old. They are not an inspection report.",
    },
    "quit claim": {
        "label": "Quit claim transfer", "noun": "properties with a recent quit claim transfer",
        "define": "A quit claim deed was recorded on the parcel in the last two years.",
        "use": "Quit claim deeds are common in family transfers and estate planning, so investors treat them as context rather than a distress signal.",
        "limits": "Most quit claim deeds are ordinary transfers between relatives or into a trust. The flag does not describe the reason for the transfer.",
    },
    "estate": {
        "label": "Estate or guardian deed", "noun": "properties with an estate or guardian deed",
        "define": "A personal representative or guardian deed was recorded on the parcel in the last two years.",
        "use": "Used to understand how many properties recently passed through an estate.",
        "limits": "These deeds are the end of a legal process, and the heirs may already have decided what to do.",
    },
}

# investor-facing metro facts (hand-written; no data from data/)
METRO_INTRO = {
    "sf": "Sioux Falls is a compact market, and public records cover the city parcel layer, county delinquent tax lists, city code citations and sheriff sale notices. Counts here are small compared with larger metros, which is why every row is shown only when it is large enough to protect individual owners.",
    "stl": "St. Louis has the deepest record set among our metros: the city vacant building registry, building division inspections, tax balances, county tax sale lists, trustee sale reports and recorded pre-foreclosure filings. The city and St. Louis County are separate governments, so counts are reported for both together.",
    "phx": "Phoenix data comes from the Maricopa County Assessor and the County Treasurer's delinquent tax and state-held lien lists. That makes it a tax-focused market, with ownership signals such as absentee and out-of-state owners. It does not include code or vacancy records.",
    "tpa": "Tampa data comes from the Hillsborough County Property Appraiser, which includes homestead status, building condition ratings and deed types. It carries no tax delinquency or code records, so signals here describe ownership, condition and recent transfers.",
    "clt": "Charlotte data combines the Mecklenburg County ownership layer with City of Charlotte code enforcement cases, including nuisance cases, housing code cases and demolition orders. It has no tax or vacancy signals, and most records fall under the city of Charlotte rather than separate towns.",
}
METRO_LIMITS = {
    "sf": "Sioux Falls records carry no property value or year built, so those statistics are not shown. The county delinquent tax list is published once a year and the sheriff sale notices are limited.",
    "stl": "Some St. Louis County vacancy data comes from a 2022 survey. The city and county are reported together, and tax sale and trustee sale lists change often.",
    "phx": "Phoenix counts come from the highest-scoring published properties, so counts by signal can understate the full market. The data has no pre-foreclosure, vacancy or code records.",
    "tpa": "Tampa counts come from the highest-scoring published properties, so they can understate the full market. The data has no tax delinquency, pre-foreclosure, vacancy or code records.",
    "clt": "Charlotte records have no ZIP code field, so counts by ZIP are not available. The data has no tax, vacancy or foreclosure records.",
}
