"""Provider-agnostic skip tracing.

Every provider implements SkipTraceProvider.trace(); the meter only ever sees a TraceResult, so swapping
Tracerfy for Skip Sherpa (or anything else) is a config change plus one adapter class."""
import hashlib
import json
import os
from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass
class TraceRequest:
    address: str
    city: str
    state: str
    zip: str = ""
    owner_name: str = ""
    mode: str = "standard"  # standard | instant (see config skip_trace.modes)


@dataclass
class TraceResult:
    hit: bool
    phones: list = field(default_factory=list)  # [{"number", "type", "dnc"}]
    emails: list = field(default_factory=list)
    name: str = ""
    provider: str = ""
    provider_ref: str = ""
    raw_cost_cents: float = 0.0  # what the provider charged us for this call (0 on a miss)


class ProviderNotConfigured(RuntimeError):
    pass


class SkipTraceProvider(ABC):
    name = "base"

    def __init__(self, cfg):
        self.cfg = cfg
        self.costs = cfg["skip_trace"]["providers"][self.name]

    def cost_cents(self, mode, hit):
        """Providers on our shortlist bill per hit; misses cost 0."""
        return float(self.costs[f"{mode}_cost_cents"]) if hit else 0.0

    @abstractmethod
    def trace(self, req: TraceRequest) -> TraceResult: ...


class MockProvider(SkipTraceProvider):
    """Deterministic test double: same input, same answer. Addresses whose hash ends in 0-2 (about 30%)
    miss, to exercise the misses-are-free path. Never makes a network call."""
    name = "mock"

    def trace(self, req):
        h = hashlib.sha256(f"{req.address}|{req.city}|{req.state}".upper().encode()).hexdigest()
        hit = int(h[-1], 16) % 10 > 2
        phones = [{"number": "555-01%02d" % (int(h[:2], 16) % 100), "type": "mobile", "dnc": False}] if hit else []
        return TraceResult(hit=hit, phones=phones, emails=[], name=req.owner_name or ("OWNER " + h[:4].upper() if hit else ""),
                           provider=self.name, provider_ref="mock-" + h[:12], raw_cost_cents=self.cost_cents(req.mode, hit))


class TracerfyProvider(SkipTraceProvider):
    """Adapter over the existing Tracerfy client (sfdeals/stl/skiptrace.py). Needs TRACERFY_API_KEY, which
    requires a Tracerfy account and credits: a human-only wall (Deaven). Without the key it refuses."""
    name = "tracerfy"

    def trace(self, req):
        key = os.environ.get("TRACERFY_API_KEY")
        if not key:
            raise ProviderNotConfigured("TRACERFY_API_KEY not set (Tracerfy account is a Deaven-only wall)")
        # TODO(tracerfy): standard mode should use the batch Advanced trace (2 credits, async + webhook).
        # Until that's wired, both modes use the instant lookup and are costed as instant.
        r = self._lookup(key, req)
        hit = bool(r.get("hit"))
        return TraceResult(hit=hit, phones=r.get("phones", []), emails=r.get("emails", []), name=r.get("name", ""),
                           provider=self.name, raw_cost_cents=self.cost_cents("instant", hit))

    def _lookup(self, key, req):
        from ..stl import skiptrace as tf
        from ..util import fetch
        body = {"address": req.address.title(), "city": req.city, "state": req.state, "zip": req.zip[:5], "find_owner": True}
        raw = fetch(tf.BASE + "/v1/api/trace/lookup/", data=json.dumps(body).encode(),
                    headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "sfdeals/1.0"},
                    timeout=60, retries=1)
        return tf.parse(json.loads(raw))


REGISTRY = {"mock": MockProvider, "tracerfy": TracerfyProvider}


def get_provider(cfg, name=None):
    name = name or cfg["skip_trace"]["default_provider"]
    if name not in REGISTRY:
        raise ProviderNotConfigured(f"no adapter for provider {name}")
    return REGISTRY[name](cfg)
