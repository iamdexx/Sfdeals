// Billing JS tests (zero-auth edition). Pricing copy, CTA states, meter math, inert adapter, no-auth guard.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const cfg=JSON.parse(fs.readFileSync(path.join(root,'billing/config.json'),'utf8'));
const meter=require('../billing/meter.js');
const checkout=require('../billing/checkout.js');
const html=fs.readFileSync(path.join(root,'pricing.html'),'utf8');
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
  assert.match(html,/billing\/meta\.json/);
  assert.ok(html.includes(`<span data-n>${n}</span>`),'static fallback N = '+n);
});

test('C2 no earnings or competitor claims; states public records / not a consumer report',()=>{
  assert.ok(text.includes('Public records only. Not a consumer report.'));
  for(const bad of [/earn/i,/guarantee(?!.*\?)/i,/PropStream|BatchLeads|DealMachine|REsimpli/i,/exclusive/i,/same day/i,/\$\d[\d,]* (a|per) (month|year) in profit/i])
    assert.ok(!bad.test(text.replace('Is this legal advice or a guarantee of deals?','')),String(bad));
});
test('C3 CTA is Join the founding list unless legal is approved AND a hosted payment link is configured',async()=>{
  assert.equal(cfg.legal_approved,false);
  assert.equal(checkout.checkoutUrl(cfg),null); assert.equal(checkout.ctaLabel(cfg),'Join the founding list');
  const link='https://buy.example.com/abc';
  const bp=(o)=>({...cfg,billing_provider:{...cfg.billing_provider,...o}});
  assert.equal(checkout.checkoutUrl({...bp({name:'payment_link',payment_link_url:link}),legal_approved:false}),null);   // legal gate
  assert.equal(checkout.checkoutUrl({...bp({name:'payment_link',payment_link_url:''}),legal_approved:true}),null);      // no link yet
  assert.equal(checkout.checkoutUrl({...bp({name:'payment_link',payment_link_url:'http://x'}),legal_approved:true}),null); // https only
  const on={...bp({name:'payment_link',payment_link_url:link}),legal_approved:true};
  assert.equal(checkout.checkoutUrl(on),link); assert.equal(checkout.ctaLabel(on),'Subscribe to Pro');
});
test('founding list posts only an email to /api/founding',async()=>{
  let seen; const r=await checkout.joinFoundingList('a@x.com',{fetch:async(u,o)=>{seen={u,o};return {ok:true}}});
  assert.equal(r.ok,true); assert.equal(seen.u,'/api/founding'); assert.deepEqual(JSON.parse(seen.o.body),{email:'a@x.com'});
  assert.deepEqual(Object.keys(seen.o.headers),['Content-Type']);   // no Authorization header
});
test('meter mirror: allocation order and messages (C8, C12, C17, C22)',()=>{
  const base={plan:'pro',status:'active',included_traces:200,traces_used:199,overage_used:0,overage_price_cents:30,overage_cap_cents:6000,trace_mode:'resell'};
  assert.equal(meter.bucket(base),'included');
  assert.deepEqual(meter.quote({...base,traces_used:200}),{billedAs:'overage',priceCents:30,message:''});
  assert.equal(meter.quote({...base,traces_used:200,overage_used:200}).message,'Monthly cap reached. Raise cap in Plan.');
  assert.equal(meter.quote({...base,plan:'trial',included_traces:20,traces_used:20}).message,'Trial limit reached. Upgrade to keep tracing.');
  assert.equal(meter.bucket({...base,trace_mode:'byo_key'}),'none');
  assert.deepEqual(meter.warnings({...base,traces_used:160}),['included_80']);
});

test('C27 no secrets in client JS or config',()=>{
  for(const f of ['billing/meter.js','billing/checkout.js','billing/sfd-billing.js','billing/config.json','pricing.html'])
    assert.ok(!/sk_(live|test)_|whsec_|rk_live_/.test(fs.readFileSync(path.join(root,f),'utf8')),f);
});
function boot(files,els,store){
  const g={document:{readyState:'complete',getElementById:id=>els[id]||null,addEventListener(){}},fetch:async()=>({ok:true,json:async()=>cfg}),
    localStorage:{getItem(){throw Error('billing must not read storage')},setItem(){throw Error('billing must not write storage')}}};
  for(const f of files)new Function('globalThis','window','document','fetch','localStorage','module',fs.readFileSync(path.join(root,'billing',f),'utf8')).call(g,g,g,g.document,g.fetch,g.localStorage,undefined);
  return g;
}
test('SFDBilling is inert: canUse never blocks, banner stays hidden, skipTrace explains, nothing stored',async()=>{
  const slot={innerHTML:''}, banner={innerHTML:'x',hidden:false};
  const g=boot(['meter.js','checkout.js','sfd-billing.js'],{'sfd-paywall-banner':banner,'sfd-skiptrace-slot-T1':slot});
  const B=g.SFDBilling;
  for(const k of ['renderBanner','renderAccount','canUse','skipTrace'])assert.equal(typeof B[k],'function',k);
  for(const f of ['export','skiptrace','webhook','inbound','anything'])assert.equal(B.canUse(f,{}),true,f);
  B.renderBanner(banner,{}); assert.equal(banner.hidden,true); assert.equal(banner.innerHTML,'');
  B.skipTrace('T1',{addr:'1 MAIN ST'},{}); assert.match(slot.innerHTML,/not switched on/);
});
test('SFDBilling.renderAccount shows the plan card with founding-list form (no payment link yet)',async()=>{
  const el={innerHTML:'',querySelector:()=>null};
  const g=boot(['meter.js','checkout.js','sfd-billing.js'],{});
  g.SFDBilling.renderAccount(el,{}); await new Promise(r=>setTimeout(r,20));
  assert.match(el.innerHTML,/\$200\/month, 200 skip traces included, \$0\.3 each/); assert.match(el.innerHTML,/Join the founding list/); assert.match(el.innerHTML,/open to everyone/);
});
test('ZERO AUTH guard: billing code contains no login, token, session, license, bearer or credential handling',()=>{
  const files=['billing/meter.js','billing/checkout.js','billing/sfd-billing.js','sfdeals/pages_functions/api/founding.js'];
  const bad=/\bAuthorization\b|\bBearer\b|\blocalStorage\b|\bsessionStorage\b|document\.cookie|Set-Cookie|\bsession\b|license[_ -]?key|\blogin\b|\bpassword\b|\btoken\b|\bstatus:\s*40[13]\b|process\.env|env\.[A-Z_]*(KEY|SECRET|TOKEN|PASSWORD)/i;
  for(const f of files){
    const src=fs.readFileSync(path.join(root,f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n');
    assert.ok(!bad.test(src),f+': '+(src.match(bad)||[])[0]);
  }
});
