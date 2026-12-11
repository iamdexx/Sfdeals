"""Compatibility shim: the meter lives in service.BillingService.trace / close_period."""
from .service import BillingService, Refused  # noqa: F401
