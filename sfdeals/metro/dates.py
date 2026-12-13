"""One date parser for signal rows (spec fix-signal-dates, C1): anything a layer or CSV hands us -> 'YYYY-MM-DD', or ''.

Handles ArcGIS epoch milliseconds, epoch seconds (Pittsburgh create_date_UNIX), ISO dates and timestamps with or without
a time zone (Socrata floating timestamps), MM-DD-YYYY, M/D/YYYY and M/D/YY with an optional time (Salt Lake
'3/11/19 11:27 AM'), and DD-Mon-YY / DD-Mon-YYYY (Portland '23-Feb-01'). It never guesses: a bare year, a value outside
1970-2100 or a string it does not recognise gives ''. Dates are read as written (a timezone offset is not applied);
epoch values are UTC, as parcels.ms_date does. parcels.sale_date is left alone on purpose: widening it would change
the cash buyer lists."""
import datetime as dt
import re

MON = {m: i for i, m in enumerate(("JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"), 1)}
LO, HI = 1970, 2100


def _ymd(y, m, d):
    try:
        y, m, d = int(y), int(m), int(d)
        if not LO <= y <= HI:
            return ""
        return dt.date(y, m, d).isoformat()
    except (TypeError, ValueError):
        return ""


def _year2(y):
    """Two-digit years: 00-69 -> 2000s, 70-99 -> 1900s; four-digit years unchanged."""
    y = int(y)
    return y if y >= 100 else (2000 + y if y < 70 else 1900 + y)


def _epoch(n):
    n = float(n)
    if abs(n) >= 1e11:  # milliseconds (ArcGIS esriFieldTypeDate)
        n /= 1000.0
    elif abs(n) < 1e8:  # a year, a count, a small id: not a timestamp
        return ""
    try:
        return _ymd(*dt.datetime.fromtimestamp(n, dt.timezone.utc).timetuple()[:3])
    except (OverflowError, OSError, ValueError):
        return ""


def parse_date(v):
    if v is None or isinstance(v, bool):
        return ""
    if isinstance(v, (int, float)):
        return _epoch(v) if v == v else ""  # NaN
    s = str(v).strip()
    if not s:
        return ""
    if re.fullmatch(r"-?\d{9,}(\.\d+)?", s):
        return _epoch(s)
    m = re.match(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[T\s])", s)
    if m:
        return _ymd(*m.groups())
    m = re.match(r"(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})(?:$|[T\s,])", s)
    if m:  # US order: month first
        return _ymd(_year2(m.group(3)), m.group(1), m.group(2))
    m = re.match(r"(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s,]+(\d{4}|\d{2})(?:$|[T\s])", s)
    if m and m.group(2).upper() in MON:
        return _ymd(_year2(m.group(3)), MON[m.group(2).upper()], m.group(1))
    return ""
