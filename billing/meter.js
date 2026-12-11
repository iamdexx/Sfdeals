/* SF Deals skip-trace meter math (browser mirror of sfdeals/billing/meter.py).
   Display and quotes only: the server ledger is authoritative for what gets billed. */
(function (root) {
  'use strict';
  function costPerCredit(cfg, provider) {
    const st = cfg.skip_trace, p = st.providers[provider || st.default_provider];
    let worst = 0;
    for (const [mode, m] of Object.entries(st.modes)) worst = Math.max(worst, p[mode + '_cost_cents'] / m.credits);
    return worst;
  }
  // Never below markup x provider cost (Deaven's rule: 2x or more).
  function overageCentsPerCredit(cfg, provider) {
    const st = cfg.skip_trace;
    const floor = Math.ceil(Math.max(st.markup, st.min_markup) * costPerCredit(cfg, provider) - 1e-9);
    return Math.max(st.published_overage_cents, floor);
  }
  function creditsFor(cfg, mode, hit) { return hit ? cfg.skip_trace.modes[mode].credits : 0; }
  // usage: {used: credits used this period}
  function quote(cfg, plan, used, mode) {
    const allot = cfg.plans[plan].included_traces, need = creditsFor(cfg, mode, true);
    const remaining = Math.max(0, allot - used), fromAllot = Math.min(need, remaining), over = need - fromAllot;
    const allowed = over === 0 || !!cfg.plans[plan].overage_allowed;
    return { credits: need, fromAllotment: fromAllot, overageCredits: over, remaining,
             chargeCents: allowed ? over * overageCentsPerCredit(cfg) : null, allowed };
  }
  function summarize(cfg, plan, lines) {
    const allot = cfg.plans[plan].included_traces;
    let used = 0, over = 0, cents = 0;
    for (const l of lines) { used += l.credits; over += l.overage_credits || 0; cents += l.charge_cents || 0; }
    return { included: allot, used, remaining: Math.max(0, allot - used), overageCredits: over, overageCents: cents };
  }
  const api = { costPerCredit, overageCentsPerCredit, creditsFor, quote, summarize };
  root.SFBilling = Object.assign(root.SFBilling || {}, { meter: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
