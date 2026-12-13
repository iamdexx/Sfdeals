"""Signal families for scoring (metro scorer, sfdeals/metro/score.py).

Signals in one family describe the same underlying fact, usually the same debt, the same inspection chain or the same
registry, seen through different public sources. A parcel's score counts each family ONCE, at its highest weight, so
tax_delinquent (30) + taxsale (45) on one parcel is worth 45, not 75. Different families are independent evidence and add.

Rules for editing this file:
  * every signal name in sfdeals/metro/configs/*.json must be listed here (tests/test_families.py fails otherwise);
  * a name that is not listed is its own family (never merges), so a new layer cannot silently change old scores;
  * if one metro needs a name to mean something different, give that layer a new name instead of overriding.
"""

FAMILIES = {
    # unpaid property tax, tax liens, tax sale: one debt seen on several county lists
    "tax": [
        "tax_delinquent", "tax_delinquent_old", "tax_delq", "taxdelq", "taxdefault", "taxlien", "tax_lien", "taxsale",
        "tax_sale", "tax_suit", "tax_judgment", "tax_foreclosure", "tax_late", "tax_plan", "arrears", "prior_arrears",
        "county_lien", "inrem", "city_foreclosure", "taxdeed",
    ],
    # lender or sheriff foreclosure action, registry or resulting deed (not tax foreclosure)
    "foreclosure": [
        "sheriff_sale", "foreclosure_filed", "foreclosure_registry", "foreclosed", "foreclosure", "foreclosure_deed",
    ],
    # owner died: estate, heirs, life estate, estate deed
    "estate": [
        "estate", "estate_deed", "estate_open", "estate_owner", "heirs", "deceased", "life_estate", "lifeestate",
    ],
    # city or county code enforcement chain: cases, violations, orders, condemnation, demolition, nuisance, 311 complaints, liens
    "enforcement": [
        "abatement", "abatement_lien", "alpharetta_code_case", "bldg_violation", "blight", "blight_311", "building", "building_case", "chronic",
        "clean_lien", "code", "code_case", "code_lien", "code_open", "code_violation", "collections", "complaint_311",
        "condemn_posted", "condemned", "county_code_case", "court", "cut_list", "danger", "dangerous", "demo_requested",
        "demolish", "derelict", "emergency", "housing", "housing_case", "housing_complaint", "housing_notice", "junk",
        "lien", "neglect", "nuisance", "nuisance_case", "placard", "receivership", "rental_complaint", "repair_order",
        "trash", "unfit", "unsafe", "unsafe_housing", "upkeep_complaint", "vacate", "vacated", "weed_declared", "weeds",
        "workorder",
    ],
    # building is empty or abandoned according to a registry or list
    "vacancy": [
        "abandoned", "blighted", "boarded", "boardup", "dead_end", "vacant", "vacant_bldg", "vacant_case", "vacant_cond",
        "vacant_foreclosed", "vacant_license", "vacant_order", "vacant_reg", "vacant_registry", "vacant_viol",
    ],
    # assessor or appraiser condition rating (a different observer from code enforcement)
    "condition": ["condition", "condition_fair", "poor", "poor_condition", "sealed"],
    # fire damage or fire repair permit
    "fire": ["fire", "fire_damage"],
    # ownership and tenure facts about the title
    "title": ["quitclaim", "held_1990s", "held_1996_2005", "held_pre1990", "held_pre1996"],
    # permit activity: expired permit, demolition permit
    "permit": ["permit_expired", "demolition"],
    "eviction": ["eviction_notice"],
    "exempt": ["exempt_revoked"],
    "rental": ["rental_reg", "absentee_reg"],
}

FAMILY = {name: fam for fam, names in FAMILIES.items() for name in names}
assert len(FAMILY) == sum(len(v) for v in FAMILIES.values()), "a signal name is listed in two families"


def family_of(name):
    """Family of a signal name; a name that is not listed is its own family."""
    return FAMILY.get(name, name)
