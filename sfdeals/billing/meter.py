"""Trace meter math (pure, stateless). No users, no storage, no identity: it only answers
"given these counters, what would the next trace cost?" so the numbers in billing/config.json are
testable and the pricing page / plan card can be honest. Mirrors billing/meter.js (parity-tested).

Counters can only be enforced when something knows who the user is. This app has zero authentication
by order of Deaven, so nothing here is enforced server-side: see docs/billing.md "What works with zero auth".

state keys: plan ('free'|'trial'|'pro'), trace_mode ('byo_key'|'resell'), included_traces, traces_used,
overage_used, overage_price_cents, overage_cap_cents.
Allocation order: trial -> included -> overage (under cap) -> blocked. Only hits count; misses cost 0."""


def bucket(s):
    if s["trace_mode"] == "byo_key":
        return "none"          # the customer pays their own provider; we meter nothing
    if s["plan"] == "free":
        return "blocked"
    if s["plan"] == "trial":
        return "trial" if s["traces_used"] < s["included_traces"] else "blocked"
    if s["traces_used"] < s["included_traces"]:
        return "included"
    if (s["overage_used"] + 1) * s["overage_price_cents"] <= s["overage_cap_cents"]:
        return "overage"
    return "blocked"


def quote(s):
    b = bucket(s)
    msg = ""
    if b == "blocked":
        msg = ("Trial limit reached. Upgrade to keep tracing." if s["plan"] == "trial"
               else "Skip traces are a Pro feature." if s["plan"] == "free" else "Monthly cap reached. Raise cap in Plan.")
    return {"billed_as": b, "price_cents": s["overage_price_cents"] if b == "overage" else 0, "message": msg}


def warnings(s):
    w = []
    if s["included_traces"]:
        p = s["traces_used"] / s["included_traces"]
        if p >= 1:
            w.append("included_100")
        elif p >= 0.8:
            w.append("included_80")
    if s["overage_cap_cents"] and s["overage_used"] * s["overage_price_cents"] >= 0.8 * s["overage_cap_cents"]:
        w.append("cap_80")
    return w


def period_invoice_cents(s):
    """Overage owed for a closed period: ONE line on the monthly invoice, never per trace."""
    return s["overage_used"] * s["overage_price_cents"]


def apply_hit(s):
    """Return a new state after one billable hit (pure). Raises ValueError when blocked."""
    q = quote(s)
    if q["billed_as"] == "blocked":
        raise ValueError(q["message"])
    n = dict(s)
    if q["billed_as"] in ("trial", "included"):
        n["traces_used"] += 1
    elif q["billed_as"] == "overage":
        n["overage_used"] += 1
    return n
