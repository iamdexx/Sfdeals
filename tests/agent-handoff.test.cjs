// Guards for the agent handoff feature: zero auth surface, no forbidden labels, credits never gate.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const R=require('../lib/agent-route.js');

// ---- routing ----
test('legacy hashes still parse: #lead:<tag>, #leads, #today',()=>{
 assert.deepEqual(R.parse('#lead:15289316000'),{view:'lead',arg:'15289316000',params:{}});
 assert.deepEqual(R.parse('leads'),{view:'leads',arg:undefined,params:{}});
 assert.equal(R.parse('').view,'');
});
test('lead hash carries thread and panel, encodes awkward tags (spaces, slashes)',()=>{
 const h=R.leadHash('12/34 A',{thread:'k3x9q2',agent:true});
 assert.equal(h,'#lead:12%2F34%20A?t=k3x9q2&agent=1');
 assert.deepEqual(R.parse(h),{view:'lead',arg:'12/34 A',params:{t:'k3x9q2',agent:'1'}});
});
test('list filters: defaults are omitted, others round-trip',()=>{
 assert.equal(R.listHash({q:'',sig:'all',sort:'score'}),'#leads');
 const h=R.listHash({q:'  Bollinger ',sig:'3+ signals'},{thread:'abc123'});
 assert.equal(h,'#leads?q=Bollinger&sig=3%2B%20signals&t=abc123');
 const p=R.parse(h).params;assert.equal(p.q,'Bollinger');assert.equal(p.sig,'3+ signals');assert.deepEqual(R.listParams(p),{q:'Bollinger',sig:'3+ signals',sort:'score'});
});
test('unknown params and malformed thread ids are dropped',()=>{
 const r=R.parse('#lead:1?t=BAD ID!&evil=1&agent=1');
 assert.deepEqual(r.params,{agent:'1'});
 assert.equal(R.parse('#lead:%E0%A4%A').arg,'%E0%A4%A'); // broken escape does not throw
});
test('absolute URL keeps other query params and sets the market',()=>{
 const u=R.absolute({origin:'https://sfdeals.vercel.app',pathname:'/',search:'?pilot=oc&m=old'},'orange','#lead:9?t=abcd12');
 assert.equal(u,'https://sfdeals.vercel.app/?pilot=oc&m=orange#lead:9?t=abcd12');
 assert.equal(R.absolute({origin:'https://x',pathname:'/',search:''},'stl','#leads'),'https://x/?m=stl#leads');
});
test('answer markers become in-app links; unknown leads and HTML stay inert text',()=>{
 const html=R.markersToLinks('Top: [[lead:15289316000|2001 CHEROKEE ST]], [[lead:ghost|9 FAKE RD]] <img src=x onerror=1> [[list:sig=tax|tax leads]]\nnext',{thread:'abc123',known:t=>t==='15289316000'});
 assert.match(html,/<a class="sfd-link" data-tag="15289316000" href="#lead:15289316000\?t=abc123&amp;agent=1">2001 CHEROKEE ST<\/a>/);
 assert.ok(!html.includes('ghost')||!html.includes('<a class="sfd-link" data-tag="ghost"'));
 assert.ok(html.includes('9 FAKE RD')&&!html.includes('<img'));
 assert.match(html,/href="#leads\?sig=tax&amp;t=abc123&amp;agent=1"/);
 assert.ok(html.includes('<br>next'));
});
test('label with quotes cannot break out of the attribute',()=>{
 const html=R.markersToLinks('[[lead:1"onmouseover="x|a"b]]',{known:()=>true});
 assert.ok(!html.includes('"onmouseover')&&!html.includes('" onmouseover'));
});

// ---- guards ----
const FILES=['lib/agent-route.js','lib/agent-thread.js','lib/agent-template.js','nav.js','agent.js','agent.css'];
const present=FILES.filter(f=>fs.existsSync(path.join(root,f)));
test('agent handoff source files exist',()=>{assert.ok(present.includes('lib/agent-route.js')&&present.includes('nav.js'))});
test('no auth surface in any agent file (no login, password, key, bearer or credential handling)',()=>{
 const bad=/password|passwd|authorization|api_key|apikey|bearer|sign-?in|log-?in|credential|\btoken\b|secret|cookie/i;
 for(const f of present){const src=fs.readFileSync(path.join(root,f),'utf8');assert.ok(!bad.test(src),f+' matches '+src.match(bad));}
});
test('the forbidden pilot label is not used',()=>{
 for(const f of present.concat(['docs/agent-handoff-spec.md'])){const src=fs.readFileSync(path.join(root,f),'utf8');assert.ok(!/orange county pilot/i.test(src),f)}
});
test('the app keeps no demo mode or masking switch',()=>{
 for(const f of present){const src=fs.readFileSync(path.join(root,f),'utf8');assert.ok(!/demo[ _-]?mode|redact|mask(ed|ing)? (owner|name|address)/i.test(src),f)}
});
test('credits never gate: allow() is true',()=>{
 const C=require('../lib/credits.js');const m=C.createMeter();
 for(let i=0;i<500;i++)m.record('view_dossier');
 assert.equal(m.allow('view_dossier'),true);
});
