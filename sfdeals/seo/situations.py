"""Shared (all-metro) copy for each seller situation. Calm, plain, no urgency, no promises about speed or price,
no legal, tax or financial advice. {fields} come from profiles.METROS, so each page names its own local offices."""

SITUATIONS = {
    "inherited-house": {
        "label": "Inherited house", "noun": "an inherited house", "short": "Inherited a house",
        "card": "You inherited a property and are weighing keep, rent or sell.",
        "intro": "Inheriting a house in {city} often arrives at a hard time and with a long list of unknowns. There is no required timeline from us. This page explains the common choices for {county} owners so you can compare them at your own pace.",
        "involves": [
            "Confirming who has legal authority to sell, which usually runs through {court} and the estate process.",
            "Keeping up utilities, insurance and basic maintenance on the {city} property while decisions are made.",
            "Weighing a few paths for a house in {county}: keep it, rent it, list it with an agent, or sell it as is.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "Who has legal authority to sign for the estate, and has {court} confirmed it?",
            "Are there other heirs who need to agree before the {city} house is sold?",
            "What does the property still owe the {tax_office} or a lender, such as back taxes or a mortgage?",
        ],
        "pro": "an estate attorney and a tax professional",
        "faq": [
            ("Do I have to sell an inherited house right away?",
             "No. Nothing about inheriting a house in {state} requires an immediate sale. Insurance, utilities and property taxes continue while you decide, so it helps to know what they add up to each month."),
            ("What does an as-is sale mean for an inherited house?",
             "A buyer takes the {city} house as it stands, so no repairs, clean-out or staging fall to you. It is one option among several, and setting it beside a {county} agent listing shows whether the trade-offs suit you."),
            ("Who can help me understand probate and taxes?",
             "An estate attorney can explain the legal steps in {state}, and a tax professional can explain how an inherited property may be treated for taxes. We do not give legal, tax or financial advice."),
        ],
    },
    "behind-on-property-taxes": {
        "label": "Behind on property taxes", "noun": "a house with unpaid property taxes", "short": "Behind on property taxes",
        "card": "Property taxes are past due and you want to understand your choices.",
        "intro": "Falling behind on property taxes happens for many reasons, from a change in income to an estate that was never settled. If that is where you are in {city}, this page lays out the usual options under {state} rules so you can compare them calmly.",
        "involves": [
            "A balance owed to the {tax_office} that may grow with interest and penalties until it is paid or resolved.",
            "A collection process set by {state} law and run through {county}.",
            "Options such as a payment plan, paying the balance, or selling the {county} property.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "What is the exact balance at the {tax_office} today, and which years does it cover?",
            "Does the county offer a payment plan for {county} owners?",
            "What date would a tax sale or lien sale apply to my parcel, if any?",
        ],
        "pro": "a tax professional or an attorney",
        "faq": [
            ("What happens if property taxes are not paid?",
             "The details are set by {state} and {county} rules, but unpaid taxes generally add interest and penalties and can eventually lead to a lien or a tax sale. The {tax_office} can tell you the exact balance and the dates for your parcel."),
            ("Can I sell a house with unpaid property taxes?",
             "Often yes. In many sales the back taxes are settled from the proceeds at closing, and a {city} title company can show what is owed. Whether selling makes sense depends on your situation, so compare it with other options first."),
            ("Where can I get free guidance on my options?",
             "HUD-approved housing counselors offer free or low-cost, independent guidance, and the {tax_office} can explain payment options for {county} owners. A tax professional or attorney can advise on your case."),
        ],
    },
    "code-violations": {
        "label": "Code violations", "noun": "a house with code violations", "short": "House with code violations",
        "card": "The house has open citations or repair orders and you want to compare choices.",
        "intro": "Getting a code notice on a {city} property can feel stressful, especially when repairs would cost more than you planned. This page explains how an as-is sale compares with fixing the issues first with {code_office} in mind, so you can decide in your own time.",
        "involves": [
            "A written notice from {code_office} listing each item and a date to respond.",
            "Possible re-inspection, fees or further action if items stay open on the {city} property.",
            "Choices such as making the repairs, asking {code_office} about timing, or selling the house as is.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "What exactly does the notice from {code_office} list, and what is the response date?",
            "Who can I call about extensions or re-inspection in {city}?",
            "What would the repairs realistically cost with a licensed {city}-area contractor?",
        ],
        "pro": "a licensed contractor and a real estate attorney",
        "faq": [
            ("Can I sell a house with open code violations?",
             "In many cases yes. Open items in {city} may need to be disclosed and handled as part of the sale, and the buyer may take over the repairs. A real estate attorney or title company can tell you what applies."),
            ("What does selling as is mean for repairs?",
             "In an as-is sale the buyer of a {city} house accepts it in its current condition, so repairs are not yours to complete. The price usually reflects the work needed, so gather more than one {county} opinion."),
            ("Who do I contact about a citation on my property?",
             "The office named on your notice is the right first call, usually {code_office}. They can confirm what is open, what the deadline is and how to request a re-inspection."),
        ],
    },
    "vacant-house": {
        "label": "Vacant house", "noun": "a vacant house", "short": "Vacant house",
        "card": "The house is empty and you want to know your options.",
        "intro": "An empty house is easy to put off dealing with, but it still has costs and responsibilities. If you own a vacant house in {city}, this page walks through what {county} owners think about and the choices you have.",
        "involves": [
            "Ongoing costs such as {county} property taxes, insurance, utilities and upkeep with nobody living there.",
            "Insurance rules that can change once a {city} home is unoccupied for a while.",
            "Choices such as renting the {city} house, listing it with an agent, or selling it as is.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "Does my insurance policy still cover a {city} house that is unoccupied?",
            "Is anyone checking on the property regularly, and does {code_office} have any open complaints?",
            "What does it cost me per month to hold the house, including taxes owed to the {tax_office}?",
        ],
        "pro": "your insurance agent and a real estate professional",
        "faq": [
            ("Can I sell a house that is vacant?",
             "Yes. Vacant houses in {city} are sold regularly, either listed with an agent or sold as is. Showing an empty {county} house is often simple, and its condition tends to matter more than whether anyone lives there."),
            ("Do I need to clean out or repair a vacant house first?",
             "Not for an as-is sale in {city}, where the buyer accepts the current state. If you list with a {county} agent instead, cleaning and small repairs can help, and the agent can advise on what is worth doing."),
            ("What should I know about insurance on a vacant property?",
             "Many standard policies limit coverage after a home has been unoccupied for some period. Ask your insurance agent directly what your {state} policy says and whether a vacant-property policy is available."),
        ],
    },
    "foreclosure": {
        "label": "Pre-foreclosure", "noun": "a house in pre-foreclosure", "short": "Pre-foreclosure",
        "card": "You received a notice from a lender and want free, independent guidance first.",
        "intro": "Getting a notice from your lender is hard. Before anything else, free help is available: HUD-approved housing counselors can explain your options at no cost. This page is general information about {city}, not advice.",
        "involves": [
            "Notices from the lender or servicer that state dates specific to your loan.",
            "Options a counselor can walk through, which may include working with the servicer.",
            "A sale of the {city} property as one possible choice among several.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "What dates are printed on the notices I received?",
            "Has my servicer offered any options for catching up?",
            "Have I spoken with a HUD-approved housing counselor?",
        ],
        "pro": "a HUD-approved housing counselor and an attorney",
        "faq": [
            ("What are my options if I fall behind on my mortgage?",
             "Your servicer may offer options and a HUD-approved counselor can explain them without charge. Selling the house is one possible path, and it is worth comparing with the others before deciding."),
            ("Where can I find a HUD-approved housing counselor?",
             "HUD keeps a directory of approved counseling agencies by state at hud.gov. Counseling is free or low cost and independent of any buyer."),
            ("Is selling the house the only option?",
             "No. It is one option among several, and the right choice depends on your loan, your finances and your goals. An attorney or counselor can help you compare them."),
        ],
    },
    "tired-landlord": {
        "label": "Rental property", "noun": "a rental property", "short": "Tired landlord",
        "card": "You own a rental and are ready to stop managing it.",
        "intro": "Managing a rental can wear on anyone, whether it is repairs, turnover or just distance. If you own a rental in {city} and are thinking about letting it go, this page explains the common paths for a {state} landlord.",
        "involves": [
            "Whether the {city} property is occupied, and what the lease says about a sale.",
            "Deciding between selling the {city} rental with tenants in place or waiting until a lease ends.",
            "Understanding the tax side of a sale before committing, since {state} owners differ in their circumstances.",
        ],
        "tips_hdr": "Questions to ask first",
        "questions": [
            "What does the current lease say about a sale and about notice to the tenant?",
            "Are there open repair requests, or notices from {code_office}, on the rental?",
            "Have I talked to a tax professional about how a sale of a {county} rental would be treated?",
        ],
        "pro": "a tax professional and a real estate attorney",
        "faq": [
            ("Can I sell a rental with tenants in place?",
             "Often yes. A lease generally continues through a sale, and some {county} buyers want a property that already has tenants. Your lease and {state} rules set the details, so check them before you decide."),
            ("What does selling a rental as is involve?",
             "A {city} buyer accepts the rental as it stands, including deferred maintenance, so repairs come last. You would still share the lease terms and any {code_office} notices with the buyer."),
            ("Should I talk to a tax professional first?",
             "Yes, it is a good idea. A sale can have tax consequences for {state} owners that depend on the individual, and we do not give tax advice. A tax professional can explain how your sale might be treated."),
        ],
    },
}

SIBLINGS = {
    "inherited-house": ["vacant-house", "behind-on-property-taxes"],
    "behind-on-property-taxes": ["inherited-house", "foreclosure"],
    "code-violations": ["vacant-house", "tired-landlord"],
    "vacant-house": ["code-violations", "inherited-house"],
    "foreclosure": ["behind-on-property-taxes", "tired-landlord"],
    "tired-landlord": ["code-violations", "vacant-house"],
}

OPTIONS = [
    ("Sell as is", "The buyer takes the house in its current condition. You skip repairs and cleaning, and the price reflects the work needed."),
    ("List with an agent", "An agent markets the house and handles showings. It can take longer and usually involves repairs and commissions."),
    ("Resolve it and keep it", "Catch up, repair or rent the property so you can hold on to it. This depends on cost, time and your goals."),
]
STEPS = [
    "Share a few details about the house using the form on the page.",
    "We follow up to learn more and explain how an as-is sale could work.",
    "You compare it with your other options and decide, or decide not to sell.",
]
DISCLAIMER = "Not legal, tax or financial advice. No offer, price or timeline is promised, and there is no obligation to accept an offer."
