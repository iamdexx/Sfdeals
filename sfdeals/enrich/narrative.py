"""Dossier -> short plain-English narrative: why this lead, why now, suggested opener.

Default provider is the deterministic template below: free, offline, runs in CI. An LLM provider can be plugged in
but is OFF unless BOTH SFD_NARRATIVE_PROVIDER=llm and SFD_LLM_API_KEY / SFD_LLM_ENDPOINT are set in the environment
(no key is committed, nothing calls a paid API by default). Every narrative, template or LLM, must pass guard.py
(no outreach promises, no facts the dossier does not contain); an LLM answer that fails falls back to the template."""
import json
import os
import re
import urllib.request

from . import guard

NARRATIVE_VERSION = "1.0"
CAT_ORDER = ["foreclosure", "tax_sale", "tax_default", "estate", "condition", "vacancy", "abatement", "code", "long_held", "other"]


def _money(x):
    return "${:,}".format(int(round(x)))


def _owner_name(o):
    """'FIELD, THOMAS ROSS' -> 'Thomas Field'. Names without the 'LAST, FIRST' comma have an unknown order
    (e.g. 'TREGO DENNIS-KYUNG S'), so the opener does not guess a first name and asks for the owner instead."""
    n = (o or {}).get("name") or ""
    if not n or (o or {}).get("entity"):
        return None
    n = re.split(r"\s*[&/;]\s*|\s+AND\s+", n)[0].strip()
    if "," not in n:
        return None
    last, first = [x.strip() for x in n.split(",", 1)]
    if not first or not last:
        return None
    n = first.split()[0] + " " + last
    return " ".join("-".join(p.capitalize() for p in w.split("-")) for w in n.split())


def _pick(d):
    ev = [e for e in d["signals"]]
    return sorted(ev, key=lambda e: (CAT_ORDER.index(e["category"]) if e["category"] in CAT_ORDER else 99, -(e.get("points") or 0)))


def _amount(e):
    for k in ("owed", "amount", "min_bid", "due", "judgment"):
        if e["amounts"].get(k):
            return k, e["amounts"][k]
    return None, None


def _latest_date(e):
    ds = [v for v in e["dates"].values() if v]
    return max(ds) if ds else None


def template(d):
    o, ev = d["owner"], _pick(d)
    real = [e for e in ev if e["category"] != "long_held" and not e.get("tag_only")]
    who = "Absentee owner" if o["absentee"] else "Owner-occupied or unknown occupancy"
    if o["out_of_state"] and o.get("mail_state"):
        who += " mailing out of state (%s)" % o["mail_state"]
    elif o["absentee"] and o.get("mailing"):
        who += " with a separate mailing address"
    labels, seen = [], set()
    for e in real:  # one label per signal type (a parcel with 3 code cases is one record type)
        if e["signal"] not in seen:
            seen.add(e["signal"]); labels.append(e["label"])
    why = who + ". "
    if labels:
        why += "%d public distress record type%s: %s. " % (d["signal_count"], "s" if d["signal_count"] > 1 else "", "; ".join(labels[:4]))
    else:
        why += "No distress filing beyond ownership pattern. "
    parts = [p for p in d["score"]["breakdown"] if not p.get("unattributed")]
    if d["score"]["total"] is not None:
        why += "Score %s%s." % (d["score"]["total"], (" (" + ", ".join("%+d %s" % (p["points"], p["label"]) for p in parts[:4]) + ")") if parts else "")

    now = []
    for e in real[:3]:
        k, amt = _amount(e)
        dt_ = _latest_date(e)
        bits = [e["label"]]
        if amt:
            bits.append(_money(amt) + (" minimum bid" if k == "min_bid" else " judgment" if k == "judgment" else " owed"))
        if e["ids"].get("case"):
            bits.append("case " + e["ids"]["case"])
        if dt_:
            bits.append(("since " if len(dt_) == 4 else "dated ") + dt_)
        now.append(", ".join(bits))
    why_now = ("Latest records: " + "; ".join(now) + ".") if now else ""
    if d.get("latest_signal_date"):
        why_now += " Most recent dated record: %s." % d["latest_signal_date"]
    h = d.get("hold") or {}
    if h.get("years") is not None:
        why_now += " Held about %s years (last recorded sale %s)." % (h["years"], h["since"])
    elif h.get("basis"):
        why_now += " Ownership: %s." % h["basis"]
    eq = d.get("equity") or {}
    if eq.get("public_claims") and eq.get("assessed_value"):
        why_now += " Public claims are %s of %s assessed value (assessed, not market)." % (_money(eq["public_claims"]), _money(eq["assessed_value"]))
    pdo = d.get("possible_deceased_owner")
    if pdo:
        bits = [b for b in (("for " + pdo["obit_name"]) if pdo.get("obit_name") else "", ("in " + pdo["obit_city"]) if pdo.get("obit_city") else "",
                            ("died " + pdo["died"]) if pdo.get("died") else ("published " + pdo["published"]) if pdo.get("published") else "") if b]
        why_now += " Possible estate: an unconfirmed %s-confidence obituary match%s. Verify before any contact." % (
            pdo.get("confidence") or "possible", (" (" + ", ".join(bits) + ")") if bits else "")
    if not why_now.strip():
        why_now = "No dated filing in the record; timing unknown. Verify current status with the county before outreach."
    else:
        why_now += " Records can be paid or closed since publication; verify current status before outreach."

    name, addr = _owner_name(o), d["parcel"]["situs"]
    place = "the property at %s" % addr if addr else "your property"
    if pdo:
        opener = ("Mail first, no call. Letter: \"I'm a local real estate investor writing about %s. If you are handling this property "
                  "and ever want to talk about options for it, I'd be glad to answer questions. No pressure, and no reply is needed.\"" % place)
    elif name:
        opener = "\"Hi, is this %s? I'm a local real estate investor reaching out about %s. Do you still own it, and have you thought about selling?\"" % (name, place)
    elif o.get("name") and not o.get("entity"):
        opener = "\"Hi, I'm a local real estate investor trying to reach the owner of %s. Is that you, and have you thought about selling?\"" % place
    elif o.get("entity") and o.get("name"):
        opener = "\"Hi, I'm a local real estate investor trying to reach whoever handles %s. Is the owner open to an offer on it?\"" % place
    else:
        opener = "Owner name not published; mail the property and mailing address first. Letter: \"I'm a local real estate investor interested in %s. If you've thought about selling, I'd like to talk.\"" % place
    return {"why_this_lead": why.strip(), "why_now": why_now.strip(), "opener": opener}


class TemplateProvider:
    name = "template"

    def generate(self, dossier):
        return template(dossier)


class LLMProvider:
    """OpenAI-compatible chat-completions endpoint. Only built when the env opts in; never used in CI or tests
    unless a transport is injected. The model gets the dossier JSON only and must return the three fields."""
    name = "llm"

    def __init__(self, key, endpoint, model, transport=None):
        self.key, self.endpoint, self.model, self.transport = key, endpoint, model, transport or self._post

    def _post(self, body):
        req = urllib.request.Request(self.endpoint, data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + self.key, "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())

    def generate(self, dossier):
        prompt = ("Write three short fields as JSON {why_this_lead, why_now, opener} for a real-estate investor about this lead. "
                  "Use ONLY facts in the dossier; do not add numbers, names or dates that are not in it. The opener is what the "
                  "investor says to the owner: no promises about timing, callbacks, closing dates, price or cash. Dossier: ")
        r = self.transport({"model": self.model, "response_format": {"type": "json_object"},
                            "messages": [{"role": "user", "content": prompt + json.dumps({k: v for k, v in dossier.items() if k != "narrative"})}]})
        out = json.loads(r["choices"][0]["message"]["content"])
        return {k: str(out.get(k) or "") for k in ("why_this_lead", "why_now", "opener")}


def provider(env=None):
    env = os.environ if env is None else env
    if env.get("SFD_NARRATIVE_PROVIDER") == "llm" and env.get("SFD_LLM_API_KEY") and env.get("SFD_LLM_ENDPOINT"):
        return LLMProvider(env["SFD_LLM_API_KEY"], env["SFD_LLM_ENDPOINT"], env.get("SFD_LLM_MODEL", ""))
    return TemplateProvider()


def generate(dossier, prov=None):
    """-> {why_this_lead, why_now, opener, provider, version, guard}. Falls back to the template on any LLM error or
    guard failure; a template that fails the guard is a bug and raises (the tests run it on every sample market)."""
    prov = prov or TemplateProvider()
    if prov.name != "template":
        try:
            nar = prov.generate(dossier)
            if not guard.check_narrative(nar, dossier):
                return {**nar, "provider": prov.name, "version": NARRATIVE_VERSION, "guard": "pass"}
        except Exception:  # noqa: BLE001  network, quota, bad JSON: the template is always the answer
            pass
    nar = template(dossier)
    bad = guard.check_narrative(nar, dossier)
    if bad:
        raise ValueError(f"template narrative failed guard for {dossier['tag']}: {bad[:3]}")
    return {**nar, "provider": "template", "version": NARRATIVE_VERSION, "guard": "pass"}
