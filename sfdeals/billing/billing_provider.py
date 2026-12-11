"""BillingProvider interface (spec section 7). Payment provider is TBD (W1).

NullProvider (default): no payment taken; checkout returns the founding-list flow; invoice items are
recorded locally for a human to invoice manually. StripeProvider: stub only, raises until configured."""
import hashlib
import json
import os
import uuid
from abc import ABC, abstractmethod


class BillingNotConfigured(RuntimeError):
    pass


class BillingProvider(ABC):
    name = "base"

    @abstractmethod
    def checkout_url(self, user, plan, trial): ...

    @abstractmethod
    def portal_url(self, user): ...

    @abstractmethod
    def add_invoice_item(self, user, cents, label, period_start): ...

    @abstractmethod
    def parse_webhook(self, headers, body): ...


class NullProvider(BillingProvider):
    name = "null"

    def __init__(self):
        self.invoice_items = []

    def checkout_url(self, user, plan, trial):
        return None  # caller shows "Join the founding list"

    def portal_url(self, user):
        return None

    def add_invoice_item(self, user, cents, label, period_start):
        ref = "manual-" + uuid.uuid4().hex[:10]
        self.invoice_items.append({"user": user, "cents": cents, "label": label, "period_start": period_start, "ref": ref})
        return ref

    def parse_webhook(self, headers, body):
        """Test/manual events only: {"id","type","user_id",...} JSON. No signature (no provider)."""
        d = json.loads(body)
        return {"id": d["id"], "type": d["type"], "data": d, "payload_hash": hashlib.sha256(body.encode()).hexdigest()}


class StripeProvider(BillingProvider):
    """TODO(stripe), only after Deaven opens the account (W1):
    1. Product 'SF Deals Pro', $200/mo price; ids into billing/config.json billing_provider.stripe.
    2. STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET as Cloudflare env vars. Never in the repo.
    3. checkout_url: stripe.checkout.Session.create(mode='subscription', line_items=[{price, quantity:1}],
       client_reference_id=user, subscription_data={'trial_period_days': 7} if trial).
    4. add_invoice_item: stripe.InvoiceItem.create(customer, amount=cents, currency='usd', description=label)
       at period close, so overage lands on the next monthly invoice as one line.
    5. parse_webhook: stripe.Webhook.construct_event(body, sig_header, STRIPE_WEBHOOK_SECRET)."""
    name = "stripe"

    def __init__(self, cfg):
        self.cfg = cfg["billing_provider"]["stripe"]
        if not os.environ.get("STRIPE_SECRET_KEY") or not self.cfg.get("price_id_pro_monthly"):
            raise BillingNotConfigured("Stripe not set up (Deaven-only wall W1)")

    def checkout_url(self, user, plan, trial):
        raise NotImplementedError("TODO(stripe)")

    def portal_url(self, user):
        raise NotImplementedError("TODO(stripe)")

    def add_invoice_item(self, user, cents, label, period_start):
        raise NotImplementedError("TODO(stripe)")

    def parse_webhook(self, headers, body):
        raise NotImplementedError("TODO(stripe)")


def get_billing_provider(cfg):
    name = cfg["billing_provider"]["name"]
    if name == "null":
        return NullProvider()
    if name == "stripe":
        return StripeProvider(cfg)
    raise BillingNotConfigured(f"unknown billing provider {name}")
