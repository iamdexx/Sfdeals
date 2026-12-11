/* SF Deals credit meter scaffolding (data logic only, no DOM, not loaded by index.html yet).
 *
 * HARD RULE: zero authentication of any kind (no accounts, no sign-in, no secrets). Credits are counted client-side in
 * localStorage and NEVER lock data: allow() is always true; "over" only drives a nudge that the UI may show later in
 * the existing #sfd-paywall-banner / #sfd-plan-screen slots. Payment belongs to feat/billing, which can plug in a
 * plan source (BillingAdapter) and/or a different storage backend without touching callers.
 *
 * Metered actions: 'view_dossier', 'generate_narrative' (add more in ACTIONS).
 *
 * Backend interface:        {name, load() -> state|null, save(state)}
 * BillingAdapter interface: {getPlan() -> {id, name, monthly: {action: limit}} | null}   (feat/billing implements)
 * Hook data for the slots:  meter.bannerState() -> {show, action, used, limit, text}
 *                           meter.planState()   -> {plan, period, usage: {action: {used, limit}}}
 */
(function (root) {
  'use strict';
  const ACTIONS = {view_dossier: 'full dossier views', generate_narrative: 'narratives generated'};
  // Free-tier soft limits used only for nudges until feat/billing supplies a plan. Nothing is ever blocked.
  const FREE = {id: 'free', name: 'Free', monthly: {view_dossier: 50, generate_narrative: 50}};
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
        state.used[action] = (state.used[action] || 0) + 1;
        state.log.push({a: action, t: now().toISOString(), tag: meta && meta.tag ? String(meta.tag) : undefined});
        if (state.log.length > 200) state.log = state.log.slice(-200);
        backend.save(state);
        listeners.forEach(fn => { try { fn(meter.bannerState()); } catch (e) { /* listener errors never break metering */ } });
        return used(action);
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

  const api = {createMeter, localStorageBackend, memoryBackend, ACTIONS, FREE, KEY};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFDCredits = api;
})(typeof window !== 'undefined' ? window : this);
