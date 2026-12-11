"""Stripe checkout, stubbed. Builds the exact parameters a Checkout Session needs from billing/config.json
but never calls Stripe: there is no account and no key yet (human-only wall: Deaven opens Stripe).

TODO(stripe), in order, once the account exists:
  1. Create product "SF Deals Pro", a $200/month recurring price, and a metered price for trace overage.
     Paste their ids into billing/config.json checkout.products / checkout.prices.
  2. Set STRIPE_SECRET_KEY as an env var on the Pages Function / Vercel project. Never commit it.
  3. Put the publishable key in checkout.publishable_key and set checkout.enabled = true.
  4. Implement create_session() with stripe.checkout.Session.create(**session_params(...)) in a
     server function (Cloudflare Pages Function: sfdeals/pages_functions/api/checkout.js).
  5. Webhook (checkout.session.completed, customer.subscription.updated/deleted, invoice.paid) sets
     account.plan/status. Report overage credits with stripe.SubscriptionItem.create_usage_record at
     period end from UsageMeter.summary()."""
import os

from .config import load_config


class CheckoutNotConfigured(RuntimeError):
    pass


def session_params(plan="pro", customer_email=None, account_id=None, cfg=None, base_url=""):
    cfg = cfg or load_config()
    co = cfg["checkout"]
    p = cfg["plans"][plan]
    price = co["prices"][p["stripe_price_key"]]
    overage = co["prices"]["sfdeals_trace_overage"]
    line_items = [{"price": price["stripe_price_id"] or f"TODO_PRICE_ID:{p['stripe_price_key']}", "quantity": 1},
                  {"price": overage["stripe_price_id"] or "TODO_PRICE_ID:sfdeals_trace_overage"}]
    params = {
        "mode": "subscription",
        "line_items": line_items,
        "success_url": base_url + co["success_url"],
        "cancel_url": base_url + co["cancel_url"],
        "client_reference_id": account_id,
        "allow_promotion_codes": True,
        "metadata": {"plan": plan, "included_traces": str(p["included_traces"])},
    }
    if customer_email:
        params["customer_email"] = customer_email
    return params


def create_session(**kw):
    cfg = kw.get("cfg") or load_config()
    if not cfg["checkout"]["enabled"] or not os.environ.get("STRIPE_SECRET_KEY"):
        raise CheckoutNotConfigured("Stripe not set up yet (Deaven-only wall: open Stripe account)")
    raise NotImplementedError("TODO(stripe): call stripe.checkout.Session.create(**session_params(...))")
