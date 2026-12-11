/* SF Deals agent panel (browser only). Spec: docs/agent-handoff-spec.md sections 3 to 6.
 * One conversation thread spans every lead the user opens. The panel is mounted on <body>, outside <main>, so route changes
 * never destroy it; the URL (#lead:<tag>?t=<thread>&agent=1) says which lead, which thread, and whether the panel is open.
 * Client-side only: threads live in localStorage (through the app's STORAGE), no accounts, nothing is sent anywhere. */
(function () {
  'use strict';
  var R = window.SFDRoute, N = window.SFDNav, TH = window.SFDThread, C = window.SFDCredits, T = window.SFDTemplate;
  if (!R || !N || !TH || !C || !T) return;
  var esc = R.esc;
  var storage = {getItem: function (k) { var v = STORAGE[k]; return v == null ? null : v; }, setItem: function (k, v) { STORAGE[k] = v; }};
  var store = TH.createStore({storage: storage});
  // Credit meter: display only (allow() is always true). Spec section 5.
  var meter = C.createMeter({backend: C.localStorageBackend(storage)});
  var st = {open: false, scope: 'lead', lead: null, dossier: null, thread: null, busy: false, draft: ''};
  var els = {};
  var api = {answerer: null};

  function market() { return mk; }
  function leadRow(tag) { for (var i = 0; i < leads.length; i++) if (leads[i].tag === tag) return leads[i]; return null; }
  function known(tag) { return !!leadRow(tag); }
  function threadObj() { return st.thread ? store.get(st.thread) : null; }
  function labelOf(tag, fallback) { var l = leadRow(tag); return l ? l.addr : (fallback || tag); }
  function threadLeads() { return st.thread ? store.leadsIn(st.thread) : []; }

  // ---- dossiers: one shard file per opened lead (docs/ai-enrichment.md); missing shard = template answers fall back to the lead row ----
  var shards = {};
  function shardP(sh) {
    var k = mk + '/' + sh;
    return shards[k] || (shards[k] = fetch(DATA_ROOT + '/' + mk + '/dossiers/' + sh + '.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }));
  }
  function loadDossier(tag) { return shardP(T.shardOf(tag)).then(function (m) { return m && m[tag] || null; }); }
  // the leads the list shows (so counts in template answers match the list link)
  function pool() { return PILOT ? leads : leads.filter(function (l) { return heldTags().has(l.tag) || touched(S.crm[l.tag] || {status: 'new'}); }); }

  // ---- scope -------------------------------------------------------------------------------------------------------
  function effectiveScope() {
    if (st.scope === 'lead' && !st.lead) return 'dataset';
    if (st.scope === 'thread' && threadLeads().length < 2) return st.lead ? 'lead' : 'dataset';
    return st.scope;
  }

  // ---- DOM ---------------------------------------------------------------------------------------------------------
  function build() {
    var a = document.createElement('aside');
    a.id = 'sfd-agent'; a.className = 'sfd-agent'; a.setAttribute('aria-label', 'Lead agent'); a.setAttribute('data-open', '0');
    a.innerHTML =
      '<button type="button" class="sfd-dock" aria-label="Open the agent"></button>' +
      '<section class="sfd-sheet" tabindex="-1" hidden>' +
      '<header class="sfd-head"><b>Agent</b><select class="sfd-threads" aria-label="Conversation"></select>' +
      '<button type="button" class="sfd-x" aria-label="Close the agent">\u00d7</button></header>' +
      '<div class="sfd-ctx"></div>' +
      '<div class="sfd-log" role="log" aria-live="polite"></div>' +
      '<form class="sfd-composer" autocomplete="off">' +
      '<div class="sfd-scope" role="group" aria-label="What to ask about"></div>' +
      '<div class="sfd-canned" role="group" aria-label="Suggested questions"></div>' +
      '<textarea class="sfd-input" rows="2" aria-label="Ask the agent" placeholder="Ask about this lead"></textarea>' +
      '<div class="sfd-send-row"><div class="sfd-meter" aria-live="polite"></div><button type="submit" class="b sfd-send">Send</button></div>' +
      '</form></section>';
    document.body.appendChild(a);
    els.root = a; els.dock = a.querySelector('.sfd-dock'); els.sheet = a.querySelector('.sfd-sheet'); els.threads = a.querySelector('.sfd-threads');
    els.ctx = a.querySelector('.sfd-ctx'); els.log = a.querySelector('.sfd-log');
    els.scope = a.querySelector('.sfd-scope'); els.canned = a.querySelector('.sfd-canned'); els.input = a.querySelector('.sfd-input');
    els.meter = a.querySelector('.sfd-meter'); els.send = a.querySelector('.sfd-send'); els.form = a.querySelector('.sfd-composer');
    els.dock.onclick = function () { api.open(); };
    a.querySelector('.sfd-x').onclick = function () { api.close(); };
    els.threads.onchange = function () { switchThread(this.value); };
    els.input.oninput = function () { st.draft = this.value; renderMeter(); };
    els.form.onsubmit = function (e) { e.preventDefault(); send(els.input.value.trim()); };
    els.input.onkeydown = function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(els.input.value.trim()); } };
    a.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.open) api.close(); });
    els.scope.onclick = function (e) { var b = e.target.closest('button[data-scope]'); if (b && !b.disabled) { st.scope = b.getAttribute('data-scope'); renderComposer(); } };
    els.canned.onclick = function (e) { var b = e.target.closest('button[data-q]'); if (b) send(b.getAttribute('data-label'), {qid: b.getAttribute('data-q')}); };
    function hdr() { var h = document.querySelector('header'); if (h) document.documentElement.style.setProperty('--hdrh', h.offsetHeight + 'px'); }
    hdr(); window.addEventListener('resize', hdr);
  }

  function renderThreads() {
    var cur = st.thread, list = store.list(market()), h = '<option value="__new">+ New conversation</option>';
    if (cur && !list.some(function (t) { return t.id === cur; })) h = '<option value="' + esc(cur) + '" selected>This conversation</option>' + h;
    list.forEach(function (t) { h += '<option value="' + esc(t.id) + '"' + (t.id === cur ? ' selected' : '') + '>' + esc(t.title || 'Conversation') + ' (' + t.turns.length + ')</option>'; });
    els.threads.innerHTML = h;
    if (!cur) els.threads.value = '__new';
  }

  function chip(tag, label, cls) {
    return '<a class="sfd-chip sfd-link ' + (cls || '') + '" data-tag="' + esc(tag) + '" href="' + esc(R.leadHash(tag, {thread: st.thread, agent: true})) + '">' + esc(label) + '</a>';
  }

  function renderCtx() {
    var h = '';
    if (st.lead) h += '<span class="mut">Asking about</span> ' + chip(st.lead.tag, st.lead.addr, 'on');
    else h += '<span class="mut">No lead open: questions are about the whole market.</span>';
    var rec = threadLeads().filter(function (x) { return !st.lead || x.tag !== st.lead.tag; }).slice(0, 4);
    if (rec.length) h += '<div class="sfd-recent"><span class="mut">Also in this conversation</span> ' + rec.map(function (x) { return chip(x.tag, labelOf(x.tag, x.label)); }).join(' ') + '</div>';
    els.ctx.innerHTML = h;
  }

  function turnHtml(x, prevLead) {
    var h = '';
    var subject = x.scope === 'lead' ? x.lead : null;
    if (x.role === 'user' && (subject || null) !== (prevLead.v || null)) {
      h += '<div class="sfd-divider">' + (subject ? 'Now asking about ' + esc(labelOf(subject, x.label)) : 'Now asking about the whole market') + '</div>';
      prevLead.v = subject;
    }
    var body = x.role === 'agent' ? R.markersToLinks(x.text, {thread: st.thread, known: known}) : esc(x.text).replace(/\n/g, '<br>');
    h += '<div class="sfd-turn ' + x.role + '"><div class="sfd-bubble">' + body + '</div>';
    if (x.role === 'agent') h += '<div class="sfd-meta">' + metaLine(x) + '</div>';
    else if (subject) h += '<div class="sfd-meta">About ' + chip(subject, labelOf(subject, x.label)) + '</div>';
    else if (x.scope === 'thread') h += '<div class="sfd-meta">About ' + (x.leads || []).map(function (t) { return chip(t, labelOf(t)); }).join(' ') + '</div>';
    else h += '<div class="sfd-meta">About the whole market</div>';
    return h + '</div>';
  }
  function plural(n) { return n + ' credit' + (n === 1 ? '' : 's'); }
  function metaLine(x) { return x.kind === 'llm' ? 'AI answer \u00b7 used ' + plural(x.cost || 0) : 'Template answer \u00b7 0 credits'; }

  function renderLog() {
    var t = threadObj(), h = '', prev = {v: undefined};
    if (!t || !t.turns.length) {
      h = '<p class="mut sfd-empty">' + (adapter() ? 'Ask about this lead or the whole market.' : 'Tap a suggested question below.') + ' Open another lead any time: the conversation stays.</p>';
      if (t && t.fromLink) h += '<p class="mut sfd-empty">This link started a new conversation here. Earlier messages live in the browser that wrote them.</p>';
    } else t.turns.forEach(function (x) { h += turnHtml(x, prev); });
    els.log.innerHTML = bannerHtml() + h;
    els.log.scrollTop = els.log.scrollHeight;
  }

  // A registered adapter ({name, ask(req) -> Promise<{text}>}) means an AI model is wired in; without one every answer is a template.
  function adapter() { return window.SFDAgentAdapter || null; }
  function kindFor(scope) { return adapter() ? C.KIND_BY_SCOPE[scope] : 'template'; }
  function scopeCost(scope) { var n = C.COSTS[kindFor(scope)]; return ' <span class="sfd-cost">\u00b7 ' + (n ? n : 'free') + '</span>'; }
  function renderComposer() {
    var sc = effectiveScope(), btn = function (id, label, disabled) {
      return '<button type="button" class="sfd-sc" data-scope="' + id + '" aria-pressed="' + (sc === id) + '"' + (disabled ? ' disabled' : '') + '>' + label + scopeCost(id) + '</button>';
    };
    els.scope.innerHTML = btn('lead', 'This lead', !st.lead) + (threadLeads().length > 1 && adapter() ? btn('thread', 'This conversation\u2019s leads', false) : '') + btn('dataset', 'Whole market', false);
    els.input.placeholder = sc === 'lead' ? 'Ask about ' + (st.lead ? st.lead.addr : 'this lead') : sc === 'thread' ? 'Compare the leads in this conversation' : 'Ask about the whole market';
    renderCanned(sc);
    renderMeter();
  }
  // Empty state when no AI model is wired in: say so plainly, then offer questions the templates can answer (all free).
  function bannerHtml() {
    var sc = effectiveScope();
    if (adapter()) return '';
    var what = sc === 'dataset' ? 'your lead list' : 'this lead\u2019s public-record dossier';
    var h = '<b>No AI model is connected yet.</b> Answers here are template-based: they restate ' + what + '. Template answers cost 0 credits.';
    if (sc === 'lead' && st.lead && st.dossier === false) h += ' The full dossier is not built for this market yet, so answers use the lead row only.';
    return '<div class="sfd-banner">' + h + '</div>';
  }
  function renderCanned(sc) {
    var qs = sc === 'lead' && st.lead ? T.leadQuestions(st.dossier || null) : sc === 'dataset' ? T.datasetQuestions({sigs: MK.sigs}) : [];
    els.canned.innerHTML = qs.length ? '<div class="mut sfd-hint">Suggested questions \u00b7 instant, free</div><div class="sfd-row">' + qs.map(function (q) {
      return '<button type="button" class="sfd-q" data-q="' + esc(q.id) + '" data-label="' + esc(q.label) + '">' + esc(q.label) + '</button>';
    }).join('') + '</div>' : '';
  }

  // The cost is on the Send button and under the composer before anything is sent (DealMachine export dialog pattern).
  function renderMeter() {
    var e = meter.estimate(kindFor(effectiveScope()));
    els.send.textContent = 'Send \u00b7 ' + (e.free ? 'free' : plural(e.credits));
    els.send.setAttribute('aria-label', 'Send, ' + (e.free ? 'free, template answer' : plural(e.credits)));
    els.meter.textContent = e.text;
    els.meter.className = 'sfd-meter' + (e.over ? ' over' : '');
  }

  function renderDock() {
    var t = threadObj(), n = t ? t.turns.length : 0;
    els.dock.textContent = st.lead ? 'Ask the agent about ' + st.lead.addr + (n ? ' \u00b7 ' + n + ' messages' : '') : 'Agent \u00b7 ' + n + ' messages';
    els.dock.hidden = st.open || (!st.lead && !n);
  }

  function renderAll() {
    renderThreads(); renderCtx(); renderLog(); renderComposer(); renderDock();
    els.root.setAttribute('data-open', st.open ? '1' : '0');
    els.sheet.hidden = !st.open;
    document.body.classList.toggle('sfd-agent-open', st.open);
  }

  // ---- thread handling -----------------------------------------------------------------------------------------------
  function adoptCurrent() {
    if (st.thread) return;
    var c = store.current(market());
    if (c) { st.thread = c.id; N.setThread(c.id); }
  }
  function ensureThread() {
    if (!st.thread) { st.thread = store.create(market()).id; N.setThread(st.thread); }
    return st.thread;
  }
  function switchThread(id) {
    if (id === '__new') { st.thread = null; var t = store.create(market()); st.thread = t.id; N.setThread(t.id); }
    else if (store.get(id)) { st.thread = id; store.setCurrent(market(), id); N.setThread(id); }
    renderAll();
  }

  // ---- sending -----------------------------------------------------------------------------------------------------
  function send(text, opts) {
    opts = opts || {};
    if (!text || st.busy) return;
    var scope = effectiveScope(), lead = st.lead, tid = ensureThread();
    var base = {scope: scope, viewing: lead ? lead.tag : null};
    if (scope === 'lead') { base.lead = lead.tag; base.label = lead.addr; }
    if (scope === 'thread') { base.leads = threadLeads().slice(0, 5).map(function (x) { return x.tag; }); }
    store.addTurn(tid, Object.assign({role: 'user', text: text}, base));
    els.input.value = ''; st.draft = '';
    st.busy = true; renderAll();
    var history = (threadObj().turns || []).slice(-7, -1).map(function (x) { return {role: x.role, text: x.text, lead: x.lead || null}; });
    var req = {text: text, qid: opts.qid || null, scope: scope, lead: lead ? lead.tag : null, leads: base.leads || [], market: market(), thread: tid, history: history};
    Promise.resolve().then(function () { return api.answerer ? api.answerer(req) : answer(req); })
      .catch(function (e) { return {text: 'That did not work (' + String(e && e.message || e) + '). Nothing was charged.', kind: 'template', cost: 0}; })
      .then(function (ans) {
        store.addTurn(tid, Object.assign({role: 'agent', text: ans.text, kind: ans.kind || 'template', cost: ans.cost || 0}, base));
        st.busy = false; renderAll();
      });
  }

  // Template answers: built from the dossier (or the lead row), never charged.
  function templateAnswer(req) {
    var row = req.scope === 'lead' && req.lead ? leadRow(req.lead) : null;
    return (row ? loadDossier(row.tag) : Promise.resolve(null)).then(function (d) {
      if (row && st.lead && st.lead.tag === row.tag) st.dossier = d || false;
      var r = T.answer({qid: req.qid, text: req.text, scope: req.scope, lead: row, dossier: d, pool: pool(), filters: N.lastList(), sigs: MK.sigs, marketName: MK.name});
      return {text: r.text, kind: 'template', cost: 0};
    });
  }
  // Canned questions are always template answers (free), even when an AI model is wired in. Typed questions go to the AI model when
  // there is one, and are charged only after it answers; without one they are matched to a canned question.
  function answer(req) {
    var ad = adapter();
    if (req.qid || !ad) return templateAnswer(req);
    return Promise.resolve(ad.ask(req)).then(function (r) {
      var cost = meter.charge(C.KIND_BY_SCOPE[req.scope], {tag: req.scope === 'lead' ? req.lead : undefined});
      return {text: String(r && r.text || ''), kind: 'llm', cost: cost};
    });
  }

  // Is an AI model wired in? A server function answers GET /api/agent/status {"wired": true}; static hosting answers 404, which is the default.
  function probe() {
    if (location.protocol === 'file:' || window.SFDAgentAdapter) return;
    fetch('/api/agent/status', {cache: 'no-store'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || j.wired !== true || window.SFDAgentAdapter) return;
      window.SFDAgentAdapter = {name: String(j.label || 'AI'), ask: function (req) {
        return fetch('/api/agent', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({v: 1, market: req.market, scope: req.scope, question: req.text, lead_tag: req.lead, lead_tags: req.leads, history: req.history})})
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      }};
      renderAll();
    }).catch(function () { /* not wired */ });
  }

  // ---- open / close / route ----------------------------------------------------------------------------------------
  api.open = function () {
    st.open = true; adoptCurrent(); N.setAgentOpen(true); renderAll();
    setTimeout(function () { els.sheet.focus(); }, 0);
  };
  api.close = function () { st.open = false; N.setAgentOpen(false); renderAll(); var b = document.querySelector('.sfd-ask'); if (b) b.focus(); };
  api.copyLink = function () {
    var url = N.absoluteUrl(market()), done = function () { toast('Link copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
    else window.prompt('Copy this link', url);
  };
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'sfd-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1800);
  }
  api.state = function () { return {open: st.open, thread: st.thread, lead: st.lead && st.lead.tag, scope: effectiveScope()}; };
  api.store = store;
  api.meter = meter;

  function onRoute(r) {
    var prevLead = st.lead && st.lead.tag;
    st.lead = r.view === 'lead' ? leadRow(r.arg) : null;
    if ((st.lead && st.lead.tag) !== prevLead) { st.dossier = null; st.scope = st.lead ? 'lead' : 'dataset'; }   // a different lead is a different subject
    if (r.params.t) { var t = store.ensure(market(), r.params.t); st.thread = t.id; }
    st.open = r.params.agent === '1';
    if (st.open) adoptCurrent();
    renderAll();
    if (st.lead && st.dossier === null) { var tag = st.lead.tag; loadDossier(tag).then(function (d) { if (st.lead && st.lead.tag === tag) { st.dossier = d || false; renderLog(); renderComposer(); } }); }
  }

  build();
  window.SFDAgent = api;
  N.on(onRoute);
  probe();
})();
