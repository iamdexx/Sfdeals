/* window.SFDBilling: the PWA hook contract, kept so index.html needs no logic change, but INERT by design.
   With zero authentication nothing can be gated or metered per user, so:
     canUse(feature)  -> always true (never blocks anything)
     renderBanner()   -> empties and hides #sfd-paywall-banner
     renderAccount()  -> informational plan card: pricing link + founding list / hosted checkout link. No plan state.
     skipTrace()      -> says skip tracing is not switched on (no key box, no server call)
   Nothing is stored (no localStorage, no cookies, no tokens). Load after checkout.js. */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const API = () => (root.SFD_API_BASE || '').replace(/\/$/, '');
  let cfgP = null;
  const config = () => cfgP || (cfgP = fetch('/billing/config.json', { cache: 'no-cache' }).then(r => r.json()).catch(() => null));
  const paint = (el, html) => { if (el) el.innerHTML = html; };
  const C = () => (root.SFBilling || {}).checkout;

  const api = {
    renderBanner(el) { if (el) { el.innerHTML = ''; el.hidden = true; } },
    renderAccount(el) {
      config().then(cfg => {
        if (!el || !cfg) return;
        const pro = cfg.plans.pro, url = C() && C().checkoutUrl(cfg);
        const cta = url ? `<a class="b" href="${esc(url)}" rel="noopener">${esc(C().ctaLabel(cfg))}</a>`
          : `<input id="sfb-email" type="email" placeholder="you@example.com" aria-label="Email"><button class="b" id="sfb-join">Join the founding list</button><p class="mut" id="sfb-msg" role="status"></p>`;
        paint(el, `<div class="card"><b>SF Deals Pro</b><p class="mut">$${pro.price_cents / 100}/month, ${pro.included_traces} skip traces included, $${cfg.trace.overage_cents / 100} each after that (you set a monthly cap). Nothing is locked today: every lead and tool in the app is open to everyone.</p>${cta}<p class="mut"><a href="/pricing.html">Pricing and FAQ</a></p></div>`);
        const j = el.querySelector('#sfb-join');
        if (j) j.onclick = async () => {
          const m = el.querySelector('#sfb-msg'), em = el.querySelector('#sfb-email').value.trim();
          if (!/.+@.+\..+/.test(em)) { m.textContent = 'Enter your email.'; return; }
          const r = await C().joinFoundingList(em, { apiBase: API() }); m.textContent = r.ok ? "You're on the list. No payment taken." : 'Could not save that right now.';
        };
      });
    },
    canUse() { return true; },
    skipTrace(tag) {
      const slot = root.document && root.document.getElementById('sfd-skiptrace-slot-' + tag);
      paint(slot, '<p class="mut">Skip tracing is not switched on yet. <a href="/pricing.html">See Pro</a>.</p>');
    }
  };
  root.SFDBilling = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
