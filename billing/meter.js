/* SF Deals trace meter math (pure, no storage, no identity). Mirrors sfdeals/billing/meter.py (parity-tested).
   Nothing enforces this: with zero authentication there is no one to count against. It only quotes. */
(function (root) {
  'use strict';
  // Allocation order (spec 5.3.3): trial -> included -> overage under cap -> blocked.
  function bucket(ent) {
    if (ent.trace_mode === 'byo_key') return 'none';
    if (ent.plan === 'free') return 'blocked';
    if (ent.plan === 'trial') return ent.traces_used < ent.included_traces ? 'trial' : 'blocked';
    if (ent.traces_used < ent.included_traces) return 'included';
    return (ent.overage_used + 1) * ent.overage_price_cents <= ent.overage_cap_cents ? 'overage' : 'blocked';
  }
  function quote(ent) {
    const b = bucket(ent);
    return { billedAs: b, priceCents: b === 'overage' ? ent.overage_price_cents : 0,
             message: b !== 'blocked' ? '' : ent.plan === 'trial' ? 'Trial limit reached. Upgrade to keep tracing.'
               : ent.plan === 'free' ? 'Skip traces are a Pro feature.' : 'Monthly cap reached. Raise cap in Plan.' };
  }
  function warnings(ent) {
    const w = [];
    if (ent.included_traces) { const p = ent.traces_used / ent.included_traces; if (p >= 1) w.push('included_100'); else if (p >= 0.8) w.push('included_80'); }
    if (ent.overage_cap_cents && ent.overage_used * ent.overage_price_cents >= 0.8 * ent.overage_cap_cents) w.push('cap_80');
    return w;
  }
  const api = { bucket, quote, warnings };
  root.SFBilling = Object.assign(root.SFBilling || {}, { meter: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
