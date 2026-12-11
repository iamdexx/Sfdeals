"""Load and validate billing/config.json."""
import json
import math
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "billing" / "config.json"


class ConfigError(ValueError):
    pass


def load_config(path=None):
    p = Path(path or os.environ.get("SFDEALS_BILLING_CONFIG") or DEFAULT_PATH)
    cfg = json.loads(p.read_text())
    validate(cfg)
    return cfg


def cost_per_credit_cents(cfg, provider):
    """Highest provider cost per credit across trace modes (the cost the markup must cover)."""
    st = cfg["skip_trace"]
    prov = st["providers"][provider]
    worst = 0.0
    for mode, m in st["modes"].items():
        cost = prov[f"{mode}_cost_cents"]
        worst = max(worst, cost / m["credits"])
    return worst


def overage_cents_per_credit(cfg, provider=None):
    """Price we charge per overage credit: the published price, raised if needed so it is never below
    markup x provider cost (Deaven's rule: 2x provider cost or more)."""
    st = cfg["skip_trace"]
    provider = provider or st["default_provider"]
    floor = math.ceil(max(st["markup"], st["min_markup"]) * cost_per_credit_cents(cfg, provider) - 1e-9)
    return max(int(st["published_overage_cents"]), floor)


def validate(cfg):
    plans = cfg.get("plans") or {}
    for need in ("free", "trial", "pro"):
        if need not in plans:
            raise ConfigError(f"missing plan {need}")
    st = cfg["skip_trace"]
    if st["markup"] < st["min_markup"]:
        raise ConfigError("markup below min_markup")
    if st["default_provider"] not in st["providers"]:
        raise ConfigError("default_provider not in providers")
    for name, prov in st["providers"].items():
        for mode in st["modes"]:
            if f"{mode}_cost_cents" not in prov:
                raise ConfigError(f"provider {name} missing {mode}_cost_cents")
    for key, f in cfg["features"].items():
        if key.startswith("_"):
            continue
        for plan in ("free", "trial", "pro"):
            if plan not in f:
                raise ConfigError(f"feature {key} missing plan {plan}")
    t = cfg["trial"]
    if t["days"] < 0 or t["plan_during_trial"] not in plans or t["plan_after_trial"] not in plans:
        raise ConfigError("bad trial config")
    return True
