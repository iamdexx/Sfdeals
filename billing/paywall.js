/* SF Deals soft paywall (browser). Reads billing/config.json and, once auth exists, GET /api/entitlement.
   Exposes window.SFBilling: ready, ent(), canOpenMetro(k), listCap(), heldCap(), canUse('export'|'webhook'|'inbound'),
   gateLeads(leads), setHomeMetro(k), renderBanner(el), renderPlanScreen(el).
   Client checks are bypassable (leads are public static JSON, spec 6.1). Traces, inbound and anything paid are
   enforced server-side in sfdeals/billing (port to Pages Functions). Index.html hook points: #sfb-banner, #sfb-plan. */
(function (root) {
  'use strict';
  const LOCAL = 'sfdeals_ent';
  function freeEnt(cfg, home) {
    const p = cfg.plans.free;
    return { plan: 'free', status: 'active', home_metro: home || null, metros_allowed: home ? [home] : [],
      held_cap: p.held_cap, list_cap: p.list_cap, export_rows_cap: p.export_rows_cap, webhook_enabled: p.webhook,
      inbound_enabled: p.inbound, included_traces: 0, traces_used: 0, overage_used: 0,
      overage_price_cents: cfg.trace.overage_cents, overage_cap_cents: cfg.trace.overage_cap_cents_default, trace_mode: cfg.trace.default_mode };
  }
  function create(cfg, storage, serverEnt) {
    const load = () => { try { return JSON.parse(storage.getItem(LOCAL)); } catch (e) { return null; } };
    let ent = serverEnt || load() || freeEnt(cfg, null);
    const save = () => { if (!serverEnt) storage.setItem(LOCAL, JSON.stringify(ent)); };
    return {
      cfg, ent: () => ent,
      setHomeMetro(k) { if (!ent.home_metro) { ent.home_metro = k; if (ent.metros_allowed !== '*') ent.metros_allowed = [k]; save(); } return ent.home_metro; },
      canOpenMetro(k) { return ent.metros_allowed === '*' || ent.home_metro === k || (!ent.home_metro); },
      listCap() { return ent.list_cap; }, heldCap() { return ent.held_cap; },
      canUse(f) { return f === 'export' ? ent.export_rows_cap > 0 : f === 'webhook' ? !!ent.webhook_enabled : f === 'inbound' ? !!ent.inbound_enabled : false; },
      gateLeads(leads) { const shown = leads.slice(0, ent.list_cap); return { shown, hidden: Math.max(0, leads.length - shown.length) }; }
    };
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function bannerHTML(pw, meter) {
    const e = pw.ent();
    if (e.plan === 'free') return `<div class="sfb-banner" role="status">Free: top ${e.list_cap} leads in one metro. <a href="/pricing.html">See Pro</a></div>`;
    const w = meter ? meter.warnings(e) : [];
    if (w.includes('included_100')) return `<div class="sfb-banner" role="status">All ${e.included_traces} included traces used this period.${e.plan === 'trial' ? ' <a href="/pricing.html">Upgrade to keep tracing.</a>' : ''}</div>`;
    if (w.includes('cap_80')) return `<div class="sfb-banner" role="status">You've used 80% of your monthly overage cap.</div>`;
    if (w.includes('included_80')) return `<div class="sfb-banner" role="status">80% of included traces used this period.</div>`;
    return '';
  }
  function planScreenHTML(pw) {
    const e = pw.ent(), cfg = pw.cfg, rows = Object.entries(cfg.features).filter(([k]) => k[0] !== '_');
    const cell = v => v === true ? '✓' : v === false ? '—' : v === null ? 'All' : esc(v);
    const meter = e.plan === 'free' ? '' : e.trace_mode === 'byo_key' ? '<p class="mut">Skip traces use your own provider key.</p>'
      : `<p>Traces: ${e.traces_used} of ${e.included_traces} used. Overage: ${e.overage_used} ($${(e.overage_used * e.overage_price_cents / 100).toFixed(2)} of $${(e.overage_cap_cents / 100).toFixed(2)} cap)</p>`;
    return `<div class="sfb-plan"><h2>Your plan: ${esc(cfg.plans[e.plan].name)}</h2>${meter}
      <table class="sfb-matrix"><thead><tr><th></th><th>Free</th><th>Pro</th></tr></thead><tbody>
      ${rows.map(([, f]) => `<tr><td>${esc(f.label)}</td><td>${cell(f.free)}</td><td>${cell(f.pro)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  const api = { create, freeEnt, bannerHTML, planScreenHTML };
  root.SFBilling = Object.assign(root.SFBilling || {}, { paywall: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && typeof fetch !== 'undefined' && root.localStorage) {
    root.SFBilling.ready = fetch('/billing/config.json', { cache: 'no-cache' }).then(r => r.json()).then(async cfg => {
      let serverEnt = null;
      const tok = root.localStorage.getItem('sfdeals_session');
      if (tok) { try { const r = await fetch('/api/entitlement', { headers: { Authorization: 'Bearer ' + tok } }); if (r.ok) serverEnt = await r.json(); } catch (e) { /* offline */ } }
      const pw = create(cfg, root.localStorage, serverEnt);
      Object.assign(root.SFBilling, pw, {
        renderBanner(el) { if (el) el.innerHTML = bannerHTML(pw, root.SFBilling.meter); },
        renderPlanScreen(el) { if (el) el.innerHTML = planScreenHTML(pw); }
      });
      root.SFBilling.renderBanner(document.getElementById('sfb-banner'));
      root.SFBilling.renderPlanScreen(document.getElementById('sfb-plan'));
      return root.SFBilling;
    }).catch(e => console.warn('billing config failed to load', e));
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
