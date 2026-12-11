"""Metro-specific copy per (metro, situation). Hand written, no data from data/ and no property or owner details.
notes: three short local pointers. tip: one practical paragraph. faq: one extra local Q&A (visible on the page and in FAQPage schema)."""

LOCAL = {
 ("sf", "behind-on-property-taxes"): {
  "notes": ["Minnehaha County property taxes are collected through the County Treasurer, who can give the current balance for a parcel.",
            "The county publishes a delinquent tax list once a year, so owners sometimes learn about a balance only when the list appears.",
            "The Register of Deeds records liens and deeds, which a title company will review before any sale closes."],
  "tip": "Start by calling the Treasurer's office with your parcel number and asking for a payoff figure in writing. In Sioux Falls, that single number makes every later comparison easier, because you can see whether the balance is small enough to settle directly or large enough that a sale is worth weighing.",
  "faq": ("Who do I call in Sioux Falls about my tax balance?", "The Minnehaha County Treasurer's office handles property tax collection and can confirm what is owed on your parcel. If your property lies in Lincoln County, the Lincoln County Treasurer is the right office instead.")},
 ("sf", "code-violations"): {
  "notes": ["City of Sioux Falls code enforcement notices typically name the issue, the address and a date to respond.",
            "Notices are specific to the address, so the item list on yours is the only one that counts, not what a neighbor received.",
            "A follow-up citation can come if an item stays open, so the first notice is the easiest time to ask questions."],
  "tip": "Photograph the issue and the corrected area as you go, and keep every notice together. When the work is done, ask the city for a re-inspection so the case can be closed on record. If the repairs are larger than you want to take on, an as-is sale is one way to hand them to a buyer.",
  "faq": ("What kinds of code notices are common in Sioux Falls?", "Notices often involve yard and vegetation upkeep, health and nuisance complaints, or the exterior condition of a building. The notice you received lists the specific items for your property.")},
 ("sf", "inherited-house"): {
  "notes": ["A court-appointed personal representative generally signs for the estate, so confirm that appointment is in place before anyone lists or sells the house.",
            "Ask whether the title is clear and whether any liens or unpaid taxes attach to the house before listing it.",
            "Winter matters: a house that sits unheated in a South Dakota winter can suffer frozen pipes."],
  "tip": "If you live outside Sioux Falls, ask a neighbor or a local property manager to check the house on a schedule and keep the heat set to a safe minimum. Confirm with the insurer that the policy still applies after the owner's passing. Those two steps protect the property while the estate and the family decide what comes next.",
  "faq": ("I live out of state. Can I handle an inherited Sioux Falls house from a distance?", "Yes, many heirs do. The estate representative signs documents, often by mail or through an attorney and a title company, so a trip is not always needed. A local estate attorney can tell you what applies.")},
 ("sf", "vacant-house"): {
  "notes": ["Unheated vacant houses face winter risks such as frozen pipes and snow on walkways.",
            "City code enforcement can respond to complaints about unkempt yards or exteriors at an empty property.",
            "Utilities, insurance and property taxes keep running even when nobody lives in the house."],
  "tip": "Walk through the house after the first hard freeze and again after heavy snow, or ask someone to do it for you. Keep a simple log with dates and photos. If the monthly cost of holding the house adds up, you can use that log and those numbers when comparing a sale with renting or keeping it.",
  "faq": ("What does an empty house cost to hold in Sioux Falls?", "Add up property taxes, insurance, utilities kept on for safety, snow and yard care, and any repairs. Dividing by twelve gives a monthly figure to weigh against your plans for the house.")},
 ("sf", "tired-landlord"): {
  "notes": ["Sioux Falls rentals range from single-family homes to small multi-unit buildings, and each type sells to a different kind of buyer.",
            "A lease generally stays in force through a sale, so the buyer takes over the tenant's rights.",
            "Collect the lease, rent roll and repair history before you talk to any buyer."],
  "tip": "If your tenants are in good standing, ask a tax professional whether selling mid-lease or after the lease ends suits you better. Tell tenants early and kindly: a respectful notice often leads to smoother showings and cleaner records, whichever route you choose to sell.",
  "faq": ("Do I have to wait until my Sioux Falls tenant moves out?", "Not necessarily. Many rentals sell with tenants in place and the lease continues. Your lease terms and local rules set the details, so read them before you decide.")},

 ("stl", "behind-on-property-taxes"): {
  "notes": ["Look at the jurisdiction printed on your tax bill before calling anyone, since calling the wrong office is a common source of delay.",
            "The St. Louis Collector of Revenue handles city property tax bills and can confirm a balance.",
            "Unpaid balances can eventually be offered at a tax sale, which follows its own published schedule."],
  "tip": "Many people in St. Louis start with the wrong office because the city and county are separate. Look at the jurisdiction printed on your tax bill, then ask that office for a written payoff and any payment-plan rules. If you are not sure which applies, a title company can tell you from the parcel records.",
  "faq": ("Is it the city or the county that collects my taxes in St. Louis?", "It depends on where the property sits. The City of St. Louis is independent of St. Louis County, and each has its own collector. The tax bill for your parcel names the correct office.")},
 ("stl", "code-violations"): {
  "notes": ["Violation letters list each item separately, so you can often address some items quickly and ask about the rest.",
            "A notice to secure usually concerns doors and windows at an unoccupied building and has its own response date.",
            "Open violations can be tracked by address, which a buyer's title company will check."],
  "tip": "Read the letter line by line and mark each item with the response date. Call the Building Division with the case reference and ask what would close each item. For a condemned or heavily damaged building, compare the cost of repairs with a sale in its current condition, and get more than one contractor estimate.",
  "faq": ("What is a notice to secure in St. Louis?", "It is a city notice that a vacant or damaged building must be closed up against entry, for example boarding doors and windows. The letter states what is required and by when.")},
 ("stl", "vacant-house"): {
  "notes": ["Registration, inspection and fee rules for vacant buildings are set by the city, so ask the Building Division what applies to your address.",
            "St. Louis County and the City are separate, so vacancy rules depend on which one the building sits in.",
            "Boarded or unsecured buildings tend to draw city attention sooner than well-kept ones."],
  "tip": "Check whether your building appears on the vacant building registry and what the city expects, such as registration or secured openings. Keep the lawn cut and the exterior tidy. If the building needs more than you can invest, comparing an as-is sale with an agent listing is a reasonable next step.",
  "faq": ("What is the vacant building registry in St. Louis?", "It is a city list of buildings that are unoccupied. Owners may need to register them and may face inspections or fees, so it is worth asking the city whether your building is on it.")},
 ("stl", "inherited-house"): {
  "notes": ["Estates for St. Louis properties are handled in the probate division of the circuit court for the city or county where the owner lived.",
            "The Recorder of Deeds records the transfer once the estate authorizes it.",
            "Older brick two-family buildings are common, and heirs sometimes inherit a building with tenants."],
  "tip": "Ask the estate attorney whether the house has an open mortgage, tax balance or city case before you decide anything, because those items travel with the property. If an older building has deferred maintenance, collect two or three contractor opinions so you can see what an as-is sale would be accounting for.",
  "faq": ("Which court handles an estate for a St. Louis house?", "Probate is generally handled by the circuit court where the person lived, which may be the City of St. Louis or St. Louis County. An estate attorney can confirm which applies.")},
 ("stl", "tired-landlord"): {
  "notes": ["St. Louis has many rental duplexes and small multi-family buildings, and buyers for them often look at the rent roll first.",
            "City rules on rental registration and inspections can apply, so ask the city what covers your address.",
            "If tenants stay in place, the lease normally continues after a sale."],
  "tip": "Pull together leases, rent history, utility responsibilities and repair records. For a building in an older neighborhood, an honest list of deferred maintenance saves time later. Share your numbers with a tax professional before you decide, so that you understand how a sale might be treated for taxes.",
  "faq": ("What documents should I gather to sell a St. Louis rental?", "Leases, a rent roll, recent repair invoices, utility information and any city notices. Having them ready makes it easier to compare an as-is sale with listing the property.")},

 ("phx", "behind-on-property-taxes"): {
  "notes": ["Print or save the parcel page that shows your balance, since a dated copy is useful when you talk to the county or a title company.",
            "Redeeming a sold lien has its own amount and deadline under state law, so ask the Treasurer or an attorney for the exact figures.",
            "A lien does not by itself mean the property has been sold, and the redemption rules are set by state law."],
  "tip": "Look up your parcel on the Treasurer's website and print the page showing the balance and any lien status. If a lien has been sold, ask the Treasurer or an attorney what redemption would cost and by when. That information tells you whether paying, negotiating or selling is realistic.",
  "faq": ("What is a tax lien sale in Arizona?", "It is a process in which the county sells a lien for unpaid property taxes to an investor, who earns interest if the owner redeems. The Maricopa County Treasurer and an attorney can explain how it applies to your parcel.")},
 ("phx", "tired-landlord"): {
  "notes": ["The Phoenix rental market includes many single-family rentals owned by people who live in other states.",
            "A lease generally continues through a sale, and some buyers prefer a property that already has a tenant.",
            "Arizona summers are hard on air conditioning and roofs, so ask for repair history before you sell."],
  "tip": "If you manage the property from a distance, ask your property manager for a short report on the lease, rent history and any open repair items. Then talk to a tax professional about how a sale would be treated. Having these pieces in one place makes it easier to compare an as-is sale with listing the house.",
  "faq": ("Can I sell a Phoenix rental if I live out of state?", "Yes. Many owners do, since documents can be signed remotely with a title company. A property manager or local agent can help with showings and tenant communication.")},
 ("phx", "inherited-house"): {
  "notes": ["A probate case number and a letter naming the personal representative are the documents a title company will usually ask for first.",
            "Heirs often live outside Arizona, so remote signing with a title company is common.",
            "A house that sits empty through a Phoenix summer still needs air conditioning set safely and a check on landscaping."],
  "tip": "Ask a local contact to check the house weekly through the summer, since heat and monsoon storms can cause damage that is easy to miss from far away. Share the estate representative's contact details with whoever helps so that decisions are made by the right person.",
  "faq": ("How do I handle a Phoenix inherited house from another state?", "Many people work with an estate attorney and a title company by mail and electronic signature. A local property manager can check the house while the estate is open.")},
 ("phx", "code-violations"): {
  "notes": ["Violation notices usually give a case number, which is the quickest way to ask the city about status or a re-inspection.",
            "Nearby cities such as Mesa, Glendale and Tempe run their own code offices, so confirm which city your address is in.",
            "Notices list the items to correct and a date, and a re-inspection can close the case."],
  "tip": "Confirm the city first, because a Phoenix mailing address does not always mean the property is inside the City of Phoenix. Then call the code office named on the notice, ask what would satisfy each item and note the date. If the list is longer than you want to take on, an as-is sale is one way to pass it on.",
  "faq": ("Is my house in the City of Phoenix or another Valley city?", "Mailing addresses can cross city lines. The county assessor's record for your parcel shows the jurisdiction, and the notice you received names the issuing office.")},
 ("phx", "vacant-house"): {
  "notes": ["Heat and monsoon storms can damage an empty Phoenix house, so regular visits matter.",
            "Unkempt landscaping, pool care and debris are common reasons neighbors report vacant properties.",
            "Insurance policies often limit coverage after a period of vacancy, so ask your agent."],
  "tip": "If there is a pool, keep it treated or drained according to a professional's advice, because an untended pool can draw complaints. Keep the yard tidy and the mail collected. Then total the monthly cost of holding the house so you can compare keeping it with selling.",
  "faq": ("Does vacancy affect insurance on a Phoenix house?", "Many policies limit coverage after a stretch of vacancy. Your insurance agent can tell you what your policy says and whether a vacant-property policy is available.")},

 ("tpa", "inherited-house"): {
  "notes": ["Hillsborough County estates go through the county's probate court, handled by the Clerk of the Circuit Court.",
            "The Property Appraiser's records show how a property is titled and whether a homestead exemption is on file.",
            "Florida storm season makes it important to keep insurance current on an inherited home."],
  "tip": "Check on the roof, windows and drainage, and ask the insurer whether the policy continues after the owner's passing. If a homestead exemption was in place, an estate attorney can explain what changes for the heirs. Those details affect the carrying cost while the family decides.",
  "faq": ("What happens to a Florida homestead exemption after the owner passes?", "Whether an exemption continues depends on state law and on who inherits the property. An estate attorney or the Hillsborough County Property Appraiser can explain what applies.")},
 ("tpa", "tired-landlord"): {
  "notes": ["Many Tampa Bay rentals are single-family homes whose owners have retired or moved, so a distant seller is nothing unusual to local buyers.",
            "Condition, roof age and flood or wind insurance costs affect what buyers are willing to pay for a rental.",
            "If tenants stay in place, the lease normally continues after a sale."],
  "tip": "Gather the lease, the insurance declarations page, and records of roof, plumbing and air conditioning work. Insurance cost is a major factor for Florida rentals, and showing it clearly helps any buyer evaluate the property. A tax professional can explain how a sale would be treated.",
  "faq": ("Does insurance cost affect selling a Tampa rental?", "It can. Buyers of Florida rentals usually look closely at insurance premiums and the age of the roof, so those documents are worth having ready.")},
 ("tpa", "behind-on-property-taxes"): {
  "notes": ["The Hillsborough County Tax Collector bills and collects property taxes and can confirm a balance.",
            "Tax certificates carry interest that grows over time, so the amount needed to clear one changes from month to month.",
            "Paying the taxes by a set date ends the certificate process, so the dates on your notices matter."],
  "tip": "Ask the Tax Collector for the exact amount needed to bring the account current and the date it is good through, because the figure changes as interest accrues. If the amount is manageable, paying may be the simplest path. If not, comparing options with an as-is sale is reasonable.",
  "faq": ("What is a tax certificate in Florida?", "It is an investment instrument the county sells when property taxes go unpaid. The owner can pay the amount due to clear it. The Tax Collector can explain how it applies to your property.")},
 ("tpa", "code-violations"): {
  "notes": ["Ask which agency opened the case, because the City of Tampa and Hillsborough County have separate processes and contacts.",
            "Notices commonly involve overgrowth, unsafe structures, accumulated debris or unpermitted work.",
            "Open permits and unpermitted work often come up when a buyer's title company searches records."],
  "tip": "Find out which agency issued the notice and call the contact on it. For unpermitted work, ask the permitting office what would be required to resolve it. If the work is more than you want to take on, comparing an as-is sale with listing a repaired home helps you see the trade-offs.",
  "faq": ("Do unpermitted repairs matter when selling in Tampa?", "They can. A buyer or title company may find open permits or unpermitted work in county records. A real estate attorney can explain how to handle them for your property.")},
 ("tpa", "vacant-house"): {
  "notes": ["Heat, humidity and storms make regular checks on an empty Tampa house important.",
            "Mold can develop quickly when air conditioning is turned off in a closed house.",
            "Insurers may require extra steps or special coverage for a property left unoccupied."],
  "tip": "Keep the air conditioning at a modest setting rather than off, and check for leaks after storms. Ask your insurance agent directly about vacancy rules. The monthly total of insurance, taxes and utilities is the number to compare with other options.",
  "faq": ("Should I turn off the air conditioning in an empty Tampa house?", "Many owners keep it on at a modest setting to control humidity and mold. Your insurer or a contractor can suggest what suits your house.")},

 ("clt", "code-violations"): {
  "notes": ["Each case has a number and a status, such as open or closed, so start by asking the city for the current status of yours.",
            "The city's records show whether a case is open, and a buyer's title company will look for them.",
            "Serious housing cases can include orders to repair or, in the worst cases, to demolish, with response dates."],
  "tip": "Find out whether your case is a nuisance case or a housing case, because the steps differ. Nuisance items such as overgrowth are often quick to correct, while housing items may need a licensed contractor. Ask the city what a re-inspection involves before you spend money.",
  "faq": ("What is the difference between a nuisance case and a housing case in Charlotte?", "A nuisance case usually concerns the yard or exterior, such as overgrowth or debris. A housing case concerns the building's condition, such as safety or habitability. Your notice states which one applies.")},
 ("clt", "tired-landlord"): {
  "notes": ["Many Charlotte rental houses are owned by investors in other states, and local buyers are used to working with owners at a distance.",
            "Open housing or nuisance cases at a rental can affect a sale, so check the city's records for your address.",
            "A lease generally continues through a sale."],
  "tip": "Ask your property manager for the rent history, the lease and any repair or inspection records. If the city has an open case on the house, deal with it or plan to disclose it. A tax professional can explain how a sale might be treated so you can compare options with clear numbers.",
  "faq": ("Can I sell a Charlotte rental with an open city case?", "Often yes, but the case will show in records and may need to be disclosed and resolved as part of the sale. A real estate attorney can explain what applies.")},
 ("clt", "inherited-house"): {
  "notes": ["Letters from the Clerk naming the person authorized to act for the estate are the first document a title company will ask for.",
            "Ask whether the title is clear and whether any liens or unpaid taxes attach to the house before listing it.",
            "Heirs frequently live out of state, so remote signing through a title company or attorney is common."],
  "tip": "Ask the estate's representative whether the property has any open mortgage, tax balance or city cases, and ask someone local to check on the house regularly. Gathering these facts first makes it easier to compare keeping, renting and selling the house.",
  "faq": ("Which office handles an estate in Charlotte?", "In Mecklenburg County, estates are handled by the Clerk of Superior Court. An estate attorney can explain the steps and confirm who may sign.")},
 ("clt", "behind-on-property-taxes"): {
  "notes": ["Ask for the payoff in writing, with the tax years it covers and the date it is good through.",
            "Collection steps for unpaid taxes are set by North Carolina law and begin with notices to the owner.",
            "Keep every notice, because each states dates that apply to your parcel."],
  "tip": "Call the Tax Collector and ask for a written payoff amount, the years it covers and whether a payment arrangement is available. That single answer shows whether paying down the balance is realistic or whether you should compare a sale with other options.",
  "faq": ("How do I find out what I owe in Mecklenburg County?", "The County Tax Collector's office can confirm the balance by parcel. Have your parcel number or property address ready when you call.")},
 ("clt", "vacant-house"): {
  "notes": ["Complaints about overgrown yards and debris are the most common way an empty house first gets city attention.",
            "Summer storms and humidity can cause damage that goes unnoticed in an unoccupied house.",
            "Utilities, insurance and property taxes continue while the house is empty."],
  "tip": "Keep the grass cut, the mail collected and the exterior tidy so that the house does not attract complaints. Ask your insurer about coverage for an unoccupied house. A realistic monthly holding cost helps you decide between keeping the house, renting it or selling.",
  "faq": ("What does Charlotte expect of owners of vacant houses?", "The city responds to complaints about conditions such as overgrowth and debris. Keeping the property tidy and secure helps. Charlotte code enforcement can tell you what applies to your address.")},
}

HUB_INTRO = {
 "sf": "Sioux Falls homeowners sell for many reasons: an inherited family home, a landlord ready to step back, a house that needs more work than planned. Whatever brought you here, you can read about your situation first and decide later. Nothing on this page requires you to act.",
 "stl": "St. Louis has older brick houses, duplexes and small buildings, and owners often face questions that depend on whether the property is in the city or the county. Read about your situation below, compare your options and take as much time as you need.",
 "phx": "Phoenix-area owners often live somewhere else, or inherited a house they never planned to manage. Whatever your reason for considering a sale, you can read about your situation below and compare the options without any commitment.",
 "tpa": "Tampa-area owners deal with questions that are particular to Florida, from storm insurance to homestead rules. Read about your situation below, learn how an as-is sale compares with other paths and decide in your own time.",
 "clt": "Charlotte owners come to this page for many reasons, from an inherited house to a rental they are ready to let go. Read about your situation below and compare the options. There is no obligation, and you can stop at any time.",
}
