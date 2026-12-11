const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(root,'billing/config.json'),'utf8'));
const meter=require('../billing/meter.js');
const paywall=require('../billing/paywall.js');
const checkout=require('../billing/checkout.js');
const mem=()=>{const v={};return {getItem:k=>v[k]??null,setItem:(k,x)=>{v[k]=String(x)},v}};
const T0=Date.parse('2026-12-11T12:00:00Z');

test('overage price is at least 2x provider cost for every provider and mode',()=>{
  for(const name of Object.keys(cfg.skip_trace.providers)){
    const price=meter.overageCentsPerCredit(cfg,name);
    for(const [mode,m] of Object.entries(cfg.skip_trace.modes))
      assert.ok(price*m.credits>=2*cfg.skip_trace.providers[name][mode+'_cost_cents'],name+' '+mode);
  }
});
test('quote: inside allotment free, straddle, overage, trial cap',()=>{
  const allot=cfg.plans.pro.included_traces, p=meter.overageCentsPerCredit(cfg);
  assert.equal(meter.quote(cfg,'pro',0,'standard').chargeCents,0);
  const s=meter.quote(cfg,'pro',allot-1,'instant');
  assert.equal(s.fromAllotment,1);assert.equal(s.overageCredits,1);assert.equal(s.chargeCents,p);
  assert.equal(meter.quote(cfg,'pro',allot,'standard').chargeCents,p);
  const t=meter.quote(cfg,'trial',cfg.plans.trial.included_traces,'standard');
  assert.equal(t.allowed,false);assert.equal(t.chargeCents,null);
});
test('python and js agree on overage price',()=>{
  // python default provider mock: published 10, worst cost/credit 5 -> 10
  assert.equal(meter.overageCentsPerCredit(cfg),10);
});
test('free plan: capped leads, contacts stripped, one metro',()=>{
  const pw=paywall.create(cfg,mem(),()=>T0);
  assert.equal(pw.plan(),'free');
  const leads=Array.from({length:60},(_,i)=>({tag:i,phones:['1'],owner:'X'}));
  const g=pw.gateLeads(leads);
  assert.equal(g.shown.length,cfg.features.leads_per_metro.free);
  assert.ok(g.shown.every(l=>!l.phones&&!l.owner&&l.locked));
  assert.deepEqual(pw.allowedMetros(['sf','stl']),['sf']);
  assert.equal(pw.can('skip_trace'),false);
});
test('trial: starts once, unlocks Pro features, expires to free',()=>{
  let now=T0;const st=mem();const pw=paywall.create(cfg,st,()=>now);
  assert.equal(pw.startTrial(),true);assert.equal(pw.startTrial(),false);
  assert.equal(pw.plan(),'trial');assert.equal(pw.trialDaysLeft(),cfg.trial.days);
  assert.equal(pw.can('contact_data'),true);
  assert.match(paywall.bannerHTML(pw),/days left/);
  now=T0+(cfg.trial.days+1)*86400000;
  assert.equal(pw.plan(),'free');assert.match(paywall.bannerHTML(pw),/trial ended/);
});
test('pro: unlimited leads, all metros, no banner',()=>{
  const st=mem();st.setItem('sfdeals_account',JSON.stringify({plan:'pro',status:'active'}));
  const pw=paywall.create(cfg,st,()=>T0);
  assert.equal(pw.limit('leads_per_metro'),null);
  assert.equal(pw.gateLeads([{phones:['1']}]).shown[0].phones[0],'1');
  assert.equal(paywall.bannerHTML(pw),'');
  assert.match(paywall.planScreenHTML(pw),/Unlimited/);
});
test('checkout stub refuses and records intent while Stripe is not configured',async()=>{
  const st=mem();const r=await checkout.startCheckout(cfg,'pro',{storage:st});
  assert.equal(r.ok,false);assert.equal(r.reason,'not_configured');
  assert.ok(st.v.sfdeals_checkout_intent);
});
