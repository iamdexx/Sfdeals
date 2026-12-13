"""Quality order for leads that tie on score (spec: data-analyst/spec-quality-tiebreak.md).

Ranking key, highest first:  score (raw sum), number of independent signal families, most recent signal date,
then address.  Value is deliberately NOT a step (CEO Advisor, 2026-12-13): it pulled large non-target parcels in.
Only the order inside a score tie changes; no lead's score or hot status changes.
"""
import datetime as dt

# date-like fields found on signal rows across the metro layers (opened/date/filed/noticed/inspected/mailed/status_date/deed_date/sale_date/since)
DATE_KEYS = ("opened", "date", "filed", "noticed", "inspected", "mailed", "status_date", "deed_date", "sale_date", "since", "notice_date")
EPOCH_FLOOR_MS = 631152000000  # 1990-01-01: anything older is a unit or an id, not a signal date


def _ms(v, now_ms):
    """Epoch ms for one date-like value, or 0. Future dates (scheduled sales) count as today, not as the future."""
    try:
        if isinstance(v, bool):
            return 0
        if isinstance(v, (int, float)):
            ms = v if v > 1e11 else (dt.datetime(int(v), 1, 1, tzinfo=dt.timezone.utc).timestamp() * 1000 if 1990 <= v <= 2100 else 0)
        elif isinstance(v, str):
            v = v.strip()
            if len(v) == 4 and v.isdigit():
                ms = dt.datetime(int(v), 1, 1, tzinfo=dt.timezone.utc).timestamp() * 1000
            elif v[:4].isdigit() and v[4:5] == "-":
                ms = dt.datetime.fromisoformat(v[:10]).replace(tzinfo=dt.timezone.utc).timestamp() * 1000
            elif "/" in v:
                ms = dt.datetime.strptime(v.split()[0], "%m/%d/%Y").replace(tzinfo=dt.timezone.utc).timestamp() * 1000
            else:
                return 0
        else:
            return 0
    except (ValueError, OverflowError, OSError):
        return 0
    return int(min(ms, now_ms)) if ms >= EPOCH_FLOOR_MS else 0


def last_signal_ms(groups, now_ms):
    """Most recent date on any signal row. groups: iterables of signal-row lists (scoring signals and tag-only layers). 0 = no dated signal."""
    best = 0
    for items in groups:
        for it in items:
            for k in DATE_KEYS:
                if k in it:
                    best = max(best, _ms(it[k], now_ms))
    return best


def iso(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%d") if ms else ""


def rank_key(l):
    """Sort key for a lead dict carrying score, nfam, _last (epoch ms) and addr. Ascending sort = best first."""
    return (-l["score"], -l.get("nfam", 0), -l.get("_last", 0), l["addr"])
