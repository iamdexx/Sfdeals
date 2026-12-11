// SF Deals billing core for Cloudflare Pages Functions + D1. JS port of sfdeals/billing/service.py (the reference
// and test oracle): same entitlement fields, same allocation order, same API semantics. Payment provider is in
// no-payment mode (NullProvider): checkout is 501 and overage lands in usage_period_close for a human to invoice.
// D1 has no BEGIN/COMMIT: every counter change is ONE conditional UPDATE (atomic), or a db.batch([...]) (transaction).

export class Refused extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
export const DNC_WARNING = "On a Do Not Call list. Do not call or text unless you have a legal basis.";
export const DISCLAIMER = "Public records only. Not a consumer report. Not for credit, tenant, employment or insurance decisions.";

const iso = (d) => d.toISOString();
const DAY = 86400000;
export function addMonth(d) {
  const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0), m = (d.getUTCMonth() + 1) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const r = new Date(d); r.setUTCFullYear(y, m, Math.min(d.getUTCDate(), last)); return r;
}
export async function sha256(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function rand(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, "").slice(0, n * 4 / 3 | 0); }

export function validateConfig(cfg) {
  const t = cfg.trace;
  if (t.overage_cents < t.min_markup * t.provider_cost_cents_loaded) throw new Error("OVERAGE_CENTS below MIN_MARKUP x PROVIDER_COST_CENTS_LOADED; refusing to boot");
  if (t.min_markup < 2) throw new Error("MIN_MARKUP below 2x");
  if (t.overage_billing !== "monthly_invoice") throw new Error("overage must be billed on the monthly invoice");
  for (const [n, p] of Object.entries(t.providers)) if (typeof p.resale_permitted !== "boolean") throw new Error(n + ".resale_permitted must be boolean");
  return true;
}
// TRACE_RESELL_AUTHORIZED env can only turn resale OFF; config must also permit it.
export function resellAuthorized(cfg, env = {}) {
  if (String(env.TRACE_RESELL_AUTHORIZED || "").toLowerCase() === "false") return false;
  return !!cfg.trace.providers[cfg.trace.resell_provider].resale_permitted;
}

export class NullBilling {
  constructor() { this.invoiceItems = []; this.name = "null"; }
  checkoutUrl() { return null; }
  portalUrl() { return null; }
  addInvoiceItem(user, cents, label, periodStart) { const ref = "manual-" + Math.random().toString(36).slice(2, 12); this.invoiceItems.push({ user, cents, label, periodStart, ref }); return ref; }
}

export class Billing {
  constructor({ db, cfg, now = () => new Date(), billing = new NullBilling(), env = {} }) { validateConfig(cfg); Object.assign(this, { db, cfg, now, billing, env }); }
  q(sql, ...a) { return this.db.prepare(sql).bind(...a); }
  one(sql, ...a) { return this.q(sql, ...a).first(); }
  all(sql, ...a) { return this.q(sql, ...a).all().then((r) => r.results); }
  run(sql, ...a) { return this.q(sql, ...a).run(); }

  planFields(plan) {
    const p = this.cfg.plans[plan];
    return { plan, included_traces: p.included_traces, metros_allowed: p.metros === null ? "*" : "home", held_cap: p.held_cap, list_cap: p.list_cap,
      export_rows_cap: p.export_rows_cap, webhook_enabled: p.webhook ? 1 : 0, inbound_enabled: p.inbound ? 1 : 0 };
  }
  get(uid) { return this.one("SELECT * FROM entitlement WHERE user_id=?", uid); }
  mode() { return this.cfg.trace.default_mode === "resell" && resellAuthorized(this.cfg, this.env) ? "resell" : "byo_key"; }
  async set(uid, kv) {
    kv.updated_at = iso(this.now());
    const ks = Object.keys(kv);
    await this.run(`UPDATE entitlement SET ${ks.map((k) => k + "=?").join(",")} WHERE user_id=?`, ...ks.map((k) => kv[k]), uid);
  }
  async startPeriod(uid, plan, start) {
    await this.set(uid, { ...this.planFields(plan), period_start: iso(start), period_end: iso(addMonth(start)), traces_used: 0, overage_used: 0, export_rows_used: 0, overage_price_cents: this.cfg.trace.overage_cents });
  }
  async ensure(uid, homeMetro) {
    const e = await this.get(uid);
    if (e) { if (!e.home_metro && homeMetro) await this.run("UPDATE entitlement SET home_metro=? WHERE user_id=?", homeMetro, uid); return this.refresh(uid); }
    const t = this.cfg.trace, f = this.planFields("free"), now = this.now();
    await this.run(`INSERT OR IGNORE INTO entitlement (user_id,plan,status,home_metro,period_start,period_end,included_traces,overage_cap_cents,overage_price_cents,metros_allowed,held_cap,list_cap,export_rows_cap,webhook_enabled,inbound_enabled,trace_mode,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, uid, "free", "active", homeMetro || null, iso(now), iso(addMonth(now)), 0, t.overage_cap_cents_default, t.overage_cents,
      f.metros_allowed, f.held_cap, f.list_cap, f.export_rows_cap, f.webhook_enabled, f.inbound_enabled, this.mode(), iso(now));
    return this.get(uid);
  }
  // Time-based transitions: trial end (C18), past_due grace (C22), period rollover (C13).
  async refresh(uid) {
    let e = await this.get(uid); const now = this.now();
    if (e.plan === "trial" && now >= new Date(e.trial_ends_at)) {
      await this.set(uid, { status: "active" });
      await this.startPeriod(uid, e.card_on_file ? "pro" : "free", e.card_on_file ? new Date(e.trial_ends_at) : now);
    }
    e = await this.get(uid);
    if (e.status === "past_due" && e.grace_until && now >= new Date(e.grace_until)) { await this.startPeriod(uid, "free", now); await this.set(uid, { status: "canceled" }); }
    e = await this.get(uid);
    if (e.status === "canceled" && e.plan === "pro" && now >= new Date(e.period_end)) await this.startPeriod(uid, "free", now);
    e = await this.get(uid);
    while (e.plan === "pro" && now >= new Date(e.period_end)) { await this.closePeriod(uid); await this.startPeriod(uid, "pro", new Date(e.period_end)); e = await this.get(uid); }
    if (e.plan === "free" && now >= new Date(e.period_end)) await this.set(uid, { period_start: iso(now), period_end: iso(addMonth(now)), export_rows_used: 0 });
    return this.get(uid);
  }
  async publicEntitlement(uid) {
    const e = { ...(await this.refresh(uid)) };
    for (const k of ["provider_customer_id", "provider_subscription_id", "email"]) delete e[k];
    e.metros_allowed = e.metros_allowed === "*" ? "*" : e.home_metro ? [e.home_metro] : [];
    return e;
  }
  async canOpenMetro(uid, metro) { const e = await this.refresh(uid); return e.metros_allowed === "*" || metro === e.home_metro; }

  // ---- trial (C16, C19) ----
  async startTrial(uid, email, ip, deviceId) {
    const tc = this.cfg.trial, now = this.now(), day = iso(now).slice(0, 10), em = (email || "").trim().toLowerCase();
    if (tc.one_per_email && em && await this.one("SELECT 1 x FROM trial_claim WHERE kind='email' AND value=?", await sha256(em))) throw new Refused(409, "trial_used");
    if (deviceId && await this.one("SELECT 1 x FROM trial_claim WHERE kind='device' AND value=?", await sha256(deviceId))) throw new Refused(409, "trial_used");
    const n = (await this.one("SELECT COUNT(*) n FROM trial_claim WHERE kind='ip' AND value=? AND day=?", await sha256(ip), day)).n;
    if (n >= tc.max_starts_per_ip_per_day) throw new Refused(429, "trial_rate_limited");
    const stmts = [];
    for (const [kind, v] of [["email", em], ["ip", ip], ["device", deviceId]]) if (v) stmts.push(this.q("INSERT INTO trial_claim VALUES (?,?,?,?,?)", kind, await sha256(v), day, uid, iso(now)));
    await this.db.batch(stmts);
    await this.ensure(uid);
    const end = new Date(now.getTime() + tc.days * DAY);
    await this.startPeriod(uid, "trial", now);
    await this.set(uid, { status: "trialing", trial_started_at: iso(now), trial_ends_at: iso(end), period_end: iso(end), email: em });
    return this.get(uid);
  }
  // ---- license keys (phase 0 auth, C6) ----
  async issueLicense(uid) {
    const key = rand(18); await this.run("INSERT INTO license VALUES (?,?,?,NULL)", await sha256(key), uid, iso(this.now())); return key;
  }
  async redeem(key) {
    const row = await this.one("SELECT * FROM license WHERE key_hash=?", await sha256(key || ""));
    if (!row) throw new Refused(401, "invalid_license");
    const uid = row.user_id; await this.ensure(uid);
    await this.run("UPDATE license SET redeemed_at=? WHERE key_hash=?", iso(this.now()), row.key_hash);
    if ((await this.get(uid)).plan !== "pro") await this.startPeriod(uid, "pro", this.now());
    await this.set(uid, { status: "active", grace_until: null });
    const token = rand(32); await this.run("INSERT INTO session VALUES (?,?,?)", await sha256(token), uid, iso(this.now()));
    return { token, uid };
  }
  async userForToken(token) { if (!token) return null; const r = await this.one("SELECT user_id FROM session WHERE token_hash=?", await sha256(token)); return r ? r.user_id : null; }
  async setCap(uid, cents) {
    const e = await this.refresh(uid);
    if (!Number.isInteger(cents) || cents < 0 || cents > this.cfg.trace.overage_cap_cents_max) throw new Refused(400, "cap_out_of_range");
    await this.set(uid, { overage_cap_cents: Math.max(cents, e.overage_used * e.overage_price_cents) });
    return this.get(uid);
  }
  optOut(metro, tag) { return this.db.batch([this.q("INSERT OR IGNORE INTO opt_out VALUES (?,?,?)", metro, tag, iso(this.now())), this.q("DELETE FROM trace_cache WHERE metro=? AND lead_tag=?", metro, tag)]); }

  // ---- the meter (C8-C14, C17, C22, C23) ----
  // Allocation order: trial -> included -> overage under cap -> refuse BEFORE the provider is called.
  // The slot is reserved with ONE conditional UPDATE plus the pending event in a batch (atomic); a miss or error releases it.
  async trace(uid, metro, lead, provider, idempotencyKey, traceType = "instant") {
    let e = await this.refresh(uid);
    const tag = lead.tag;
    if (!(await this.canOpenMetro(uid, metro))) throw new Refused(402, "metro_locked");
    if (e.plan === "free") throw new Refused(402, "upgrade_required");
    if (await this.one("SELECT 1 x FROM opt_out WHERE metro=? AND lead_tag=?", metro, tag)) throw new Refused(451, "opted_out");
    const key = idempotencyKey || await sha256(`${uid}|${metro}|${tag}|${traceType}|${e.period_start}`);
    const prev = await this.one("SELECT * FROM trace_event WHERE idempotency_key=?", key);
    if (prev && prev.outcome !== "pending") return this.resp(prev, await this.get(uid), true);
    if (prev) { await this.sweepPending(); if ((await this.one("SELECT outcome FROM trace_event WHERE id=?", prev.id)).outcome === "pending") throw new Refused(409, "in_progress"); await this.run("DELETE FROM trace_event WHERE id=?", prev.id); }
    const now = this.now();
    const recent = (await this.one("SELECT COUNT(*) n FROM trace_event WHERE user_id=? AND created_at>?", uid, iso(new Date(now.getTime() - 60000)))).n;
    if (recent >= this.cfg.trace.rate_limit_per_minute) throw new Refused(429, "rate_limited");
    const cache = await this.one("SELECT * FROM trace_cache WHERE metro=? AND lead_tag=?", metro, tag);
    if (cache && (now - new Date(cache.traced_at)) / DAY < this.cfg.trace.cache_days) {
      const id = crypto.randomUUID();
      await this.run(`INSERT INTO trace_event (id,user_id,idempotency_key,metro,lead_tag,trace_type,outcome,billed_as,price_cents,provider_cost_cents,dnc_scrubbed,result_json,period_start,created_at) VALUES (?,?,?,?,?,?,'cached','none',0,0,1,?,?,?)`,
        id, uid, key + ":c" + id.slice(0, 6), metro, tag, traceType, cache.result_json, e.period_start, iso(now));
      return this.resp(await this.one("SELECT * FROM trace_event WHERE id=?", id), await this.get(uid));
    }
    const byo = provider.mode === "byo_key";
    let bucket = "none", col = null;
    const evid = crypto.randomUUID();
    if (!byo) {
      const tries = e.plan === "trial" ? [["trial", "traces_used", "plan='trial' AND traces_used<included_traces"]]
        : [["included", "traces_used", "plan!='trial' AND traces_used<included_traces"],
           ["overage", "overage_used", "plan='pro' AND status!='past_due' AND traces_used>=included_traces AND (overage_used+1)*overage_price_cents<=overage_cap_cents"]];
      let got = null;
      for (const [b, c, where] of tries) {
        const price = b === "overage" ? e.overage_price_cents : 0;
        const [upd] = await this.db.batch([
          this.q(`UPDATE entitlement SET ${c}=${c}+1 WHERE user_id=? AND ${where}`, uid),
          this.q(`INSERT INTO trace_event (id,user_id,idempotency_key,metro,lead_tag,trace_type,outcome,billed_as,price_cents,period_start,created_at)
                  SELECT ?,?,?,?,?,?,'pending',?,?,?,? WHERE changes() > 0`, evid, uid, key, metro, tag, traceType, b, price, e.period_start, iso(now)),
        ]);
        if (upd.meta.changes > 0) { got = [b, c]; break; }
      }
      if (!got) throw new Refused(402, e.plan === "trial" ? "trial_limit" : "cap_reached");
      [bucket, col] = got;
    } else {
      await this.run(`INSERT INTO trace_event (id,user_id,idempotency_key,metro,lead_tag,trace_type,outcome,billed_as,price_cents,period_start,created_at) VALUES (?,?,?,?,?,?,'pending','none',0,?,?)`,
        evid, uid, key, metro, tag, traceType, e.period_start, iso(now));
    }
    let r;
    try { r = await provider.lookup(lead); }
    catch (err) { await this.settle(evid, uid, col, "error", null); throw new Refused(503, "trace_unavailable"); }
    if (!r.hit) {
      const empty = JSON.stringify({ phones: [], emails: [] });
      await this.settle(evid, uid, col, "miss", empty);
      await this.cache(metro, tag, false, { phones: [], emails: [] });
      return this.resp(await this.one("SELECT * FROM trace_event WHERE id=?", evid), await this.get(uid));
    }
    const phones = await provider.dncScrub(r.phones);
    const result = { phones, emails: r.emails || [] };
    await this.run("UPDATE trace_event SET outcome='hit', provider_cost_cents=?, dnc_scrubbed=1, provider_ref=?, result_json=? WHERE id=?", r.cost_cents | 0, r.ref || null, JSON.stringify(result), evid);
    await this.cache(metro, tag, true, result);
    return this.resp(await this.one("SELECT * FROM trace_event WHERE id=?", evid), await this.get(uid));
  }
  async settle(evid, uid, col, outcome, resultJson) {
    const s = [];
    if (col) s.push(this.q(`UPDATE entitlement SET ${col}=${col}-1 WHERE user_id=?`, uid));
    s.push(this.q("UPDATE trace_event SET outcome=?, billed_as='none', price_cents=0, provider_cost_cents=0, result_json=? WHERE id=?", outcome, resultJson, evid));
    await this.db.batch(s);
  }
  cache(metro, tag, hit, result) { return this.run("INSERT OR REPLACE INTO trace_cache VALUES (?,?,?,?,?)", metro, tag, hit ? 1 : 0, JSON.stringify(result), iso(this.now())); }
  async sweepPending() {
    const cut = iso(new Date(this.now().getTime() - this.cfg.trace.pending_sweep_minutes * 60000));
    for (const ev of await this.all("SELECT * FROM trace_event WHERE outcome='pending' AND created_at<?", cut))
      await this.settle(ev.id, ev.user_id, { trial: "traces_used", included: "traces_used", overage: "overage_used" }[ev.billed_as] || null, "error", null);
  }
  resp(ev, e, replay = false) {
    const res = JSON.parse(ev.result_json || '{"phones":[],"emails":[]}');
    for (const p of res.phones || []) if (p.dnc) p.warning = DNC_WARNING;
    return { status: ev.outcome, billed_as: ev.billed_as, price_cents: ev.price_cents, phones: res.phones || [], emails: res.emails || [], replay, disclaimer: DISCLAIMER,
      usage: { used: e.traces_used, included: e.included_traces, overage_used: e.overage_used, cap_cents: e.overage_cap_cents } };
  }
  async usage(uid) {
    const e = await this.refresh(uid), w = [];
    if (e.included_traces) { const p = e.traces_used / e.included_traces; if (p >= 1) w.push("included_100"); else if (p >= 0.8) w.push("included_80"); }
    if (e.overage_cap_cents && e.overage_used * e.overage_price_cents >= 0.8 * e.overage_cap_cents) w.push("cap_80");
    return { period_start: e.period_start, period_end: e.period_end, used: e.traces_used, included: e.included_traces, overage_used: e.overage_used,
      overage_cents: e.overage_used * e.overage_price_cents, cap_cents: e.overage_cap_cents, warnings: w };
  }
  // Overage goes on ONE invoice line at period close; with NullBilling a human invoices it from usage_period_close.
  async closePeriod(uid) {
    const e = await this.get(uid), cents = e.overage_used * e.overage_price_cents; let ref = null;
    if (cents) ref = await this.billing.addInvoiceItem(uid, cents, `Skip traces beyond ${e.included_traces} included (${e.overage_used} x $${(e.overage_price_cents / 100).toFixed(2)})`, e.period_start);
    await this.run("INSERT OR REPLACE INTO usage_period_close VALUES (?,?,?,?,?,?,?)", uid, e.period_start, e.traces_used, e.overage_used, cents, ref, iso(this.now()));
    return { overage_cents: cents, invoice_ref: ref };
  }
  async applyBillingEvent(ev) {   // C21: provider_event_id is the primary key; a duplicate changes nothing.
    const ins = await this.run("INSERT OR IGNORE INTO billing_event VALUES (?,?,?,?)", ev.id, ev.type, ev.payload_hash || null, iso(this.now()));
    if (ins.meta.changes === 0) return false;
    const uid = ev.data.user_id; await this.ensure(uid);
    if (ev.type === "payment_failed") await this.set(uid, { status: "past_due", grace_until: iso(new Date(this.now().getTime() + this.cfg.trace.past_due_grace_days * DAY)) });
    else if (ev.type === "payment_succeeded") await this.set(uid, { status: "active", grace_until: null });
    else if (ev.type === "card_added") await this.set(uid, { card_on_file: 1 });
    else if (ev.type === "subscription_canceled") await this.set(uid, { status: "canceled" });
    return true;
  }
  joinFoundingList(email) { return this.run("INSERT OR IGNORE INTO founding_list VALUES (?,?)", email.trim().toLowerCase(), iso(this.now())); }
}

// ---- trace providers ----
const PHONE_FLAG = (n) => n.endsWith("13");
export class MockTraceProvider {
  constructor({ mode = "resell", fail = false, alwaysHit = null } = {}) { Object.assign(this, { mode, fail, alwaysHit, calls: 0 }); }
  async lookup(lead) {
    this.calls++; if (this.fail) throw new Error("mock outage");
    const hit = this.alwaysHit ?? true;
    return { hit, phones: hit ? [{ number: "555-0142", type: "mobile" }] : [], emails: [], cost_cents: hit ? 10 : 0, ref: "mock" };
  }
  async dncScrub(phones) { return phones.map((p) => ({ ...p, dnc: !!p.dnc || PHONE_FLAG(p.number) })); }
}
export function parseTracerfy(d) {
  const phones = [], emails = []; let name = "";
  for (const p of [...(d.persons || [])].sort((a, b) => (!a.property_owner) - (!b.property_owner) || (a.deceased ? 1 : 0) - (b.deceased ? 1 : 0))) {
    if (p.deceased) continue; if (!name) name = p.full_name || "";
    for (const ph of [...(p.phones || [])].sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9)))
      if (ph.number && !phones.some((x) => x.number === ph.number)) phones.push({ number: ph.number, type: ph.type || "", dnc: !!ph.dnc });
    for (const e of p.emails || []) if (e.email) emails.push(e.email);
  }
  return { hit: !!d.hit && phones.length > 0, phones: phones.slice(0, 4), emails: emails.slice(0, 2), name };
}
class TracerfyBase {
  constructor(key, cost, fetchImpl = fetch) { Object.assign(this, { key, cost, fetchImpl }); }
  async lookup(l) {
    const r = await this.fetchImpl("https://tracerfy.com/v1/api/trace/lookup/", { method: "POST", headers: { Authorization: "Bearer " + this.key, "Content-Type": "application/json" },
      body: JSON.stringify({ address: l.addr, city: l.city, state: l.state, zip: String(l.zip || "").slice(0, 5), find_owner: true }) });
    if (!r.ok) throw new Error("provider " + r.status);
    const p = parseTracerfy(await r.json());
    return { ...p, cost_cents: p.hit ? this.cost : 0, ref: "" };
  }
  async dncScrub(phones) { return phones.map((p) => ({ ...p, dnc: !!p.dnc })); }  // flags come back with the lookup
}
export class ByoKeyProvider extends TracerfyBase { constructor(key, fetchImpl) { if (!key) throw new Error("BYO mode: add your own skip-trace provider key in Plan settings"); super(key, 0, fetchImpl); this.mode = "byo_key"; } }
export class TracerfyProvider extends TracerfyBase {
  constructor(cfg, env, fetchImpl) {
    if (!resellAuthorized(cfg, env)) { const e = new Error("tracerfy resale_permitted=false"); e.code = "resale_not_permitted"; throw e; }
    if (!env.TRACERFY_API_KEY) { const e = new Error("TRACERFY_API_KEY not set"); e.code = "provider_not_configured"; throw e; }
    super(env.TRACERFY_API_KEY, cfg.trace.providers.tracerfy.cost_cents, fetchImpl); this.mode = "resell";
  }
}
export function providerFor(cfg, ent, env, customerKey, fetchImpl) {
  if (ent.trace_mode === "resell" && resellAuthorized(cfg, env)) return new TracerfyProvider(cfg, env, fetchImpl);
  return new ByoKeyProvider(customerKey, fetchImpl);
}

// ---- HTTP layer shared by the route files ----
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type,idempotency-key,x-provider-key", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const FORBIDDEN = new Set(["provider_customer_id", "provider_subscription_id", "provider_ref"]);
const scrub = (d) => Array.isArray(d) ? d.map(scrub) : d && typeof d === "object" ? Object.fromEntries(Object.entries(d).filter(([k]) => !FORBIDDEN.has(k)).map(([k, v]) => [k, scrub(v)])) : d;
export const json = (o, s = 200) => new Response(JSON.stringify(scrub(o)), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
export const options = () => new Response(null, { headers: CORS });
export function make(env, cfg, now) { return new Billing({ db: env.DB, cfg, env, now }); }
// Every route except redeem/founding needs a valid bearer token, else 401 (C28).
export async function authed(request, svc) {
  const h = request.headers.get("authorization") || "";
  const uid = await svc.userForToken(/^bearer /i.test(h) ? h.slice(7) : null);
  return uid;
}
export async function guard(fn) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof Refused) return json({ error: e.code }, e.status);
    if (e && e.code === "resale_not_permitted" || e && e.code === "provider_not_configured" || (e && /BYO mode/.test(e.message))) return json({ error: "trace_provider_missing", message: e.message }, 409);
    return json({ error: "server_error" }, 500);
  }
}
export async function body(request) { try { return await request.json(); } catch { return {}; } }
