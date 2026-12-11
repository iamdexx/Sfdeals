"""IRS automatic-revocation list (public domain, apps.irs.gov/pub/epostcard): nonprofit/church owners that lost their
federal exemption in the last 24 months and were not reinstated. Name and address only, no parcel id: the join to a
parcel is exact normalized owner name AND location (city ZIP or mailing street), done in score.run. Monthly file, cached
in the market's data dir (derived rows only; the 148 MB text file is streamed and never stored)."""
import datetime as dt
import io
import re
import zipfile
from ..util import load, save, norm_addr
from . import bulk

URL = "https://apps.irs.gov/pub/epostcard/data-download-revocation.zip"
CACHE = "irs_revocations.json.gz"
# names that read as organizations; anything else (a person, a family trust) is skipped
ORG = re.compile(r"\b(INC|INCORPORATED|CORP|CORPORATION|CHURCH|MINISTR\w*|FOUNDATION|ASSOCIATION|ASSN|ASSOC|CENTER|CENTRE|CLUB|FELLOWSHIP|TEMPLE|SOCIETY|COUNCIL|LEAGUE|FUND|COMMITTEE|COALITION|ALLIANCE|ORGANIZATION|INSTITUTE|SCHOOL|ACADEMY|COOPERATIVE|MISSION|ASSEMBLY|CONGREGATION|PARISH|CHAPEL|TABERNACLE|COMMUNITY|SERVICES|PROJECT|NETWORK|FRIENDS|CHARITIES|CHARITY|YOUTH|OUTREACH|SYNAGOGUE|MOSQUE|BAPTIST|CATHOLIC|LUTHERAN|METHODIST|PENTECOSTAL|EVANGELICAL|CHRISTIAN|CHAPTER|LODGE|HOUSING|SENIORS?|VETERANS)\b")


def norm_name(n):
    """Owner / legal name key: upper case, punctuation gone, INCORPORATED/CORPORATION shortened, THE dropped."""
    n = re.sub(r"[^A-Z0-9 ]", " ", str(n or "").upper().replace("&", " AND "))
    n = re.sub(r"\bINCORPORATED\b", "INC", n)
    n = re.sub(r"\bCORPORATION\b", "CORP", n)
    n = re.sub(r"\bCOMPANY\b", "CO", n)
    n = re.sub(r"\bTHE\b", " ", n)
    return " ".join(n.split())


def parse(lines, state, since, today=None):
    """Rows from the pipe-delimited revocation file (no header): EIN|name|DBA|street|city|state|ZIP|country|subsection|
    revocation date DD-MON-YYYY|posting date|reinstatement date. Keeps state's organizations revoked on/after `since`
    (ISO date) and not reinstated."""
    for ln in lines:
        p = ln.rstrip("\r\n").split("|")
        if len(p) < 12 or p[5] != state or p[11].strip():
            continue
        try:
            rev = dt.datetime.strptime(p[9].strip().title(), "%d-%b-%Y").date().isoformat()
        except ValueError:
            continue
        name = p[1].strip()
        if rev < since or not ORG.search(name.upper()):
            continue
        yield {"name": name, "city": p[4].strip().title(), "zip": p[6].strip()[:5], "street": norm_addr(p[3].strip()), "revoked": rev}


def revocations(s):
    """Signal rows for the config entry s: {"state":"CA","months":24}. Re-downloads only when the file changed."""
    state, months = s.get("state", "CA"), s.get("months", 24)
    cache = load(CACHE)
    if bulk.fresh(cache, 7, state=state, months=months):
        return cache["rows"]
    lm = cache.get("last_modified") if cache and cache.get("state") == state and cache.get("months") == months else None
    path, new_lm = bulk.download(s.get("file_url", URL), last_modified=lm)
    if path is None and cache:  # 304: unchanged; the same rows are good for another week
        cache["fetched_at"] = bulk.stamp()
        save(CACHE, cache)
        return cache["rows"]
    import os
    try:
        since = (dt.date.today() - dt.timedelta(days=int(months * 30.44))).isoformat()
        with zipfile.ZipFile(path) as z:
            member = z.namelist()[0]
            with z.open(member) as f:
                rows = list(parse(io.TextIOWrapper(f, encoding="latin-1"), state, since))
    finally:
        os.unlink(path)
    save(CACHE, {"fetched_at": bulk.stamp(), "last_modified": new_lm, "state": state, "months": months, "rows": rows,
                 "source": "IRS Automatic Revocation of Exemption List (apps.irs.gov), public domain"})
    return rows
