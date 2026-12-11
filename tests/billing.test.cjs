// Billing JS tests, numbered by monetization-spec.md section 9 criteria (C#).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(root,'billing/config.json'),'utf8'));
const meter=require('../billing/meter.js');
const paywall=require('../billing/paywall.js');
const checkout=require('../billing/checkout.js');
const html=fs.readFileSync(path.join(root,'pricing.html'),'utf8');
const mem=()=>{const v={};return {getItem:k=>v[k]??null,setItem:(k,x)=>{v[k]=String(x)},v}};
const text=html.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');

test('C1 pricing page has Free/Pro cards, matrix, trust block, FAQ with spec copy and {N} from MARKETS',()=>{
  for(const s of ['Distressed owners, before the newspaper does.','Public county records, pulled every 2 hours from 6 am to 10 pm Central, scored for 1 to 4 unit homes, in a phone-first CRM.',
    'One metro. Top 25 leads by score. Your notes and call log stay on your phone.','A 300 lead call list. 200 skip traces included every month. CSV export. Live sync to your CRM. Seller form leads.',
    'Skip traces beyond 200 are $0.30 each. You only pay for traces that return a phone or email. You set a monthly cap, default $60. Unused traces do not roll over.',
    'What counts as a trace?','One lookup that returns a phone or email. Misses are free and do not count.','Free shows the top 25 for one metro. Pro shows your full held list.',
    'We charge $0.30 per extra hit up to your cap, then stop. Nothing is charged without your cap.','Is this legal advice or a guarantee of deals?',
    'Contract drafts are starting points reviewed by your own local attorney. SF Deals gives no legal advice.'])
    assert.ok(text.includes(s),s);
  for(const row of ['Metros','Lead list size','Skip traces included','Overage price','Export','CRM webhook','Seller inbound','Call script and contract drafts','Support'])
    assert.ok(text.includes(row),row);
  const markets=JSON.parse(fs.readFileSync(path.join(root,'data/markets.json'),'utf8'));
  const n=new Set(['sf','stl',...Object.keys(markets)]).size;
  assert.match(html,/new Set\(\['sf','stl',\.\.\.Object\.keys\(d\)\]\)\.size/);
  assert.ok(html.includes(`<span data-n>${n}</span>`),'static fallback N = '+n);
});
test('C2 no earnings or competitor claims; states public records / not a consumer report',()=>{
  assert.ok(text.includes('Public records only. Not a consumer report.'));
  for(const bad of [/earn/i,/guarantee(?!.*\?)/i,/PropStream|BatchLeads|DealMachine|REsimpli/i,/exclusive/i,/same day/i,/\$\d[\d,]* (a|per) (month|year) in profit/i])
    assert.ok(!bad.test(text.replace('Is this legal advice or a guarantee of deals?','')),String(bad));
});
test('C3 legal_approved=false: CTA is Join the founding list and checkout unreachable',async()=>{
  assert.equal(cfg.legal_approved,false);
  assert.equal(checkout.ctaLabel(cfg,null),'Join the founding list');
  assert.equal(checkout.checkoutReachable(cfg),false);
  const r=await checkout.startCheckout(cfg,'t',{fetch:()=>{throw Error('must not call')}});
  assert.equal(r.reason,'founding_list');
  const on=Object.assign({},cfg,{legal_approved:true});
  assert.equal(checkout.ctaLabel(on,null),'Start 7 day trial');
  assert.equal(checkout.ctaLabel(on,{plan:'pro',status:'past_due'}),'Update payment');
  assert.equal(checkout.ctaLabel(on,{plan:'pro',status:'active'}),'Manage plan');
});
test('C4 new visitor: free, home metro = first opened, held_cap 25, other metros locked',()=>{
  const st=mem();const pw=paywall.create(cfg,st);
  assert.equal(pw.ent().plan,'free');assert.equal(pw.heldCap(),25);
  pw.setHomeMetro('sf');pw.setHomeMetro('stl');
  assert.equal(pw.ent().home_metro,'sf');assert.equal(pw.canOpenMetro('stl'),false);assert.equal(pw.canOpenMetro('sf'),true);
  assert.equal(st.v.sfdeals_market,undefined);
});
test('C5 free: at most 25 leads; export, webhook, inbound blocked',()=>{
  const pw=paywall.create(cfg,mem());
  assert.equal(pw.gateLeads(Array.from({length:80},(_,i)=>({tag:i}))).shown.length,25);
  for(const f of ['export','webhook','inbound'])assert.equal(pw.canUse(f),false);
});
test('C6 server pro entitlement unlocks everything client-side',()=>{
  const pw=paywall.create(cfg,mem(),{plan:'pro',status:'active',metros_allowed:'*',held_cap:300,list_cap:300,export_rows_cap:5000,webhook_enabled:1,inbound_enabled:1,included_traces:200,traces_used:0,overage_used:0,overage_price_cents:30,overage_cap_cents:6000,trace_mode:'resell'});
  assert.equal(pw.canOpenMetro('phx'),true);assert.equal(pw.listCap(),300);assert.equal(pw.canUse('export'),true);
});
test('C7 sw.js never caches /api/',()=>{
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const i=sw.indexOf("u.pathname.startsWith('/api/'))return"), j=sw.indexOf('e.respondWith');
  assert.ok(i>0&&i<j);
});
test('meter mirror: allocation order and messages (C8, C12, C17, C22)',()=>{
  const base={plan:'pro',status:'active',included_traces:200,traces_used:199,overage_used:0,overage_price_cents:30,overage_cap_cents:6000,trace_mode:'resell'};
  assert.equal(meter.bucket(base),'included');
  assert.deepEqual(meter.quote({...base,traces_used:200}),{billedAs:'overage',priceCents:30,message:''});
  assert.equal(meter.quote({...base,traces_used:200,overage_used:200}).message,'Monthly cap reached. Raise cap in Plan.');
  assert.equal(meter.quote({...base,plan:'trial',included_traces:20,traces_used:20}).message,'Trial limit reached. Upgrade to keep tracing.');
  assert.equal(meter.bucket({...base,traces_used:200,status:'past_due'}),'blocked');
  assert.equal(meter.bucket({...base,trace_mode:'byo_key'}),'none');
  assert.deepEqual(meter.warnings({...base,traces_used:160}),['included_80']);
});
test('C27 no secrets in client JS or config',()=>{
  for(const f of ['billing/paywall.js','billing/meter.js','billing/checkout.js','billing/config.json','pricing.html'])
    assert.ok(!/sk_(live|test)_|whsec_|rk_live_/.test(fs.readFileSync(path.join(root,f),'utf8')),f);
});
