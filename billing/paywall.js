/* SF Deals paywall, trial and upgrade CTA (browser side).
   Reads billing/config.json. Exposes window.SFBilling with:
     ready                      Promise resolving once config + account are loaded
     plan()                     effective plan now: 'free' | 'trial' | 'pro'
     can(feature) / limit(f)    gating from config.features
     gateLeads(leads)           -> {shown, hidden}; caps count and strips contact fields
     allowedMetros(keys)
     startTrial(), trialDaysLeft()
     renderBanner(el), renderPlanScreen(el)   hook points for index.html (feat/pwa-redesign)
     upgrade()                  calls the checkout stub
   Plan state lives in localStorage for now, which a user can edit: this is UX, not security.
   TODO(auth): once Supabase auth lands, load the account from the server and gate contact data and
   skip traces server-side (sfdeals/billing/paywall.py mirrors this logic). */
(function (root) {
  'use strict';
  const KEY = 'sfdeals_account';
  const CONTACT = ['phones', 'emails'];
  const OWNER = ['owner', 'owner_name', 'name', 'mail', 'mail_addr', 'mailing_address'];
  const DAY = 86400000;

  function create(cfg, storage, now) {
    now = now || (() => Date.now());
    const load = () => { try { return JSON.parse(storage.getItem(KEY)) || { plan: 'free' }; } catch (e) { return { plan: 'free' }; } };
    const save = a => storage.setItem(KEY, JSON.stringify(a));
    function plan() {
      const a = load();
      if (a.plan === 'pro' && (a.status || 'active') === 'active') return 'pro';
      if (a.trial_started) {
        const end = Date.parse(a.trial_started) + cfg.trial.days * DAY;
        return now() < end ? cfg.trial.plan_during_trial : cfg.trial.plan_after_trial;
      }
      return 'free';
    }
    function trialDaysLeft() {
      const a = load(); if (!a.trial_started) return null;
      return Math.max(0, Math.ceil((Date.parse(a.trial_started) + cfg.trial.days * DAY - now()) / DAY));
    }
    function startTrial() {
      const a = load(); if (a.trial_started) return false; // one trial per browser
      a.trial_started = new Date(now()).toISOString(); save(a); return true;
    }
    function feature(k) { const f = cfg.features[k]; if (!f || k[0] === '_') throw Error('unknown feature ' + k); return f[plan()]; }
    function can(k) { const v = feature(k); return typeof v === 'boolean' ? v : (v === null || v > 0); }
    function limit(k) { const v = feature(k); if (typeof v === 'boolean') throw Error(k + ' is a switch'); return v; }
    function gateLeads(leads) {
      const n = limit('leads_per_metro');
      let shown = n === null ? leads.slice() : leads.slice(0, n);
      const strip = [].concat(can('contact_data') ? [] : CONTACT, can('owner_mailing_address') ? [] : OWNER);
      if (strip.length) shown = shown.map(l => { const o = Object.assign({}, l, { locked: true }); strip.forEach(k => delete o[k]); return o; });
      return { shown, hidden: Math.max(0, leads.length - shown.length) };
    }
    function allowedMetros(keys) { const n = limit('metros'); return n === null ? keys.slice() : keys.slice(0, n); }
    return { cfg, plan, trialDaysLeft, startTrial, feature, can, limit, gateLeads, allowedMetros, account: load };
  }

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = c => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

  function bannerHTML(pw) {
    const p = pw.plan(), cfg = pw.cfg, pro = cfg.plans.pro;
    if (p === 'pro') return '';
    if (p === 'trial') {
      const d = pw.trialDaysLeft();
      return `<div class="sfb-banner" role="status">Pro trial: ${d} day${d === 1 ? '' : 's'} left. <a href="/pricing.html" data-sfb="upgrade">Keep Pro for ${money(pro.price_cents)}/mo</a></div>`;
    }
    const a = pw.account();
    return a.trial_started
      ? `<div class="sfb-banner" role="status">Your trial ended. Free shows the top ${pw.limit('leads_per_metro')} leads in 1 metro, without contact data. <a href="/pricing.html" data-sfb="upgrade">Upgrade to Pro</a></div>`
      : `<div class="sfb-banner" role="status">Free plan: top ${pw.limit('leads_per_metro')} leads, 1 metro. <a href="#" data-sfb="trial">Try Pro free for ${cfg.trial.days} days</a></div>`;
  }

  function planScreenHTML(pw) {
    const cfg = pw.cfg, rows = Object.entries(cfg.features).filter(([k]) => k[0] !== '_');
    const cell = v => v === true ? '✓' : v === false ? '—' : v === null ? 'Unlimited' : esc(v);
    return `<div class="sfb-plan"><h2>Your plan: ${esc(cfg.plans[pw.plan()].name)}</h2>
      <table class="sfb-matrix"><thead><tr><th>Feature</th><th>Free</th><th>Pro</th></tr></thead><tbody>
      ${rows.map(([, f]) => `<tr><td>${esc(f.label)}</td><td>${cell(f.free)}</td><td>${cell(f.pro)}</td></tr>`).join('')}
      <tr><td>Skip traces included each month</td><td>—</td><td>${cfg.plans.pro.included_traces}</td></tr>
      </tbody></table>
      ${pw.plan() === 'pro' ? '' : `<p><a class="sfb-cta" href="/pricing.html" data-sfb="upgrade">See Pro, ${money(cfg.plans.pro.price_cents)}/mo</a></p>`}</div>`;
  }

  function wire(el, pw) {
    el.querySelectorAll && el.querySelectorAll('[data-sfb="trial"]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); pw.startTrial(); root.dispatchEvent && root.dispatchEvent(new Event('sfbilling:change'));
    }));
  }

  const api = { create, bannerHTML, planScreenHTML, money };
  root.SFBilling = Object.assign(root.SFBilling || {}, { paywall: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // Browser bootstrap: only when loaded by a page.
  if (typeof document !== 'undefined' && typeof fetch !== 'undefined' && root.localStorage) {
    root.SFBilling.ready = fetch('/billing/config.json', { cache: 'no-cache' }).then(r => r.json()).then(cfg => {
      const pw = create(cfg, root.localStorage);
      Object.assign(root.SFBilling, pw, {
        renderBanner(el) { if (el) { el.innerHTML = bannerHTML(pw); wire(el, pw); } },
        renderPlanScreen(el) { if (el) { el.innerHTML = planScreenHTML(pw); wire(el, pw); } },
        upgrade() { return root.SFBilling.checkout ? root.SFBilling.checkout.startCheckout(cfg, 'pro') : Promise.resolve({ ok: false }); }
      });
      // Hook points: index.html (feat/pwa-redesign) can add <div id="sfb-banner"></div> and
      // <div id="sfb-plan"></div>; we fill them if present and re-render on plan changes.
      const paint = () => { root.SFBilling.renderBanner(document.getElementById('sfb-banner')); root.SFBilling.renderPlanScreen(document.getElementById('sfb-plan')); };
      paint(); root.addEventListener('sfbilling:change', paint);
      return root.SFBilling;
    }).catch(e => { console.warn('billing config failed to load; app runs ungated', e); });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
