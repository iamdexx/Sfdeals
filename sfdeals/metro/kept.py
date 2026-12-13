"""Bring a kept (stale) leads.json up to the current scoring contract.

When a market goes stale, util.keep_previous_leads keeps the last good leads.json. That file can predate the 100 clamp,
the independent-family count (nfam) and the newest-signal date (last_sig). normalize_kept() fixes what the stored rows
allow and nothing else:

  * score > 100  -> score_raw = the stored sum, score = 100 (an existing score_raw is never overwritten);
  * nfam         -> number of distinct signal families over the lead's signals and tags, only when that is derivable
                    (a lead that already has nfam keeps it);
  * last_sig     -> newest date on the stored signal rows (same rank.last_signal_ms as a fresh run), absent when no
                    stored row carries a date; an existing last_sig is only ever moved later, never earlier;
  * order        -> re-sorted by the published tie-break (raw score, nfam, last_sig, address).

The scores themselves are NOT re-computed (a kept file keeps the weights it was scored with), and no lead is added,
removed or flagged: the leads list, "hot" and "count" are exactly what they were.
"""
import datetime as dt
import time

from .families import family_of
from .rank import last_signal_ms, iso, rank_key
from . import metros

SCORE_MAX = 100


def _cfg_has_tag_layers(market):
    """True when the market config declares tag_only layers or derived rules (their names live in lead['tags'])."""
    cfg = metros.METROS.get(market) if market else None
    if not cfg:
        return True  # unknown config: do not assume anything about tags
    for c in cfg.get("counties", []):
        if any(x.get("tag_only") for x in (*c.get("signals", []), *c.get("derived", []))):
            return True
    return False


def normalize_kept(prev, market=None, now_ms=None):
    """Mutates and returns the kept leads.json dict. Safe to run repeatedly (idempotent)."""
    leads = prev.get("leads")
    if not isinstance(leads, list) or not leads:
        return prev
    now_ms = now_ms if now_ms is not None else time.time() * 1000
    tags_unknown_ok = not _cfg_has_tag_layers(market)  # a lead without a "tags" key has none only if the market has no tag layers
    last = {}  # id(lead) -> newest signal epoch ms (full timestamp, like a fresh run's tie-break), 0 = undated
    for l in leads:
        sc = l.get("score")
        if isinstance(sc, (int, float)) and sc > SCORE_MAX:
            l.setdefault("score_raw", sc)
            l["score"] = SCORE_MAX
        if "nfam" not in l and isinstance(l.get("signals"), dict) and ("tags" in l or tags_unknown_ok):
            names = [*l["signals"], *(l.get("tags") or [])]
            l["nfam"] = len({family_of(n) for n in names})
        groups = [v for v in (l.get("signals") or {}).values() if isinstance(v, list)]
        groups += [v for v in (l.get("tag_info") or {}).values() if isinstance(v, list)]
        ms = last_signal_ms(groups, now_ms)
        old = l.get("last_sig") or ""
        if old:  # an existing last_sig is only ever moved later
            try:
                ms = max(ms, int(dt.datetime.fromisoformat(old[:10]).replace(tzinfo=dt.timezone.utc).timestamp() * 1000))
            except ValueError:
                pass
        if ms:
            l["last_sig"] = iso(ms)
        last[id(l)] = ms
    leads.sort(key=lambda l: rank_key({"score": l.get("score_raw", l.get("score", 0)), "nfam": l.get("nfam", 0),
                                       "_last": last[id(l)], "addr": l.get("addr") or ""}))
    return prev
