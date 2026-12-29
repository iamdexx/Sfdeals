"""Generic ArcGIS parcel pull for a config-driven metro: absentee residential parcels by server-side
filter, plus every parcel that carries a signal (fetched by id so the filter never hides them)."""
import re
from ..util import save, load, norm_addr, source_check
from ..stl import arcgis, ms_date
from . import metros

NUM = re.compile(r"[^0-9.]")
STATES = {n: a for a, n in (x.split(":") for x in (
    "AL:ALABAMA AK:ALASKA AZ:ARIZONA AR:ARKANSAS CA:CALIFORNIA CO:COLORADO CT:CONNECTICUT DE:DELAWARE FL:FLORIDA GA:GEORGIA "
    "HI:HAWAII ID:IDAHO IL:ILLINOIS IN:INDIANA IA:IOWA KS:KANSAS KY:KENTUCKY LA:LOUISIANA ME:MAINE MD:MARYLAND MA:MASSACHUSETTS "
    "MI:MICHIGAN MN:MINNESOTA MS:MISSISSIPPI MO:MISSOURI MT:MONTANA NE:NEBRASKA NV:NEVADA NH:NEW_HAMPSHIRE NJ:NEW_JERSEY "
    "NM:NEW_MEXICO NY:NEW_YORK NC:NORTH_CAROLINA ND:NORTH_DAKOTA OH:OHIO OK:OKLAHOMA OR:OREGON PA:PENNSYLVANIA RI:RHODE_ISLAND "
    "SC:SOUTH_CAROLINA SD:SOUTH_DAKOTA TN:TENNESSEE TX:TEXAS UT:UTAH VT:VERMONT VA:VIRGINIA WA:WASHINGTON WV:WEST_VIRGINIA "
    "WI:WISCONSIN WY:WYOMING DC:DISTRICT_OF_COLUMBIA PR:PUERTO_RICO").split())}


# ZIP3 ranges -> state, for layers whose mailing line has a ZIP but no state (USPS prefix allocation)
_ZIP3 = [(5, 5, "NY"), (6, 9, "PR"), (10, 27, "MA"), (28, 29, "RI"), (30, 38, "NH"), (39, 49, "ME"), (50, 59, "VT"),
         (60, 69, "CT"), (70, 89, "NJ"), (90, 99, "AE"), (100, 149, "NY"), (150, 196, "PA"), (197, 199, "DE"),
         (200, 205, "DC"), (206, 219, "MD"), (220, 246, "VA"), (247, 268, "WV"), (270, 289, "NC"), (290, 299, "SC"),
         (300, 319, "GA"), (320, 349, "FL"), (350, 369, "AL"), (370, 385, "TN"), (386, 397, "MS"), (398, 399, "GA"),
         (400, 427, "KY"), (430, 459, "OH"), (460, 479, "IN"), (480, 499, "MI"), (500, 528, "IA"), (530, 549, "WI"),
         (550, 567, "MN"), (569, 569, "DC"), (570, 577, "SD"), (580, 588, "ND"), (590, 599, "MT"), (600, 629, "IL"),
         (630, 658, "MO"), (660, 679, "KS"), (680, 693, "NE"), (700, 714, "LA"), (716, 729, "AR"), (730, 732, "OK"),
         (733, 733, "TX"), (734, 749, "OK"), (750, 799, "TX"), (800, 816, "CO"), (820, 831, "WY"), (832, 838, "ID"),
         (840, 847, "UT"), (850, 865, "AZ"), (870, 884, "NM"), (885, 885, "TX"), (889, 898, "NV"), (900, 961, "CA"),
         (962, 966, "AP"), (967, 968, "HI"), (969, 969, "GU"), (970, 979, "OR"), (980, 994, "WA"), (995, 999, "AK")]


def zip_state(z):
    """'92801' -> 'CA'; '' or unknown prefix -> ''."""
    z = str(z or "").strip()
    if not re.fullmatch(r"\d{5}", z):
        return ""
    n = int(z[:3])
    return next((st for lo, hi, st in _ZIP3 if lo <= n <= hi), "")


def st_abbr(v):
    """'TX', 'Texas' or 'TEXAS' -> 'TX'; unknown names keep their first two letters."""
    v = (v or "").strip().upper()
    return STATES.get(v.replace(" ", "_"), v[:2])


def num(v):
    if v in (None, ""):
        return None
    try:
        return float(NUM.sub("", str(v))) if NUM.sub("", str(v)) else None
    except ValueError:
        return None


# Future sale/deed/buyer dates (fix-future-sale-dates): rows whose sale date was rejected as later than today + 1 day
# (UTC) in this market run. Written to data/<market>/coverage.json by score as future_dates_rejected. Never applied to
# signal dates (sheriff sale, auction and hearing dates can legitimately be in the future).
FUTURE_REJECTED = 0


def reset_future_rejected():
    global FUTURE_REJECTED
    FUTURE_REJECTED = 0


def sale_date_cap():
    """Latest accepted sale date: today (UTC) + 1 day, as 'YYYY-MM-DD'. The one-day allowance covers the runner's UTC
    date running ahead of a Central-time recording date."""
    import datetime as dt
    return (dt.datetime.now(dt.timezone.utc).date() + dt.timedelta(days=1)).isoformat()


def check_sale_date(d):
    """A parsed 'YYYY-MM-DD' sale date, or '' when it is later than today + 1 day or earlier than 1900-01-01.
    A rejected future date is counted; a future year is never repaired (2202 stays rejected, not 2022)."""
    global FUTURE_REJECTED
    if not d:
        return ""
    if d > sale_date_cap():
        FUTURE_REJECTED += 1
        return ""
    if d < "1900-01-01":
        return ""
    return d


def sale_date(v):
    """'03/01/2013', '2013-03-01' or an ArcGIS ms epoch -> 'YYYY-MM-DD' ('' for a future or pre-1900 date)."""
    if not v:
        return ""
    if isinstance(v, (int, float)):
        return check_sale_date(ms_date(v))
    v = str(v).strip()
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", v)
    if m:
        return check_sale_date("%s-%02d-%02d" % (m.group(3), int(m.group(1)), int(m.group(2))))
    return check_sale_date(v[:10]) if re.match(r"\d{4}-\d{2}-\d{2}", v) else ""


SALE_FORMATS = {"YYYYMMDD": (0, 4, 4, 6, 6, 8, 8), "MMDDYYYY": (4, 8, 0, 2, 2, 4, 8), "YYYYMM": (0, 4, 4, 6, None, None, 6)}


def _ymd_or_empty(y, m, d):
    import datetime as dt
    try:
        y, m, d = int(y), int(m), int(d)
        if y < 1900:
            return ""
        return dt.date(y, m, d).isoformat()
    except (TypeError, ValueError):
        return ""


def sale_date_fmt(v, fmt):
    """Explicit-format sale date (cash-buyer S1, opt-in by the parcels key sale_date_format): 'MMDDYYYY',
    'YYYYMMDD' or 'YYYYMM' (day 01) digit strings -> 'YYYY-MM-DD'. Wrong length, non-digits, an impossible month or
    day, a year before 1900 or a future date (shared rule) give ''. Never auto-detected, never repaired."""
    if fmt not in SALE_FORMATS:
        raise ValueError(f"unknown sale_date_format {fmt!r}")
    if v is None or isinstance(v, bool):
        return ""
    s = str(int(v)) if isinstance(v, int) else str(v).strip()
    y0, y1, m0, m1, d0, d1, n = SALE_FORMATS[fmt]
    if len(s) != n or not s.isdigit():
        return ""
    return check_sale_date(_ymd_or_empty(s[y0:y1], s[m0:m1], s[d0:d1] if d0 is not None else 1))


def sale_date_parts(a, parts):
    """Sale date from three split fields (cash-buyer S1 Change 2, opt-in by the parcels key sale_date_parts
    {year, month, day}, e.g. Jacksonville SALESLYY/SALESLMM/SALESLDD). The year must be 4-digit and 1900 or later:
    a missing part, year 0, a placeholder year (100-1899) or a 2-digit year gives '' (never expanded to a century);
    an impossible month or day gives ''; a future date is rejected by the shared rule."""
    vals = []
    for k in ("year", "month", "day"):
        v = a.get(parts[k])
        if v in (None, "") or isinstance(v, bool):
            return ""
        try:
            f = float(v)
        except (TypeError, ValueError):
            return ""
        if f != int(f):
            return ""
        vals.append(int(f))
    y, m, d = vals
    if y < 1900 or y > 9999:
        return ""
    return check_sale_date(_ymd_or_empty(y, m, d))


def pick(a, f):
    if isinstance(f, list):
        return " ".join(str(a.get(x) or "").strip() for x in f if a.get(x) not in (None, ""))
    return a.get(f)


def row(a, spec, county, state):
    m = spec["map"]
    g = lambda k: pick(a, m[k]) if k in m else None  # noqa: E731
    year = num(g("year")); value = num(g("value")); price = num(g("sale_price"))
    occ = None
    if spec.get("occ_field"):
        occ = "Y" if num(a.get(spec["occ_field"])) else "N"
    addr = g("addr") or ""
    if spec.get("addr_unit") and addr:
        # The layer appends the separate unit value to the situs address (Miami-Dade TRUE_SITE_ADDR).
        unit = str(a.get(spec["addr_unit"]) or "")
        suffix = " " + unit
        if unit and str(addr).endswith(suffix):
            addr = str(addr)[:-len(suffix)]
    if spec.get("addr_strip"):
        addr = re.sub(spec["addr_strip"], "", addr.strip(), flags=re.I)
    mail, mail_zip = g("mail") or "", str(g("mail_zip") or "").strip()[:5]
    if spec.get("mail_tail"):
        # one-line mailing address "STREET  CITY 92801-1234": take the ZIP off the end, and when the
        # line starts with the situs street the owner gets mail at the house (owner occupied)
        mz = re.search(r"\b(\d{5})(?:-\d{4})?\s*$", mail)
        mail_zip = mail_zip or (mz.group(1) if mz else "")
        if addr and norm_addr(mail).startswith(norm_addr(addr) + " "):
            mail = addr
        elif mz:  # drop the trailing ZIP so the mailing street/city line reads cleanly
            mail = mail[:mz.start()].strip()
    mail_state = st_abbr(g("mail_state")) or (zip_state(mail_zip) if spec.get("mail_tail") else "")
    return {
        "tag": str(g("tag")).strip(), "cid": str(g("tag")).strip(), "addr": norm_addr(addr),
        "zip": str(g("zip") or "")[:5], "county": county, "muni": (g("muni") or "").strip().title(),
        "owner": (g("owner") or "").strip(), "careof": "", "mail": norm_addr(mail),
        "mail_city": (g("mail_city") or "").strip().title(), "mail_state": mail_state,
        "mail_zip": mail_zip, "occ": occ, "landuse": g("landuse"),
        "units": int(num(g("units")) or 1), "units_raw": int(num(g("units")) or 0), "sqft": None, "res_sqft": int(num(g("res_sqft")) or 0) or None,
        "year": int(year) if year else None, "value": int(value) if value else None, "tax_bal": 0, "vac_year": 0,
        "sale_date": (sale_date_parts(a, spec["sale_date_parts"]) if spec.get("sale_date_parts")
                      else sale_date_fmt(g("sale_date"), spec["sale_date_format"]) if spec.get("sale_date_format")
                      else sale_date(g("sale_date"))), "sale_price": int(price) if price else None,
        "home_state": state,
        "x": {k: a.get(k) for k in spec.get("extra", [])},
    }


def fields(spec):
    out = []
    for v in spec["map"].values():
        out += v if isinstance(v, list) else [v]
    if spec.get("addr_unit"):
        out.append(spec["addr_unit"])
    out += list((spec.get("sale_date_parts") or {}).values())  # S1 Change 2: request the split date fields
    return ",".join(dict.fromkeys(out + list(spec.get("extra", []))))


def run(key):
    cfg = metros.METROS[key]
    reset_future_rejected()  # the future sale-date count is per market run (score writes it to coverage.json)
    want = {s["tag"] for s in load("signals.json.gz", []) or [] if s["tag"]}
    out, seen = [], set()
    failed = []
    for c in cfg["counties"]:
        spec = c["parcels"]
        kw = {"page": spec.get("page", 2000), "order": spec.get("order", "OBJECTID"), "paging": spec.get("paging", "offset")}
        if spec.get("timeout"):  # optional per-source request timeout (seconds), same key as signal layers
            kw["timeout"] = spec["timeout"]
        before = len(out)
        try:
            for a in arcgis(spec["url"], spec["where"], fields(spec), **kw):
                r = row(a, spec, c["name"], cfg["state"])
                if r["tag"] not in seen:
                    seen.add(r["tag"]); out.append(r)
            missing = sorted(t for t in want if t not in seen)
            idf = spec["map"]["tag"]
            flt = spec.get("id_filter")
            if flt:  # keep only ids another free layer says are houses (e.g. San Bernardino: assessor use code by APN)
                ok = set()
                for i in range(0, len(missing), 200):
                    ids = ",".join("'%s'" % t.replace("'", "") for t in missing[i:i + 200])
                    ok |= {str(a[flt["id"]]).strip() for a in arcgis(flt["url"], "%s IN (%s) AND (%s)" % (flt["id"], ids, flt["where"]), flt["id"], page=2000, order=flt.get("order", "OBJECTID"))}
                print(f"{key} id_filter: {len(ok)} of {len(missing)} signal parcels pass", flush=True)
                if not ok:
                    raise RuntimeError("id_filter returned nothing; refusing to publish an unfiltered list")
                missing = [t for t in missing if t in ok]
            for i in range(0, len(missing), 200):
                ids = ",".join("'%s'" % t.replace("'", "") for t in missing[i:i + 200])
                w = "%s IN (%s)" % (idf, ids)
                if spec.get("res_where"):  # keep the land-use filter on the by-id backfill so a code case on a strip mall does not make the call list
                    w = "(%s) AND (%s)" % (w, spec["res_where"])
                for a in arcgis(spec["url"], w, fields(spec), **kw):
                    r = row(a, spec, c["name"], cfg["state"])
                    if r["tag"] not in seen:
                        seen.add(r["tag"]); out.append(r)
            if spec.get("addr_field"):  # address-only signals (no parcel id): fetch their parcels by situs address
                have = {r["addr"] for r in out}
                from .score import akey
                want_a = {s["addr"] for s in load("signals.json.gz", []) or [] if not s["tag"] and s["addr"]}
                # ask for the address as written and without its directional (LA County situs drops it on most streets)
                addrs = sorted({x for a in want_a for x in (a, akey(a, True)) if x and x not in have})
                for i in range(0, len(addrs), 100):
                    w = "%s IN (%s)" % (spec["addr_field"], ",".join("'%s'" % x.replace("'", "''") for x in addrs[i:i + 100]))
                    for extra in (spec.get("addr_where"), spec.get("res_where")):
                        if extra:
                            w = "(%s) AND (%s)" % (w, extra)
                    for a in arcgis(spec["url"], w, fields(spec), **kw):
                        r = row(a, spec, c["name"], cfg["state"])
                        if r["tag"] not in seen:
                            seen.add(r["tag"]); out.append(r)
            print(f"{key} parcels: {c['name']} {len(out) - before} rows", flush=True)
            if source_check(f"parcels:{c['name']}", len(out) - before):
                failed.append(c["name"])
        except Exception as e:  # noqa: BLE001  keep the other counties, but the guard trips the market (no silent partial)
            source_check(f"parcels:{c['name']}", 0, error=e)
            failed.append(c["name"])
    if failed and not out:
        raise RuntimeError(f"{key}: every parcel source failed: {failed}")
    join_sales_layers(key, cfg, out)
    save("parcels.json.gz", out)
    if failed:
        raise RuntimeError(f"{key}: parcel sources failed the row guard: {failed} (previous leads.json is kept)")
    return len(out)


def join_sales(parcels, sales, jf="GPIN", pf="tag", date_f="Sales_Date", price_f="Sale_Price"):
    """S4: attach the latest sale per parcel from a sales layer joined by tag. Returns parcels matched."""
    latest = {}
    for s in sales:
        t = s.get(jf)
        if t in (None, ""):
            continue
        t = str(t).strip()
        d = sale_date(s.get(date_f))  # future dates are blanked by the shared rule
        if not d:
            continue
        if t not in latest or d > latest[t][0]:
            latest[t] = (d, s.get(price_f))
    n = 0
    for p in parcels:
        hit = latest.get(str(p.get(pf) or "").strip())
        if hit:
            p["sale_date"] = hit[0]
            p["sale_price"] = int(num(hit[1])) if num(hit[1]) else None
            n += 1
    return n


def join_sales_layers(key, cfg, out):
    """Opt-in county key sales_layer (cash-buyer S4, Virginia Beach). A failure is nonblocking: parcels keep no sale,
    and score keeps the previous buyers.json (marker data/<m>/sales_layer_failed.json, removed on success)."""
    from ..util import market_dir
    marker = market_dir() / "sales_layer_failed.json"
    specs = [c["sales_layer"] for c in cfg.get("counties", []) if c.get("sales_layer")]
    if not specs:
        return
    import datetime as dt
    ok = True
    for sl in specs:
        cutoff = (dt.date.today() - dt.timedelta(days=30 * sl.get("months", 18))).isoformat()
        where = sl.get("where", "1=1").replace("{cutoff}", cutoff)
        j = sl.get("join", {})
        m = sl.get("map", {})
        fields = ",".join(dict.fromkeys([j.get("sales_field", "GPIN"), m.get("sale_date", "Sales_Date"), m.get("sale_price", "Sale_Price")]))
        try:
            sales = list(arcgis(sl["url"], where, fields, page=sl.get("page", 2000), order=sl.get("order", "OBJECTID"),
                                timeout=sl.get("timeout", 120)))
            n = join_sales(out, sales, j.get("sales_field", "GPIN"), j.get("parcel_tag", "tag"),
                           m.get("sale_date", "Sales_Date"), m.get("sale_price", "Sale_Price"))
            print(f"{key} sales_layer: {len(sales)} sales, {n} parcels matched", flush=True)
        except Exception as e:  # noqa: BLE001  nonblocking
            ok = False
            print(f"::warning title={key} sales_layer failed::{str(e)[:200]} (nonblocking; previous buyers.json kept)", flush=True)
    if ok:
        marker.unlink(missing_ok=True)
    else:
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text("{}\n")
