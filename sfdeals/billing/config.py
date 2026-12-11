"""Load and validate billing/config.json. validate() is the boot check (spec criterion 15)."""
import json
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


def validate(cfg):
    t = cfg["trace"]
    if t["overage_cents"] < t["min_markup"] * t["provider_cost_cents_loaded"]:
        raise ConfigError(f"OVERAGE_CENTS {t['overage_cents']} < MIN_MARKUP {t['min_markup']} x "
                          f"PROVIDER_COST_CENTS_LOADED {t['provider_cost_cents_loaded']}; refusing to boot")
    if t["min_markup"] < 2.0:
        raise ConfigError("MIN_MARKUP below Deaven's 2x rule")
    if t.get("overage_billing") != "monthly_invoice":
        raise ConfigError("overage must be billed on the monthly invoice")
    if t["default_mode"] not in ("byo_key", "resell"):
        raise ConfigError("bad default_mode")
    if t["resell_provider"] not in t["providers"]:
        raise ConfigError("resell_provider not configured")
    for name, p in t["providers"].items():
        if not isinstance(p.get("resale_permitted"), bool):
            raise ConfigError(f"{name}.resale_permitted must be true/false")
    for plan in ("free", "trial", "pro"):
        if plan not in cfg["plans"]:
            raise ConfigError(f"missing plan {plan}")
    if not 0 <= t["overage_cap_cents_default"] <= t["overage_cap_cents_max"]:
        raise ConfigError("bad overage cap")
    return True


def resell_authorized(cfg):
    """TRACE_RESELL_AUTHORIZED: env can only turn it OFF; config must also say the provider permits resale."""
    if os.environ.get("TRACE_RESELL_AUTHORIZED", "").lower() == "false":
        return False
    return bool(cfg["trace"]["providers"][cfg["trace"]["resell_provider"]]["resale_permitted"])
