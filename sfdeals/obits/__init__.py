"""Recently deceased owner signal: public obituary listings cross-referenced against absentee owner names.

fetch (nightly, .github/workflows/obituaries.yml): python -m sfdeals.obits fetch [metro ...]
    -> data/<metro>/obituaries.json  (rolling 90-day window of obituaries for the metro's cities)
match (inside the heartbeat score step, against the FULL parcel set, not just listed leads):
    sfdeals.metro.score reads obituaries.json and tags matched parcels; evidence goes to data/<metro>/obit_matches.json
"""
