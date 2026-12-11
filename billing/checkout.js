/* SF Deals checkout, stubbed. No Stripe account or key exists yet (Deaven-only wall).
   TODO(stripe): when billing/config.json checkout.enabled is true and publishable_key is set, POST to
   /api/checkout (a Pages Function that creates the Checkout Session with STRIPE_SECRET_KEY from env)
   and redirect to the returned session URL. Until then this records interest locally and says so. */
(function (root) {
  'use strict';
  async function startCheckout(cfg, planId, opts) {
    opts = opts || {};
    const co = cfg.checkout || {};
    if (!co.enabled || !co.publishable_key) {
      try {
        const store = opts.storage || root.localStorage;
        if (store) store.setItem('sfdeals_checkout_intent', JSON.stringify({ plan: planId, at: new Date().toISOString() }));
      } catch (e) { /* storage blocked: nothing to do */ }
      return { ok: false, reason: 'not_configured',
               message: 'Checkout opens soon. Your trial keeps running; we saved that you want Pro.' };
    }
    // TODO(stripe): implement once the account exists.
    const r = await (opts.fetch || root.fetch)('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: planId }) });
    if (!r.ok) return { ok: false, reason: 'server', message: 'Checkout is unavailable right now. Try again later.' };
    const { url } = await r.json();
    if (root.location && url) root.location.href = url;
    return { ok: true, url };
  }
  const api = { startCheckout };
  root.SFBilling = Object.assign(root.SFBilling || {}, { checkout: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
