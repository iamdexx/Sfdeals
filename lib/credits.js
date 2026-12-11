/* SF Deals credit meter scaffolding (data logic only, no DOM, not loaded by index.html yet).
 *
 * HARD RULE: zero authentication of any kind (no accounts, no sign-in, no secrets). Credits are counted client-side in
 * localStorage and NEVER lock data: allow() is always true; "over" only drives a nudge that the UI may show later in
 * the existing #sfd-paywall-banner / #sfd-plan-screen slots. Payment belongs to feat/billing, which can plug in a
 * plan source (BillingAdapter) and/or a different storage backend without touching callers.
 *
 * Metered actions: 'view_dossier', 'generate_narrative', 'agent_credits' (add more in ACTIONS).
 *
 * Agent handoff (docs/agent-handoff-spec.md section 5): display only. meter.estimate(kind) says what an agent answer will cost BEFORE it
 * is sent (flat per interaction, so the estimate is exact); meter.charge(kind) records it after a successful answer. Template answers
 * cost 0. Nothing is ever blocked and no money moves: allow() stays true.
 *
 * Backend interface:        {name, load() -> state|null, save(state)}
 * BillingAdapter interface: {getPlan() -> {id, name, monthly: {action: limit}} | null}   (feat/billing implements)
 * Hook data for the slots:  meter.bannerState() -> {show, action, used, limit, text}
 *                           meter.planState()   -> {plan, period, usage: {action: {used, limit}}}
 */
(function (root) {
  'use strict';
  const ACTIONS = {view_dossier: 'full dossier views', generate_narrative: 'narratives generated', agent_credits: 'agent credits'};
  // Credits per agent interaction (flat, so the estimate shown before sending equals the charge).
  const COSTS = {template: 0, lead_question: 1, thread_question: 2, dataset_question: 3};
  const KIND_BY_SCOPE = {lead: 'lead_question', thread: 'thread_question', dataset: 'dataset_question'};
  // Free-tier soft limits used only for nudges until feat/billing supplies a plan. Nothing is ever blocked.
  const FREE = {id: 'free', name: 'Free', monthly: {view_dossier: 50, generate_narrative: 50, agent_credits: 50}};
  const KEY = 'sfdeals_credits';

  function localStorageBackend(storage, key) {
    key = key || KEY;
    return {
      name: 'localStorage',
      load() { try { const v = storage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
      save(state) { try { storage.setItem(key, JSON.stringify(state)); } catch (e) { /* storage full or disabled: meter still works in memory */ } }
    };
  }

  function memoryBackend() { let s = null; return {name: 'memory', load: () => s && JSON.parse(JSON.stringify(s)), save: x => { s = JSON.parse(JSON.stringify(x)); }}; }

  const period = d => d.toISOString().slice(0, 7); // calendar month, UTC

  function createMeter(opts) {
    opts = opts || {};
    const backend = opts.backend || memoryBackend();
    const billing = opts.billing || null;
    const now = opts.now || (() => new Date());
    const listeners = [];
    let state = backend.load() || {v: 1, period: period(now()), used: {}, log: []};

    function roll() { const p = period(now()); if (state.period !== p) state = {v: 1, period: p, used: {}, log: []}; }
    function plan() { const p = billing && billing.getPlan && billing.getPlan(); return p && p.monthly ? p : FREE; }
    function limit(action) { const l = plan().monthly[action]; return typeof l === 'number' ? l : Infinity; }
    function used(action) { roll(); return state.used[action] || 0; }

    const meter = {
      ACTIONS,
      backend: backend.name,
      plan,
      used,
      limit,
      remaining(action) { return Math.max(0, limit(action) - used(action)); },
      over(action) { return used(action) >= limit(action); },
      allow() { return true; }, // never gates data (zero-auth rule); kept so callers do not change when billing ships
      record(action, meta) {
        if (!ACTIONS[action]) throw new Error('unknown metered action: ' + action);
        roll();
        const n = meta && Number.isFinite(meta.n) && meta.n > 0 ? Math.floor(meta.n) : 1;   // one action can add several credits
        state.used[action] = (state.used[action] || 0) + n;
        state.log.push({a: action, t: now().toISOString(), tag: meta && meta.tag ? String(meta.tag) : undefined, n: n > 1 ? n : undefined});
        if (state.log.length > 200) state.log = state.log.slice(-200);
        backend.save(state);
        listeners.forEach(fn => { try { fn(meter.bannerState()); } catch (e) { /* listener errors never break metering */ } });
        return used(action);
      },
      // What an agent answer will cost, computed before anything is sent. Never records, never blocks.
      estimate(kind) {
        if (!(kind in COSTS)) throw new Error('unknown agent cost kind: ' + kind);
        const credits = COSTS[kind], u = used('agent_credits'), lim = limit('agent_credits'), left = Math.max(0, lim - u);
        const plural = n => n + ' credit' + (n === 1 ? '' : 's');
        const over = credits > 0 && u + credits > lim;
        const text = credits === 0 ? 'Free \u00b7 template answer, no credits used'
          : lim === Infinity ? plural(credits)
          : over ? plural(credits) + ' \u00b7 past the ' + lim + ' free credits this month. Nothing is blocked.'
          : plural(credits) + ' \u00b7 ' + left + ' of ' + lim + ' left this month';
        return {kind, credits, free: credits === 0, used: u, limit: lim, remaining: left, after: lim === Infinity ? Infinity : Math.max(0, left - credits), over, text};
      },
      costOf(scope) { return COSTS[KIND_BY_SCOPE[scope]]; },
      // Record the cost of a successful answer. Zero-cost (template) answers record nothing.
      charge(kind, meta) {
        if (!(kind in COSTS)) throw new Error('unknown agent cost kind: ' + kind);
        const n = COSTS[kind];
        if (n > 0) meter.record('agent_credits', Object.assign({}, meta, {n}));
        return n;
      },
      onChange(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
      bannerState() {
        const a = Object.keys(ACTIONS).find(x => meter.over(x)) || Object.keys(ACTIONS).find(x => meter.remaining(x) <= 5 && limit(x) !== Infinity);
        if (!a) return {show: false};
        return {show: true, action: a, used: used(a), limit: limit(a),
          text: used(a) >= limit(a) ? `You've used ${used(a)} ${ACTIONS[a]} this month (${plan().name} plan includes ${limit(a)}). Everything stays available.`
                                    : `${meter.remaining(a)} ${ACTIONS[a]} left this month on the ${plan().name} plan.`};
      },
      planState() {
        const usage = {};
        Object.keys(ACTIONS).forEach(a => { usage[a] = {label: ACTIONS[a], used: used(a), limit: limit(a)}; });
        return {plan: {id: plan().id, name: plan().name}, period: state.period, usage};
      },
      reset() { state = {v: 1, period: period(now()), used: {}, log: []}; backend.save(state); }
    };
    return meter;
  }

  const api = {createMeter, localStorageBackend, memoryBackend, ACTIONS, FREE, KEY, COSTS, KIND_BY_SCOPE};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFDCredits = api;
})(typeof window !== 'undefined' ? window : this);
