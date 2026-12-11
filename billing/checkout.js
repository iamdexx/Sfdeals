/* Checkout through the BillingProvider abstraction (server: sfdeals/billing/billing_provider.py).
   Payment provider is TBD (W1); the default NullProvider takes no payment. While config.legal_approved
   is false (W4) the Pro CTA is "Join the founding list" and no checkout is reachable (criterion 3).
   TODO(stripe): when Deaven approves Stripe, /api/billing/checkout returns a Checkout URL; nothing else here changes. */
(function (root) {
  'use strict';
  function ctaLabel(cfg, ent) {
    if (!cfg.legal_approved) return 'Join the founding list';
    if (!ent || ent.plan === 'free') return 'Start 7 day trial';
    if (ent.plan === 'trial') return 'Trial: ' + (ent.days_left ?? '') + ' days left';
    if (ent.status === 'past_due') return 'Update payment';
    if (ent.status === 'canceled') return 'Resume';
    return 'Manage plan';
  }
  function checkoutReachable(cfg) { return !!cfg.legal_approved; }
  async function joinFoundingList(email, opts) {
    opts = opts || {};
    const f = opts.fetch || root.fetch, base = opts.apiBase || '';
    const r = await f(base + '/api/founding', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    return { ok: !!(r && r.ok) };
  }
  async function startCheckout(cfg, token, opts) {
    if (!checkoutReachable(cfg)) return { ok: false, reason: 'founding_list' };
    opts = opts || {};
    const r = await (opts.fetch || root.fetch)((opts.apiBase || '') + '/api/billing/checkout',
      { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return { ok: false, reason: 'unavailable' };
    const { url } = await r.json();
    if (url && root.location) root.location.href = url;
    return { ok: true, url };
  }
  const api = { ctaLabel, checkoutReachable, joinFoundingList, startCheckout };
  root.SFBilling = Object.assign(root.SFBilling || {}, { checkout: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
