"""Name normalization for assessor owner strings and obituary names.

Owner formats seen in SoCal rolls: "LAST FIRST MI" (Imperial/Ventura), "LAST, FIRST MIDDLE" (OC tax notices),
"FIRST MIDDLE LAST" (some Ventura rows), joint owners "CARTER ARTTICE & MILDRED" / "MOORE ALBERT F & MOORE CITLALI R JT",
trusts "SMITH FAMILY TRUST" / "AVA C KNECHT SURVIVORS TRUST DATED 10 3 2014" / "AMAVIZCA OFELIA TR". Business entities are skipped.
Every person comes back with the token order it was read in, so match evidence can say how the name was parsed."""
import re

SUFFIX = {"JR", "SR", "II", "III", "IV", "V", "MD", "DDS", "ESQ", "PHD"}
NOISE = {"ET", "AL", "ETAL", "JT", "JTS", "TR", "TRS", "TTE", "TTEE", "TTEES", "TRUSTEE", "TRUSTEES", "TRUST", "TRST", "FAMILY", "LIVING",
         "REVOCABLE", "REV", "IRREVOCABLE", "SURVIVORS", "SURVIVOR", "SURVIVING", "DECEDENTS", "SEPARATE", "PROPERTY", "BYPASS", "MARITAL",
         "EXEMPT", "NON", "THE", "OF", "DATED", "DTD", "U/D/T", "UDT", "UTD", "AGREEMENT", "DECLARATION", "INTER", "VIVOS", "H/W", "HW", "CP",
         "LE", "EST", "ESTATE", "DECD", "DECEASED", "AKA", "FKA", "NKA", "MRS", "MR", "MS", "DR", "WIFE", "HUSBAND", "HUSB", "SINGLE",
         "MARRIED", "WOMAN", "MAN", "UNMARRIED", "WIDOW", "WIDOWER", "AS", "TO", "BY", "FOR", "AND", "TRUSTS", "PARTNERSHIP", "QTIP", "CREDIT", "ADMIN"}
ENTITY = re.compile(r"\b(LLC|L L C|INC|CORP|CORPORATION|COMPANY|CO|LP|LLP|LTD|BANK|CHURCH|CITY|COUNTY|STATE|USA|HOUSING|AUTHORITY|ASSN|ASSOC|"
                    r"ASSOCIATION|PARTNERS|PROPERTIES|HOLDINGS|INVESTMENTS?|INVESTORS|DEVELOPMENT|HOMES|CONSTRUCTION|BUILDERS|ENTERPRISES?|"
                    r"VENTURES?|GROUP|CAPITAL|FUND|REALTY|MINISTRIES|DISTRICT|SCHOOL|UNIVERSITY|FOUNDATION|SOCIETY|HOA|APARTMENTS|MANAGEMENT|"
                    r"FARMS?|RANCH|LAND|EQUITY|ASSETS|TRADING|SERVICES|INTERNATIONAL|AMERICA|NATIONAL|FEDERAL)\b")
NICK = {"BOB": "ROBERT", "BOBBY": "ROBERT", "ROB": "ROBERT", "BILL": "WILLIAM", "BILLY": "WILLIAM", "WILL": "WILLIAM", "JIM": "JAMES",
        "JIMMY": "JAMES", "JIMMIE": "JAMES", "MIKE": "MICHAEL", "DICK": "RICHARD", "RICK": "RICHARD", "RICH": "RICHARD", "TOM": "THOMAS",
        "TOMMY": "THOMAS", "JOE": "JOSEPH", "JOEY": "JOSEPH", "DAVE": "DAVID", "DAN": "DANIEL", "DANNY": "DANIEL", "CHUCK": "CHARLES",
        "CHARLIE": "CHARLES", "TONY": "ANTHONY", "BETTY": "ELIZABETH", "BETH": "ELIZABETH", "LIZ": "ELIZABETH", "PEGGY": "MARGARET",
        "PEG": "MARGARET", "MAGGIE": "MARGARET", "PEPE": "JOSE", "PACO": "FRANCISCO", "PANCHO": "FRANCISCO", "LUPE": "GUADALUPE",
        "KATHY": "KATHLEEN", "KATE": "KATHERINE", "SUE": "SUSAN", "SUZY": "SUSAN", "PATTY": "PATRICIA", "PAT": "PATRICIA", "JERRY": "GERALD",
        "LARRY": "LAWRENCE", "TERRY": "TERRENCE", "STEVE": "STEVEN", "ED": "EDWARD", "EDDIE": "EDWARD", "TED": "EDWARD", "FRANK": "FRANCIS",
        "HANK": "HENRY", "HARRY": "HENRY", "JACK": "JOHN", "JOHNNY": "JOHN", "KEN": "KENNETH", "KENNY": "KENNETH", "RON": "RONALD",
        "DON": "DONALD", "GREG": "GREGORY", "SAM": "SAMUEL", "AL": "ALBERT", "ALEX": "ALEXANDER", "ANDY": "ANDREW", "DEBBIE": "DEBORAH",
        "DEB": "DEBORAH", "CINDY": "CYNTHIA", "SANDY": "SANDRA", "BARB": "BARBARA", "VICKY": "VICTORIA", "CHRIS": "CHRISTOPHER",
        "NICK": "NICHOLAS", "PHIL": "PHILLIP", "FRED": "FREDERICK", "GENE": "EUGENE", "WALT": "WALTER", "RAY": "RAYMOND", "GERRY": "GERALD"}


def canon_first(f):
    f = (f or "").upper()
    return NICK.get(f, f)


def _clean(s):
    s = (s or "").upper()
    s = re.sub(r"\([^)]*\)|\"[^\"]*\"|“[^”]*”", " ", s)  # maiden names in parens, quoted nicknames
    s = re.sub(r"\b\d+[\d/ -]*\b", " ", s)              # trust dates, unit numbers
    s = s.replace("*", " ").replace(".", " ")
    return s


def _tokens(s):
    return [t for t in re.split(r"[^A-Z'\-]+", s) if t and t not in NOISE and t not in SUFFIX]


def _person(last, first="", middle="", order=""):
    last = last.strip("'-")
    return {"last": last, "first": first.strip("'-"), "mi": middle[:1], "order": order} if len(last) >= 2 else None


def owner_people(owner):
    """All plausible people in one assessor owner string (empty for entities)."""
    raw = _clean(owner)
    if not raw.strip() or ENTITY.search(raw):
        return []
    trust = bool(re.search(r"\b(TRUST|TR|TRS|TTEE|TTEES|TRUSTEE)\b", raw))
    out = []
    parts = [p for p in re.split(r"\s*(?:&|\bAND\b|/|;)\s*", raw) if p.strip()]
    shared_last = None
    for k, part in enumerate(parts):
        if "," in part:  # LAST, FIRST MIDDLE
            last, _, rest = part.partition(",")
            lt, rt = _tokens(last), _tokens(rest)
            if lt:
                out.append(_person(lt[-1], rt[0] if rt else "", rt[1] if len(rt) > 1 else "", "last,first"))
                shared_last = lt[-1]
            continue
        t = _tokens(part)
        if not t:
            continue
        if k > 0 and shared_last and len(t) <= 2 and len(t[0]) > 1:  # "& MILDRED" / "& MILDRED J": first name sharing the last name
            out.append(_person(shared_last, t[0], t[1] if len(t) > 1 else "", "joint-first"))
            continue
        if len(t) == 1:
            out.append(_person(t[0], "", "", "last-only"))
            shared_last = shared_last or t[0]
            continue
        out.append(_person(t[0], t[1], t[2] if len(t) > 2 else "", "last-first"))    # assessor order
        if trust or len(t) >= 2:
            out.append(_person(t[-1], t[0], t[1] if len(t) > 2 else "", "first-last"))  # natural order (trust names, some rows)
        if len(t) >= 3 and len(t[1]) > 1 and len(t[2]) > 1:  # compound Hispanic surnames: "CAMPOS RAMIREZ MATIAS"
            out.append(_person(t[1], t[2], "", "second-surname"))
        shared_last = shared_last or t[0]
    seen, res = set(), []
    for p in out:
        if p and (p["last"], p["first"], p["order"]) not in seen:
            seen.add((p["last"], p["first"], p["order"]))
            res.append(p)
    return res


def obit_person(name):
    """'Baltazar Joel Rodriguez' -> last RODRIGUEZ, first BALTAZAR, mi J; also the second-to-last token as an alternate
    surname for compound names ('Matias Ramirez Campos')."""
    t = _tokens(_clean(name))
    if len(t) < 2:
        return None
    alts = [t[-2]] if len(t) >= 3 and len(t[-2]) > 1 else []
    return {"last": t[-1], "alt_last": alts, "first": t[0], "mi": t[1][:1] if len(t) >= 3 else ""}
