/* Checkout without accounts. The ONLY supported flow is a hosted checkout (a Stripe Payment Link or similar)
   created in the payment provider's dashboard: the customer's identity lives with the provider, never here.
   While config.legal_approved is false (W4) or billing_provider.payment_link_url is empty the Pro CTA is
   "Join the founding list" (an email-only waitlist, POST /api/founding). No tokens, no sessions, no API calls to start checkout. */
(function (root) {
  'use strict';
  function checkoutUrl(cfg) {
    const u = cfg.billing_provider && cfg.billing_provider.payment_link_url;
    return cfg.legal_approved && cfg.billing_provider.name === 'payment_link' && /^https:\/\//.test(u || '') ? u : null;
  }
  function ctaLabel(cfg) { return checkoutUrl(cfg) ? 'Subscribe to Pro' : 'Join the founding list'; }
  async function joinFoundingList(email, opts) {
    opts = opts || {};
    const f = opts.fetch || root.fetch, base = opts.apiBase || '';
    const r = await f(base + '/api/founding', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    return { ok: !!(r && r.ok) };
  }
  const api = { checkoutUrl, ctaLabel, joinFoundingList };
  root.SFBilling = Object.assign(root.SFBilling || {}, { checkout: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
