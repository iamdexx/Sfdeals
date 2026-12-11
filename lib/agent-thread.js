/* SF Deals agent threads: one conversation that spans lead switches. Spec: docs/agent-handoff-spec.md section 3.
 * Pure data logic over a storage adapter {getItem(k), setItem(k, v)}. Client-side only: no accounts, nothing leaves the browser.
 * Every turn records which lead it was about:
 *   {id, t, role: 'user'|'agent', text, scope: 'lead'|'thread'|'dataset', lead, label, leads, viewing, kind: 'template'|'llm', cost} */
(function (root) {
  'use strict';
  const KEY = 'sfdeals_agent_threads';
  const MAX_THREADS = 20, MAX_TURNS = 60;
  const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
  const ID_RE = /^[a-z0-9]{4,16}$/;

  function rid(n) { let s = ''; for (let i = 0; i < (n || 6); i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]; return s; }

  function memoryStorage() { const m = {}; return {getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }}; }

  function createStore(opts) {
    opts = opts || {};
    const storage = opts.storage || memoryStorage();
    const now = opts.now || (() => new Date());
    const key = opts.key || KEY;
    let state;
    try { state = JSON.parse(storage.getItem(key) || 'null'); } catch (e) { state = null; }
    if (!state || state.v !== 1 || typeof state.threads !== 'object') state = {v: 1, threads: {}, cur: {}};
    state.cur = state.cur || {};

    function save() {
      const keep = {}; Object.keys(state.cur).forEach(m => { keep[state.cur[m]] = 1; });   // never drop a market's current thread
      const ids = Object.keys(state.threads).sort((a, b) => state.threads[b].updated.localeCompare(state.threads[a].updated));
      ids.slice(MAX_THREADS).forEach(id => { if (!keep[id]) delete state.threads[id]; });
      try { storage.setItem(key, JSON.stringify(state)); } catch (e) { /* storage full or disabled: the thread lives in memory this session */ }
    }
    const iso = () => now().toISOString();

    const store = {
      get: id => state.threads[id] || null,
      create(market, id) {
        id = id && ID_RE.test(id) ? id : rid(6);
        while (state.threads[id]) id = rid(6);
        state.threads[id] = {id, market, created: iso(), updated: iso(), title: '', turns: []};
        state.cur[market] = id; save();
        return state.threads[id];
      },
      // A link can carry a thread id this browser has never seen: create it empty so the conversation starts under that id.
      ensure(market, id) {
        const t = state.threads[id];
        if (t && t.market === market) { state.cur[market] = id; save(); return t; }
        if (t) return store.create(market);               // same id on another market: do not mix markets
        const n = store.create(market, id); n.fromLink = true; save(); return n;
      },
      current(market) { const id = state.cur[market]; return id && state.threads[id] && state.threads[id].market === market ? state.threads[id] : null; },
      setCurrent(market, id) { if (state.threads[id]) { state.cur[market] = id; save(); } },
      list(market) {
        return Object.keys(state.threads).map(id => state.threads[id]).filter(t => t.market === market && t.turns.length)
          .sort((a, b) => b.updated.localeCompare(a.updated));
      },
      addTurn(id, turn) {
        const t = state.threads[id];
        if (!t) throw new Error('unknown thread ' + id);
        const x = Object.assign({id: rid(8), t: iso()}, turn);
        t.turns.push(x);
        if (t.turns.length > MAX_TURNS) t.turns = t.turns.slice(-MAX_TURNS);
        if (!t.title && x.role === 'user') t.title = String(x.text || '').replace(/\s+/g, ' ').trim().slice(0, 48);
        t.updated = iso(); save();
        return x;
      },
      // Leads touched in this thread, most recent first: [{tag, label}]
      leadsIn(id) {
        const t = state.threads[id], seen = {}, out = [];
        if (!t) return out;
        for (let i = t.turns.length - 1; i >= 0; i--) {
          const x = t.turns[i];
          const tags = (x.leads && x.leads.length ? x.leads : x.lead ? [x.lead] : []);
          tags.forEach(tag => { if (!seen[tag]) { seen[tag] = 1; out.push({tag, label: x.labels && x.labels[tag] || (tag === x.lead && x.label) || tag}); } });
        }
        return out;
      },
      remove(id) { const t = state.threads[id]; if (!t) return; delete state.threads[id]; if (state.cur[t.market] === id) delete state.cur[t.market]; save(); }
    };
    return store;
  }

  const api = {createStore, memoryStorage, KEY, ID_RE, MAX_THREADS, MAX_TURNS};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFDThread = api;
})(typeof window !== 'undefined' ? window : this);
