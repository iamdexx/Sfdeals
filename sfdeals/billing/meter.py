"""Per-trace usage metering.

Each billing period a Pro account gets plans.pro.included_traces credits. A standard trace hit uses 1
credit, an instant hit uses 2 (config skip_trace.modes). Misses use 0. Credits beyond the allotment are
overage, billed at overage_cents_per_credit() which is never below markup x provider cost.

Every trace is appended to a JSONL ledger (one line per trace, never rewritten) so a period can be
re-billed or audited from the ledger alone. Each line carries an idempotency key so a retried request is
not charged twice."""
import datetime as dt
import json
import threading
import uuid
from dataclasses import asdict, dataclass
from pathlib import Path

from .config import load_config, overage_cents_per_credit
from .providers import TraceRequest, get_provider


class TraceNotAllowed(PermissionError):
    pass


def period_key(when=None):
    """Calendar-month billing period, UTC. TODO(stripe): switch to the subscription's own period once
    Stripe is live (current_period_start)."""
    when = when or dt.datetime.now(dt.timezone.utc)
    return when.strftime("%Y-%m")


@dataclass
class UsageLine:
    id: str
    account: str
    period: str
    at: str
    mode: str
    hit: bool
    credits: int
    provider: str
    cost_cents: float
    included_credits: int  # of this trace's credits, how many came from the allotment
    overage_credits: int
    overage_price_cents_per_credit: int
    charge_cents: int


class UsageMeter:
    def __init__(self, ledger_path, cfg=None):
        self.cfg = cfg or load_config()
        self.path = Path(ledger_path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    # ---- ledger -----------------------------------------------------------------------------------
    def lines(self, account=None, period=None):
        if not self.path.exists():
            return []
        out = []
        for raw in self.path.read_text().splitlines():
            if not raw.strip():
                continue
            d = json.loads(raw)
            if (account is None or d["account"] == account) and (period is None or d["period"] == period):
                out.append(d)
        return out

    def _append(self, line):
        with self.path.open("a") as f:
            f.write(json.dumps(asdict(line), sort_keys=True) + "\n")

    # ---- math -------------------------------------------------------------------------------------
    def allotment(self, plan):
        return int(self.cfg["plans"][plan]["included_traces"])

    def credits_for(self, mode, hit):
        return int(self.cfg["skip_trace"]["modes"][mode]["credits"]) if hit else 0

    def summary(self, account, plan, period=None):
        period = period or period_key()
        ls = self.lines(account, period)
        used = sum(l["credits"] for l in ls)
        allot = self.allotment(plan)
        over = sum(l["overage_credits"] for l in ls)
        return {
            "account": account, "period": period, "plan": plan,
            "included": allot, "used": used, "remaining": max(0, allot - used),
            "overage_credits": over, "overage_cents": sum(l["charge_cents"] for l in ls),
            "cost_cents": round(sum(l["cost_cents"] for l in ls), 4),
            "traces": len(ls), "hits": sum(1 for l in ls if l["hit"]),
        }

    def quote(self, account, plan, mode, period=None):
        """What a hit would cost the user right now, before tracing (for the confirm dialog)."""
        s = self.summary(account, plan, period)
        need = self.credits_for(mode, True)
        inc = min(need, s["remaining"])
        over = need - inc
        price = overage_cents_per_credit(self.cfg)
        allowed = over == 0 or self.cfg["plans"][plan]["overage_allowed"]
        return {"credits": need, "from_allotment": inc, "overage_credits": over,
                "charge_cents": over * price if allowed else None, "allowed": allowed}

    # ---- the one entry point ----------------------------------------------------------------------
    def trace(self, account, plan, req: TraceRequest, idempotency_key=None, provider=None, when=None):
        """Run a trace through the provider and meter it. Raises TraceNotAllowed if the plan has no
        skip_trace feature or would go into overage without overage_allowed."""
        from .paywall import can
        if not can(plan, "skip_trace", self.cfg):
            raise TraceNotAllowed(f"plan {plan} does not include skip tracing")
        when = when or dt.datetime.now(dt.timezone.utc)
        period = period_key(when)
        with self._lock:
            if idempotency_key:
                for l in self.lines(account, period):
                    if l["id"] == idempotency_key:
                        return l, None  # already metered; caller should use its cached result
            q = self.quote(account, plan, req.mode, period)
            if not q["allowed"]:
                raise TraceNotAllowed("trace allotment used up; upgrade to Pro for more")
            prov = provider or get_provider(self.cfg)
            res = prov.trace(req)
            credits = self.credits_for(req.mode, res.hit)
            s = self.summary(account, plan, period)
            inc = min(credits, s["remaining"])
            over = credits - inc
            price = overage_cents_per_credit(self.cfg, prov.name)
            line = UsageLine(id=idempotency_key or uuid.uuid4().hex, account=account, period=period,
                             at=when.isoformat(), mode=req.mode, hit=res.hit, credits=credits, provider=prov.name,
                             cost_cents=float(res.raw_cost_cents), included_credits=inc, overage_credits=over,
                             overage_price_cents_per_credit=price, charge_cents=over * price)
            self._append(line)
            return asdict(line), res


def invoice_preview(meter, account, plan, period=None):
    """Subscription + overage for the period, plus our gross margin on it (before Stripe fees)."""
    s = meter.summary(account, plan, period)
    base = int(meter.cfg["plans"][plan]["price_cents"])
    total = base + s["overage_cents"]
    margin = (total - s["cost_cents"]) / total if total else None
    return {**s, "subscription_cents": base, "total_cents": total, "gross_margin": margin}
