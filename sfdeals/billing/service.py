"""Entitlements, trial, trace metering and period close (spec sections 4-5). Server UTC is authoritative.

BillingService(store, cfg, billing_provider, now=callable) is framework-agnostic; api.py wraps it in
HTTP-shaped handlers that the Cloudflare Pages Functions port mirrors."""
import datetime as dt
import hashlib
import json
import secrets
import uuid

from .billing_provider import NullProvider
from .config import load_config, resell_authorized
from .providers import DNC_WARNING, ProviderError


def utcnow():
    return dt.datetime.now(dt.timezone.utc)


def iso(t):
    return t.astimezone(dt.timezone.utc).isoformat()


def parse(s):
    return dt.datetime.fromisoformat(s) if s else None


def add_month(t):
    y, m = (t.year + (t.month // 12), t.month % 12 + 1)
    day = min(t.day, [31, 29 if y % 4 == 0 and (y % 100 or y % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1])
    return t.replace(year=y, month=m, day=day)


def h(s):
    return hashlib.sha256(s.encode()).hexdigest()


class Refused(Exception):
    """An API-level refusal: status code + machine code."""

    def __init__(self, status, code, msg=""):
        super().__init__(msg or code)
        self.status, self.code = status, code


class BillingService:
    def __init__(self, store, cfg=None, billing=None, now=utcnow):
        self.s, self.cfg, self.now = store, cfg or load_config(), now
        self.billing = billing or NullProvider()
        self.rate = {}

    # ---- entitlement ----------------------------------------------------------------------------
    def _plan_fields(self, plan):
        p = self.cfg["plans"][plan]
        return {"plan": plan, "included_traces": p["included_traces"], "metros_allowed": "*" if p["metros"] is None else "home",
                "held_cap": p["held_cap"], "list_cap": p["list_cap"], "export_rows_cap": p["export_rows_cap"],
                "webhook_enabled": int(p["webhook"]), "inbound_enabled": int(p["inbound"])}

    def get(self, user_id):
        return self.s.one("SELECT * FROM entitlement WHERE user_id=?", (user_id,))

    def ensure(self, user_id, home_metro=None):
        """Criterion 4: a new visitor is free with home_metro = first metro opened, held_cap 25."""
        e = self.get(user_id)
        if e:
            if not e["home_metro"] and home_metro:
                self.s.run("UPDATE entitlement SET home_metro=? WHERE user_id=?", (home_metro, user_id))
            return self.refresh(user_id)
        t = self.cfg["trace"]
        f = self._plan_fields("free")
        now = self.now()
        self.s.run("""INSERT INTO entitlement (user_id, plan, status, home_metro, period_start, period_end, included_traces,
            overage_cap_cents, overage_price_cents, metros_allowed, held_cap, list_cap, export_rows_cap, webhook_enabled,
            inbound_enabled, trace_mode, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                   (user_id, "free", "active", home_metro, iso(now), iso(add_month(now)), 0, t["overage_cap_cents_default"],
                    t["overage_cents"], f["metros_allowed"], f["held_cap"], f["list_cap"], f["export_rows_cap"],
                    f["webhook_enabled"], f["inbound_enabled"], self._mode(), iso(now)))
        return self.get(user_id)

    def _mode(self):
        return "resell" if self.cfg["trace"]["default_mode"] == "resell" and resell_authorized(self.cfg) else "byo_key"

    def _set(self, user_id, **kw):
        kw["updated_at"] = iso(self.now())
        self.s.run("UPDATE entitlement SET " + ",".join(f"{k}=?" for k in kw) + " WHERE user_id=?", (*kw.values(), user_id))

    def _start_period(self, user_id, plan, start):
        f = self._plan_fields(plan)
        self._set(user_id, **f, period_start=iso(start), period_end=iso(add_month(start)), traces_used=0, overage_used=0,
                  export_rows_used=0, overage_price_cents=self.cfg["trace"]["overage_cents"])

    def refresh(self, user_id):
        """Apply time-based transitions: trial end (18), past_due grace (22), period rollover (13)."""
        e = self.get(user_id)
        now = self.now()
        if e["plan"] == "trial" and now >= parse(e["trial_ends_at"]):
            if e["card_on_file"]:
                self._set(user_id, status="active")
                self._start_period(user_id, "pro", parse(e["trial_ends_at"]))
            else:
                self._set(user_id, status="active")
                self._start_period(user_id, "free", now)
        e = self.get(user_id)
        if e["status"] == "past_due" and e["grace_until"] and now >= parse(e["grace_until"]):
            self._start_period(user_id, "free", now)
            self._set(user_id, status="canceled")
        e = self.get(user_id)
        if e["status"] == "canceled" and e["plan"] == "pro" and now >= parse(e["period_end"]):
            self._start_period(user_id, "free", now)
        e = self.get(user_id)
        while e["plan"] == "pro" and now >= parse(e["period_end"]):
            self.close_period(user_id)
            self._start_period(user_id, "pro", parse(e["period_end"]))
            e = self.get(user_id)
        if e["plan"] == "free" and now >= parse(e["period_end"]):
            self._set(user_id, period_start=iso(now), period_end=iso(add_month(now)), export_rows_used=0)
        return self.get(user_id)

    def public(self, user_id):
        """GET /api/entitlement payload: never includes provider ids (criterion 28)."""
        e = dict(self.refresh(user_id))
        for k in ("provider_customer_id", "provider_subscription_id", "email"):
            e.pop(k, None)
        e["metros_allowed"] = "*" if e["metros_allowed"] == "*" else [e["home_metro"]] if e["home_metro"] else []
        return e

    def can_open_metro(self, user_id, metro):
        e = self.refresh(user_id)
        return e["metros_allowed"] == "*" or metro == e["home_metro"]

    # ---- trial ----------------------------------------------------------------------------------
    def start_trial(self, user_id, email, ip, device_id=None):
        """Criteria 16, 19: 7 days, 20 traces, all Pro features; one per email; <=5 starts per IP per day."""
        tc = self.cfg["trial"]
        now = self.now()
        day = now.date().isoformat()
        email_n = (email or "").strip().lower()
        with self.s.tx():
            if tc["one_per_email"] and email_n and self.s.one("SELECT 1 FROM trial_claim WHERE kind='email' AND value=?", (h(email_n),)):
                raise Refused(409, "trial_used")
            if device_id and self.s.one("SELECT 1 FROM trial_claim WHERE kind='device' AND value=?", (h(device_id),)):
                raise Refused(409, "trial_used")
            n = self.s.one("SELECT COUNT(*) n FROM trial_claim WHERE kind='ip' AND value=? AND day=?", (h(ip), day))["n"]
            if n >= tc["max_starts_per_ip_per_day"]:
                raise Refused(429, "trial_rate_limited")
            for kind, v in (("email", email_n), ("ip", ip), ("device", device_id)):
                if v:
                    self.s.run("INSERT INTO trial_claim VALUES (?,?,?,?,?)", (kind, h(v), day, user_id, iso(now)))
        self.ensure(user_id)
        end = now + dt.timedelta(days=tc["days"])
        self._start_period(user_id, "trial", now)
        self._set(user_id, status="trialing", trial_started_at=iso(now), trial_ends_at=iso(end), period_end=iso(end), email=email_n)
        return self.get(user_id)

    # ---- license keys (phase 0 auth) ------------------------------------------------------------
    def issue_license(self, user_id):
        key = secrets.token_urlsafe(18)[:24]
        self.s.run("INSERT INTO license VALUES (?,?,?,NULL)", (h(key), user_id, iso(self.now())))
        return key  # shown once to the admin; only the hash is stored

    def redeem(self, license_key):
        """Criterion 6: valid key -> pro/active, all metros, held_cap 300, 200 traces. Returns session token."""
        row = self.s.one("SELECT * FROM license WHERE key_hash=?", (h(license_key or ""),))
        if not row:
            raise Refused(401, "invalid_license")
        uid = row["user_id"]
        self.ensure(uid)
        self.s.run("UPDATE license SET redeemed_at=? WHERE key_hash=?", (iso(self.now()), row["key_hash"]))
        e = self.get(uid)
        if e["plan"] != "pro":
            self._start_period(uid, "pro", self.now())
        self._set(uid, status="active", grace_until=None)
        token = secrets.token_urlsafe(32)
        self.s.run("INSERT INTO session VALUES (?,?,?)", (h(token), uid, iso(self.now())))
        return token, uid

    def user_for_token(self, token):
        row = self.s.one("SELECT user_id FROM session WHERE token_hash=?", (h(token or ""),)) if token else None
        return row["user_id"] if row else None

    # ---- caps -----------------------------------------------------------------------------------
    def set_cap(self, user_id, cap_cents):
        e = self.refresh(user_id)
        mx = self.cfg["trace"]["overage_cap_cents_max"]
        floor = e["overage_used"] * e["overage_price_cents"]
        if not 0 <= cap_cents <= mx:
            raise Refused(400, "cap_out_of_range")
        self._set(user_id, overage_cap_cents=max(cap_cents, floor))
        return self.get(user_id)

    # ---- opt-out --------------------------------------------------------------------------------
    def opt_out(self, metro, tag):
        self.s.run("INSERT OR IGNORE INTO opt_out VALUES (?,?,?)", (metro, tag, iso(self.now())))
        self.s.run("DELETE FROM trace_cache WHERE metro=? AND lead_tag=?", (metro, tag))

    # ---- the meter ------------------------------------------------------------------------------
    def trace(self, user_id, metro, lead, provider, idempotency_key=None, trace_type="instant"):
        """POST /api/trace core. lead: {tag, addr, city, state, zip, owner}. Allocation order (5.3.3):
        trial -> included -> overage (under cap) -> refuse BEFORE calling the provider.
        Only hits count. Misses, errors and cache hits cost 0 and increment nothing."""
        e = self.refresh(user_id)
        tag = lead["tag"]
        if not self.can_open_metro(user_id, metro):
            raise Refused(402, "metro_locked")
        if e["plan"] == "free":
            raise Refused(402, "upgrade_required")
        if self.s.one("SELECT 1 FROM opt_out WHERE metro=? AND lead_tag=?", (metro, tag)):
            raise Refused(451, "opted_out")
        key = idempotency_key or h(f"{user_id}|{metro}|{tag}|{trace_type}|{e['period_start']}")
        prev = self.s.one("SELECT * FROM trace_event WHERE idempotency_key=?", (key,))
        if prev and prev["outcome"] != "pending":
            return self._resp(prev, self.get(user_id), replay=True)
        now = self.now()
        # rate limit (spec 4: max 3 calls/minute/user)
        win = [t for t in self.rate.get(user_id, []) if (now - t).total_seconds() < 60]
        if len(win) >= self.cfg["trace"]["rate_limit_per_minute"]:
            raise Refused(429, "rate_limited")
        self.rate[user_id] = win + [now]
        cache = self.s.one("SELECT * FROM trace_cache WHERE metro=? AND lead_tag=?", (metro, tag))
        fresh = cache and (cache["hit"] or (now - parse(cache["traced_at"])).days < self.cfg["trace"]["cache_days"])
        if fresh and (now - parse(cache["traced_at"])).days < self.cfg["trace"]["cache_days"]:
            ev = self._event(user_id, key, metro, tag, trace_type, "cached", "none", 0, 0, True, None, cache["result_json"], e)
            return self._resp(ev, self.get(user_id))
        byo = provider.mode == "byo_key"
        # reserve: decide the bucket atomically and insert a pending event (criterion 10)
        with self.s.tx():
            e = self.get(user_id)
            bucket = "none" if byo else self._bucket(e)
            if bucket == "blocked":
                code = "trial_limit" if e["plan"] == "trial" else "cap_reached"
                raise Refused(402, code)
            price = e["overage_price_cents"] if bucket == "overage" else 0
            col = {"trial": "traces_used", "included": "traces_used", "overage": "overage_used"}.get(bucket)
            if col:  # reserve the slot now so a concurrent request sees it; released on miss/error
                self.s.run(f"UPDATE entitlement SET {col}={col}+1 WHERE user_id=?", (user_id,))
            evid = uuid.uuid4().hex
            if prev:  # stale pending row from a crashed attempt: reuse its key
                self.s.run("DELETE FROM trace_event WHERE idempotency_key=?", (key,))
            self.s.run("""INSERT INTO trace_event (id,user_id,idempotency_key,metro,lead_tag,trace_type,outcome,billed_as,
                price_cents,period_start,created_at) VALUES (?,?,?,?,?,?,'pending',?,?,?,?)""",
                       (evid, user_id, key, metro, tag, trace_type, bucket, price, e["period_start"], iso(now)))
        try:
            r = provider.lookup(lead.get("addr", ""), lead.get("city", ""), lead.get("state", ""), lead.get("zip", ""), lead.get("owner"))
        except ProviderError:
            self._settle(evid, user_id, col, "error", 0, False, None, None)
            raise Refused(503, "trace_unavailable")
        if not r["hit"]:
            self._settle(evid, user_id, col, "miss", 0, False, r.get("ref"), json.dumps({"phones": [], "emails": []}))
            self._cache(metro, tag, False, {"phones": [], "emails": []})
            return self._resp(self.s.one("SELECT * FROM trace_event WHERE id=?", (evid,)), self.get(user_id))
        phones = provider.dnc_scrub(r["phones"])
        result = {"phones": phones, "emails": r["emails"]}
        with self.s.tx():
            self.s.run("UPDATE trace_event SET outcome='hit', provider_cost_cents=?, dnc_scrubbed=1, provider_ref=?, result_json=? WHERE id=?",
                       (int(r["cost_cents"]), r.get("ref"), json.dumps(result), evid))
        self._cache(metro, tag, True, result)
        return self._resp(self.s.one("SELECT * FROM trace_event WHERE id=?", (evid,)), self.get(user_id))

    def _bucket(self, e):
        if e["plan"] == "trial":
            return "trial" if e["traces_used"] < e["included_traces"] else "blocked"
        if e["traces_used"] < e["included_traces"]:
            return "included"
        if e["status"] == "past_due":
            return "blocked"  # overage disabled during grace (criterion 22)
        if (e["overage_used"] + 1) * e["overage_price_cents"] <= e["overage_cap_cents"]:
            return "overage"
        return "blocked"

    def _settle(self, evid, user_id, col, outcome, cost, dnc, ref, result_json):
        with self.s.tx():
            if col:
                self.s.run(f"UPDATE entitlement SET {col}={col}-1 WHERE user_id=?", (user_id,))
            self.s.run("UPDATE trace_event SET outcome=?, billed_as='none', price_cents=0, provider_cost_cents=?, dnc_scrubbed=?, provider_ref=?, result_json=? WHERE id=?",
                       (outcome, cost, int(dnc), ref, result_json, evid))

    def _event(self, user_id, key, metro, tag, ttype, outcome, billed, price, cost, dnc, ref, result_json, e):
        evid = uuid.uuid4().hex
        self.s.run("""INSERT INTO trace_event (id,user_id,idempotency_key,metro,lead_tag,trace_type,outcome,billed_as,price_cents,
            provider_cost_cents,dnc_scrubbed,provider_ref,result_json,period_start,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                   (evid, user_id, key, metro, tag, ttype, outcome, billed, price, cost, int(dnc), ref, result_json, e["period_start"], iso(self.now())))
        return self.s.one("SELECT * FROM trace_event WHERE id=?", (evid,))

    def _cache(self, metro, tag, hit, result):
        self.s.run("INSERT OR REPLACE INTO trace_cache VALUES (?,?,?,?,?)", (metro, tag, int(hit), json.dumps(result), iso(self.now())))

    def sweep_pending(self):
        """Pending events older than pending_sweep_minutes become errors, uncharged (5.3.4)."""
        cutoff = iso(self.now() - dt.timedelta(minutes=self.cfg["trace"]["pending_sweep_minutes"]))
        for ev in self.s.all("SELECT * FROM trace_event WHERE outcome='pending' AND created_at<?", (cutoff,)):
            col = {"trial": "traces_used", "included": "traces_used", "overage": "overage_used"}.get(ev["billed_as"])
            self._settle(ev["id"], ev["user_id"], col, "error", 0, False, None, None)

    def _resp(self, ev, e, replay=False):
        res = json.loads(ev["result_json"] or '{"phones":[],"emails":[]}')
        for p in res.get("phones", []):
            if p.get("dnc"):
                p["warning"] = DNC_WARNING
        return {"status": ev["outcome"], "billed_as": ev["billed_as"], "price_cents": ev["price_cents"],
                "phones": res.get("phones", []), "emails": res.get("emails", []), "replay": replay,
                "disclaimer": "Public records only. Not a consumer report. Not for credit, tenant, employment or insurance decisions.",
                "usage": {"used": e["traces_used"], "included": e["included_traces"], "overage_used": e["overage_used"],
                          "cap_cents": e["overage_cap_cents"]}}

    def usage(self, user_id):
        e = self.refresh(user_id)
        return {"period_start": e["period_start"], "period_end": e["period_end"], "used": e["traces_used"],
                "included": e["included_traces"], "overage_used": e["overage_used"],
                "overage_cents": e["overage_used"] * e["overage_price_cents"], "cap_cents": e["overage_cap_cents"],
                "warnings": self.warnings(e)}

    def warnings(self, e):
        w = []
        if e["included_traces"]:
            pct = e["traces_used"] / e["included_traces"]
            if pct >= 1:
                w.append("included_100")
            elif pct >= 0.8:
                w.append("included_80")
        if e["overage_cap_cents"] and e["overage_used"] * e["overage_price_cents"] >= 0.8 * e["overage_cap_cents"]:
            w.append("cap_80")
        return w

    # ---- period close: overage on ONE monthly invoice line ---------------------------------------
    def close_period(self, user_id):
        e = self.get(user_id)
        cents = e["overage_used"] * e["overage_price_cents"]
        ref = None
        if cents:
            ref = self.billing.add_invoice_item(user_id, cents, f"Skip traces beyond {e['included_traces']} included "
                                                f"({e['overage_used']} x ${e['overage_price_cents'] / 100:.2f})", e["period_start"])
        self.s.run("INSERT OR REPLACE INTO usage_period_close VALUES (?,?,?,?,?,?,?)",
                   (user_id, e["period_start"], e["traces_used"], e["overage_used"], cents, ref, iso(self.now())))
        return {"overage_cents": cents, "invoice_ref": ref}

    # ---- billing webhooks -----------------------------------------------------------------------
    def apply_billing_event(self, ev):
        """Criterion 21: provider_event_id unique; a duplicate changes nothing."""
        with self.s.tx():
            if self.s.one("SELECT 1 FROM billing_event WHERE provider_event_id=?", (ev["id"],)):
                return False
            self.s.run("INSERT INTO billing_event VALUES (?,?,?,?)", (ev["id"], ev["type"], ev.get("payload_hash"), iso(self.now())))
        uid = ev["data"]["user_id"]
        self.ensure(uid)
        t = ev["type"]
        if t == "payment_failed":
            self._set(uid, status="past_due", grace_until=iso(self.now() + dt.timedelta(days=self.cfg["trace"]["past_due_grace_days"])))
        elif t == "payment_succeeded":
            self._set(uid, status="active", grace_until=None)
        elif t == "card_added":
            self._set(uid, card_on_file=1)
        elif t == "subscription_canceled":
            self._set(uid, status="canceled")
        return True

    def join_founding_list(self, email):
        self.s.run("INSERT OR IGNORE INTO founding_list VALUES (?,?)", (email.strip().lower(), iso(self.now())))
