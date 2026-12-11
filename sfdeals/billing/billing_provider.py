"""BillingProvider interface. Payment provider is TBD (W1). The only supported flow keeps identity on the
PAYMENT PROVIDER's side: a hosted checkout / Payment Link. This app never sees who paid, never stores a
customer, never verifies a webhook (that needs a secret) and never issues a session.

NullProvider (default): no payment; callers show "Join the founding list".
PaymentLinkProvider: returns the hosted Payment Link URL from billing/config.json (public by design)."""
from abc import ABC, abstractmethod


class BillingNotConfigured(RuntimeError):
    pass


class BillingProvider(ABC):
    name = "base"

    @abstractmethod
    def checkout_url(self, plan="pro"):
        """-> hosted checkout URL, or None while no checkout is reachable."""


class NullProvider(BillingProvider):
    name = "null"

    def checkout_url(self, plan="pro"):
        return None


class PaymentLinkProvider(BillingProvider):
    """A Stripe Payment Link (or any hosted checkout page). Created by hand in the provider's dashboard
    after Deaven opens the account (W1) and attorney review (W4); paste the URL into config. No API key needed."""
    name = "payment_link"

    def __init__(self, cfg):
        self.url = cfg["billing_provider"].get("payment_link_url", "")
        if not self.url.startswith("https://"):
            raise BillingNotConfigured("billing_provider.payment_link_url is empty (needs Deaven: payment account + legal sign-off)")
        self.legal = bool(cfg.get("legal_approved"))

    def checkout_url(self, plan="pro"):
        return self.url if self.legal and plan == "pro" else None


def get_billing_provider(cfg):
    name = cfg["billing_provider"]["name"]
    if name == "null":
        return NullProvider()
    if name == "payment_link":
        return PaymentLinkProvider(cfg)
    raise BillingNotConfigured(f"unknown billing provider {name}")
