// GENERATED from billing/config.json by sfdeals/site.py. Do not edit.
export default {
  "_doc": "Single source of truth for SF Deals billing (spec: monetization-spec.md v1). Read by billing/*.js and sfdeals/billing/*.py. Integer US cents. Change numbers here only.",
  "version": 2,
  "currency": "usd",
  "legal_approved": false,
  "_legal_doc": "LEGAL_APPROVED (W4). While false the Pro CTA is 'Join the founding list' and no checkout is reachable.",
  "plans": {
    "free": {
      "name": "Free",
      "price_cents": 0,
      "included_traces": 0,
      "metros": 1,
      "held_cap": 25,
      "list_cap": 25,
      "export_rows_cap": 0,
      "webhook": false,
      "inbound": false,
      "refresh_every_days": 7
    },
    "trial": {
      "name": "Pro trial",
      "price_cents": 0,
      "included_traces": 20,
      "metros": null,
      "held_cap": 300,
      "list_cap": 300,
      "export_rows_cap": 5000,
      "webhook": true,
      "inbound": true,
      "refresh_every_days": 0
    },
    "pro": {
      "name": "Pro",
      "price_cents": 20000,
      "included_traces": 200,
      "metros": null,
      "held_cap": 300,
      "list_cap": 300,
      "export_rows_cap": 5000,
      "webhook": true,
      "inbound": true,
      "refresh_every_days": 0,
      "interval": "month"
    }
  },
  "trial": {
    "days": 7,
    "requires_card": true,
    "_requires_card_doc": "TRIAL_REQUIRES_CARD. Only enforced once a BillingProvider exists (W1); until then trials are license-key based.",
    "max_starts_per_ip_per_day": 5,
    "one_per_email": true
  },
  "trace": {
    "overage_cents": 30,
    "provider_cost_cents_loaded": 14,
    "_loaded_doc": "Worst case: Tracerfy instant lookup $0.10 + DNC scrub 2 phones $0.04.",
    "min_markup": 2.0,
    "overage_cap_cents_default": 6000,
    "overage_cap_cents_max": 30000,
    "overage_billing": "monthly_invoice",
    "_overage_billing_doc": "Overage is billed in arrears as ONE line on the next monthly invoice at period close. Never charged per trace.",
    "cache_days": 90,
    "rate_limit_per_minute": 3,
    "past_due_grace_days": 3,
    "pending_sweep_minutes": 5,
    "default_mode": "byo_key",
    "_mode_doc": "byo_key: the customer uses their own provider key; no resale, no included/overage billing by us. resell: we trace on our account and meter it; only allowed when the provider's resale_permitted is true (written consent + attorney review, W2).",
    "resell_provider": "tracerfy",
    "providers": {
      "mock": {
        "resale_permitted": true,
        "cost_cents": 10,
        "dnc_cents_per_phone": 2,
        "note": "Test double, fake data."
      },
      "tracerfy": {
        "resale_permitted": false,
        "cost_cents": 10,
        "dnc_cents_per_phone": 2,
        "note": "Default. Instant lookup 5 credits = $0.10/hit; Advanced (address only) $0.04; Normal (owner name) $0.02; DNC $0.02/phone; misses free. ToS sec. 13: contracted end users only, no resale without written permission."
      },
      "skipsherpa": {
        "resale_permitted": false,
        "cost_cents": 10,
        "dnc_cents_per_phone": 0,
        "fixed_monthly_cents": 10000,
        "note": "Backup. $100/mo incl. 1,000 hits then $0.10; blocks $0.07-$0.12. PropertyReach terms: no resale without written consent."
      }
    }
  },
  "billing_provider": {
    "name": "null",
    "_doc": "BillingProvider (W1: payment provider TBD). 'null' = founding list + manual license keys, no payment taken. 'stripe' is a stub with TODOs only; no keys, no account.",
    "stripe": {
      "publishable_key": "",
      "_todo": "TODO(stripe): after Deaven opens the account, create product 'SF Deals Pro' + $200/mo price, paste ids below; STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET go in Cloudflare env vars, never in this repo. Overage goes on the invoice via addInvoiceItem at period close.",
      "product_id": "",
      "price_id_pro_monthly": ""
    }
  },
  "features": {
    "_doc": "Matrix shown on pricing and plan screens. Values: true/false, number, null = all/unlimited.",
    "metros": {
      "label": "Metros",
      "free": 1,
      "trial": null,
      "pro": null
    },
    "list_cap": {
      "label": "Lead list size",
      "free": 25,
      "trial": 300,
      "pro": 300
    },
    "included_traces": {
      "label": "Skip traces included",
      "free": 0,
      "trial": 20,
      "pro": 200
    },
    "overage": {
      "label": "Overage price",
      "free": false,
      "trial": false,
      "pro": "$0.30 per hit"
    },
    "export": {
      "label": "Export",
      "free": false,
      "trial": true,
      "pro": true
    },
    "webhook": {
      "label": "CRM webhook",
      "free": false,
      "trial": true,
      "pro": true
    },
    "inbound": {
      "label": "Seller inbound",
      "free": false,
      "trial": true,
      "pro": true
    },
    "script_contracts": {
      "label": "Call script and contract drafts",
      "free": true,
      "trial": true,
      "pro": true
    },
    "support": {
      "label": "Support",
      "free": "Help docs",
      "trial": "Email",
      "pro": "Email"
    }
  }
};
