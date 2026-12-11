"""Compatibility shim: checkout goes through billing_provider.BillingProvider (NullProvider default, StripeProvider stub)."""
from .billing_provider import BillingNotConfigured, BillingProvider, NullProvider, StripeProvider, get_billing_provider  # noqa: F401
