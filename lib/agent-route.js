/* SF Deals agent handoff: pure route helpers (no DOM, no network). Spec: docs/agent-handoff-spec.md section 2.
 *
 * Hash grammar (backwards compatible with the existing '#lead:<tag>' and '#leads'):
 *     #<view>[:<arg>][?<params>]        params: q, sig, sort (list), t (thread id), agent (1), ask (canned question id)
 * The market stays in the query string (?m=<market>), which index.html already reads.
 * Nothing in here reads or writes storage or the network. */
(function (root) {
  'use strict';
  const VIEWS = ['start', 'today', 'leads', 'calc', 'buyers', 'more', 'lead'];
  const ORDER = ['q', 'sig', 'sort', 't', 'agent', 'ask'];
  const DEFAULTS = {sig: 'all', sort: 'score'};
  const THREAD_RE = /^[a-z0-9]{4,16}$/;
  const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const enc = encodeURIComponent;

  function parse(hash) {
    let h = String(hash == null ? '' : hash);
    if (h.charAt(0) === '#') h = h.slice(1);
    const qi = h.indexOf('?');
    const head = qi < 0 ? h : h.slice(0, qi), query = qi < 0 ? '' : h.slice(qi + 1);
    const ci = head.indexOf(':');
    const view = ci < 0 ? head : head.slice(0, ci);
    const arg = ci < 0 ? undefined : dec(head.slice(ci + 1));
    const params = {};
    query.split('&').forEach(p => {
      if (!p) return;
      const i = p.indexOf('=');
      const k = dec((i < 0 ? p : p.slice(0, i)).replace(/\+/g, ' ')), v = i < 0 ? '' : dec(p.slice(i + 1).replace(/\+/g, ' '));
      if (ORDER.indexOf(k) >= 0) params[k] = v;
    });
    if (params.t && !THREAD_RE.test(params.t)) delete params.t;
    return {view, arg, params};
  }

  function isDefault(k, v) { return v == null || v === '' || (k in DEFAULTS && v === DEFAULTS[k]); }

  function queryString(params) {
    return ORDER.filter(k => params && !isDefault(k, params[k])).map(k => k + '=' + enc(String(params[k]).trim())).join('&');
  }

  function build(route) {
    const arg = route.arg != null && route.arg !== '' ? ':' + enc(route.arg) : '';
    const qs = queryString(route.params);
    return '#' + route.view + arg + (qs ? '?' + qs : '');
  }

  const listParams = f => ({q: (f && f.q || '').trim(), sig: f && f.sig || 'all', sort: f && f.sort || 'score'});

  function ctx(o, params) {
    params = params || {};
    if (o && o.thread && THREAD_RE.test(o.thread)) params.t = o.thread;
    if (o && o.agent) params.agent = '1';
    return params;
  }
  const leadHash = (tag, o) => build({view: 'lead', arg: String(tag), params: ctx(o)});
  const listHash = (f, o) => build({view: 'leads', params: ctx(o, listParams(f))});

  // Absolute, shareable URL: keeps any other query params (for example the Southern California workspace flag), sets ?m=<market>.
  function absolute(loc, market, hash) {
    const sp = new URLSearchParams(loc.search || '');
    if (market) sp.set('m', market);
    const qs = sp.toString();
    return loc.origin + loc.pathname + (qs ? '?' + qs : '') + hash;
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  /* Agent answers carry link markers, never URLs:  [[lead:<tag>|<label>]]   [[list:<params>|<label>]]
   * Text is escaped first. A lead marker is only a link if opts.known(tag) says the tag is in the loaded dataset. */
  function markersToLinks(text, opts) {
    opts = opts || {};
    const re = /\[\[(lead|list):([^\]|]*)\|([^\]]*)\]\]/g;
    let out = '', last = 0, m;
    text = String(text == null ? '' : text);
    const plain = s => esc(s).replace(/\n/g, '<br>');
    while ((m = re.exec(text))) {
      out += plain(text.slice(last, m.index));
      last = m.index + m[0].length;
      const kind = m[1], val = m[2], label = m[3] || m[2];
      if (kind === 'lead') {
        if (opts.known && !opts.known(val)) { out += esc(label); continue; }
        out += '<a class="sfd-link" data-tag="' + esc(val) + '" href="' + esc(leadHash(val, {thread: opts.thread, agent: true})) + '">' + esc(label) + '</a>';
      } else {
        const p = parse('#leads?' + val).params;
        out += '<a class="sfd-link" href="' + esc(listHash(p, {thread: opts.thread, agent: true})) + '">' + esc(label) + '</a>';
      }
    }
    return out + plain(text.slice(last));
  }

  const api = {VIEWS, THREAD_RE, parse, build, queryString, listParams, leadHash, listHash, absolute, markersToLinks, esc};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFDRoute = api;
})(typeof window !== 'undefined' ? window : this);
