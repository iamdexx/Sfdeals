/* SF Deals navigation glue for the list <-> lead <-> agent handoff (browser only). Spec: docs/agent-handoff-spec.md section 2.
 * History model: every route is a real history entry (pushState); filter edits, panel toggles and thread adoption replace the
 * current entry. Each entry keeps its own scroll (history.state.y) and the view before it (history.state.from), so Back to the
 * list restores filters (from the URL) and scroll. State is client-side only, no accounts. */
(function () {
  'use strict';
  var R = window.SFDRoute;
  var cfg = null, cur = null, thread = null, agentOpen = false, lastList = {q: '', sig: 'all', sort: 'score'};
  var lastLead = null, pending = null, subs = [];

  function hasListKeys(p) { return p && ('q' in p || 'sig' in p || 'sort' in p); }
  function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  function state(extra) { return Object.assign({n: 0, from: null, y: 0}, history.state || {}, extra || {}); }
  function emit(r) { subs.forEach(function (fn) { try { fn(r); } catch (e) { /* a subscriber never breaks navigation */ } }); }

  function toRoute(v) {
    var r = typeof v === 'string' ? R.parse(v) : {view: v.view, arg: v.arg, params: copy(v.params || {})};
    if (R.VIEWS.indexOf(r.view) < 0) r = {view: 'today', arg: undefined, params: {}};
    return r;
  }

  function decorate(r, o) {
    // carry the conversation and the panel across route changes
    if ((r.view === 'lead' || r.view === 'leads') && o.thread !== false) {
      if (thread && !r.params.t) r.params.t = thread;
      if (agentOpen && r.params.agent == null) r.params.agent = '1';
    }
    if (r.view === 'leads' && !hasListKeys(r.params) && !o.fresh) {
      r.params.q = lastList.q; r.params.sig = lastList.sig; r.params.sort = lastList.sort;
    }
    return r;
  }

  function show(r, restoreY) {
    var prev = cur;
    if (prev && prev.view === 'lead' && r.view !== 'lead') lastLead = prev.arg;
    cur = r;
    if (r.view === 'leads') lastList = R.listParams(r.params);
    if (r.params.t) thread = r.params.t;
    agentOpen = r.params.agent === '1';
    cfg.render(r);
    window.scrollTo(0, restoreY || 0);
    emit(r);
  }

  var api = {
    init: function (c) {
      cfg = c;
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      history.replaceState(state(), '');
      window.addEventListener('popstate', function () {
        if (!cfg) return;
        var h = location.hash;
        if (!h || h === '#') return;
        var y = history.state && history.state.y || 0;
        var r = toRoute(h);
        show(r, y);
        // restore after layout so tall lists reach the saved offset
        if (y) requestAnimationFrame(function () { window.scrollTo(0, y); });
      });
      // a link tap inside an agent answer or a thread chip is an in-app route change (push), not a page load
      document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a.sfd-link');
        if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        api.go(a.getAttribute('href'));
      });
    },
    go: function (v, o) {
      o = o || {};
      var r = decorate(toRoute(v), o), h = R.build(r), first = !cur;
      var st = state();
      if (!first && !o.replace && h !== location.hash) {
        history.replaceState(Object.assign({}, st, {y: window.scrollY}), '');  // remember where we were on the entry we leave
        history.pushState({n: st.n + 1, from: cur ? cur.view : null, y: 0}, '', h);
      } else if (h !== location.hash) {
        history.replaceState(Object.assign({}, st, {y: 0}), '', h);
      }
      show(r, 0);
    },
    // Replace the current entry's params without re-rendering (filters typed in the list, panel open/close, thread adoption).
    replaceParams: function (patch) {
      if (!cur) return;
      var r = {view: cur.view, arg: cur.arg, params: Object.assign(copy(cur.params), patch)};
      if (r.view === 'leads') lastList = R.listParams(r.params);
      cur = r;
      if (r.params.t) thread = r.params.t;
      agentOpen = r.params.agent === '1';
      var h = R.build(r);
      if (h !== location.hash) history.replaceState(state(), '', h);
    },
    listChanged: function (f) {
      lastList = R.listParams(f);
      if (cur && cur.view === 'leads') api.replaceParams(lastList);
      api.afterList();
    },
    afterList: function () {
      var m = document.getElementById('main');
      if (!m) return;
      if (pending) {
        var n = document.createElement('div');
        n.className = 'card sfd-notice'; n.setAttribute('role', 'status');
        n.textContent = pending; m.insertBefore(n, m.firstChild); pending = null;
      }
      if (lastLead) {
        var cards = m.querySelectorAll('.card[data-tag]');
        for (var i = 0; i < cards.length; i++) if (cards[i].getAttribute('data-tag') === lastLead) { cards[i].classList.add('just-opened'); break; }
        lastLead = null;
        setTimeout(function () { var x = m.querySelector('.just-opened'); if (x) x.classList.remove('just-opened'); }, 2600);
      }
    },
    backToList: function () {
      if (history.state && history.state.from === 'leads') history.back();
      else api.go('leads');
    },
    notice: function (msg) { pending = msg; },
    setThread: function (t) { thread = t; api.replaceParams({t: t}); },
    getThread: function () { return thread; },
    setAgentOpen: function (open) { agentOpen = !!open; api.replaceParams({agent: open ? '1' : ''}); },
    current: function () { return cur; },
    lastList: function () { return copy(lastList); },
    on: function (fn) { subs.push(fn); if (cur) fn(cur); },
    absoluteUrl: function (market) { return R.absolute(location, market, R.build(cur || {view: 'today', params: {}})); }
  };
  window.SFDNav = api;
})();
