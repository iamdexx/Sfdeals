/* Optional end-to-end walk-through of the list <-> lead <-> agent handoff (not part of CI: needs playwright-core and Chrome).
 *   PLAYWRIGHT=/path/to/node_modules/playwright-core CHROME=/usr/bin/google-chrome SHOTS=./shots node tests/e2e/agent-handoff.e2e.cjs
 * Serves the repo root with python3 -m http.server. Needs data/stl/dossiers (python3 -m sfdeals.enrich.dossier stl).
 * No login, no network beyond localhost. The AI adapter used for the credit-cost screenshots is a local mock. */
const {spawn,execSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..','..');
const {chromium}=require(process.env.PLAYWRIGHT||'playwright-core');
const SHOTS=process.env.SHOTS||path.join(root,'agent-handoff-shots');
fs.mkdirSync(SHOTS,{recursive:true});
const PORT=process.env.PORT||8765;
const BASE=`http://127.0.0.1:${PORT}`;
const MARKET=process.env.MARKET||'stl';

async function main(){
  if(!fs.existsSync(path.join(root,'data',MARKET,'dossiers','index.json')))execSync(`python3 -m sfdeals.enrich.dossier ${MARKET}`,{cwd:root,stdio:'inherit'});
  const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
  await new Promise(r=>setTimeout(r,800));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
  try{
    if(!process.env.ONLY_ESTATE)for(const [name,vp] of [['phone',{width:390,height:844}],['desktop',{width:1280,height:800}]])await run(browser,name,vp);
    await estate(browser);
    console.log('E2E OK, screenshots in',SHOTS);
  }finally{await browser.close();srv.kill()}
}

const st=p=>p.evaluate(()=>({hash:location.hash,agent:window.SFDAgent.state(),turns:document.querySelectorAll('.sfd-turn').length,y:Math.round(scrollY)}));
const credits=p=>p.evaluate(()=>JSON.parse(localStorage.sfdeals_credits||'{"used":{}}').used.agent_credits||0);
const threads=p=>p.evaluate(()=>JSON.parse(localStorage.sfdeals_agent_threads||'{"threads":{}}').threads);

async function run(browser,name,vp){
  const ctx=await browser.newContext({viewport:vp});
  const p=await ctx.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  const shot=n=>p.screenshot({path:path.join(SHOTS,`${name}-${n}.png`),animations:'disabled'});
  const ready=()=>p.waitForSelector('.card[data-tag]');

  // 1. list with filters, scrolled
  await p.goto(`${BASE}/?m=${MARKET}#leads?sig=vacant`);await ready();
  assert.match(await p.evaluate(()=>location.hash),/^#leads\?sig=vacant/);
  const nList=await p.evaluate(()=>document.querySelectorAll('.card[data-tag]').length);
  await p.evaluate(()=>window.scrollTo(0,1400));await p.waitForTimeout(150);
  const listY=await p.evaluate(()=>Math.round(scrollY));
  await shot('01-list-filtered-scrolled');
  // 2. open a lead card: detail view with the action bar
  const tagA=await p.evaluate(()=>{const c=[...document.querySelectorAll('.card[data-tag]')].find(c=>c.getBoundingClientRect().top>150);c.click();return c.dataset.tag});
  await p.waitForSelector('.sfd-ask');
  assert.equal(await p.evaluate(()=>location.hash),'#lead:'+encodeURIComponent(tagA));
  await shot('02-lead-detail-action-bar');
  // 3. open the agent on that lead: empty state (no AI model wired in)
  await p.click('.sfd-ask');await p.waitForSelector('.sfd-sheet:not([hidden])');await p.waitForSelector('.sfd-q');
  assert.match(await p.textContent('.sfd-banner'),/No AI model is connected yet.*template-based.*0 credits/);
  assert.equal((await p.textContent('.sfd-send')).trim(),'Send \u00b7 free');
  await shot('03-agent-empty-state-template');
  // 4. canned question -> template answer, free, recorded against this lead
  await p.click('.sfd-q[data-q=why]');await p.waitForSelector('.sfd-turn.agent');
  await p.click('.sfd-q[data-q=opener]');await p.waitForFunction(()=>document.querySelectorAll('.sfd-turn.agent').length>=2);
  assert.match(await p.textContent('.sfd-turn.agent .sfd-meta'),/Template answer \u00b7 0 credits/);
  assert.equal(await credits(p),0);
  await p.fill('.sfd-input','what is the weather');await p.click('.sfd-send');await p.waitForFunction(()=>document.querySelectorAll('.sfd-turn.agent').length>=3);
  assert.match(await p.textContent('.sfd-log'),/without an AI model/);
  assert.equal(await credits(p),0);
  await shot('04-template-answers-free');
  const t1=(await st(p));const tid=t1.agent.thread;assert.ok(tid);assert.match(t1.hash,new RegExp('t='+tid));
  // 5. jump to another lead from the list, same conversation
  await p.click('.sfd-x');
  await p.click('text=\u2190 List');await p.waitForSelector('.card[data-tag]');
  const back=await st(p);
  assert.match(back.hash,/^#leads\?sig=vacant/);assert.equal(await p.evaluate(()=>document.querySelectorAll('.card[data-tag]').length),nList);
  assert.ok(Math.abs(back.y-listY)<=2,`scroll restored ${back.y} vs ${listY}`);
  assert.ok(await p.evaluate(()=>!!document.querySelector('.just-opened')));
  await shot('05-back-to-list-filters-and-scroll-kept');
  const tagB=await p.evaluate(a=>{const c=[...document.querySelectorAll('.card[data-tag]')].find(c=>c.dataset.tag!==a&&c.getBoundingClientRect().top>150);c.click();return c.dataset.tag},tagA);
  await p.waitForSelector('.sfd-ask');await p.click('.sfd-ask');
  assert.equal((await st(p)).agent.thread,tid);
  await p.click('.sfd-q[data-q=score]');await p.waitForFunction(()=>document.querySelectorAll('.sfd-turn.agent').length>=4);
  // 6. link inside an answer -> back to lead A inside the same thread
  await p.click('.sfd-sc[data-scope=dataset]');await p.click('.sfd-q[data-q=top]');await p.waitForFunction(()=>document.querySelectorAll('.sfd-turn.agent').length>=5);
  await shot('06-second-lead-same-thread');
  const th=(await threads(p))[tid];
  assert.ok(th.turns.some(x=>x.lead===tagA)&&th.turns.some(x=>x.lead===tagB),'turns recorded against both leads');
  assert.equal(Object.keys(await threads(p)).length,1,'one thread across both leads');
  const link=p.locator('.sfd-bubble a.sfd-link').first();const linkTag=await link.getAttribute('data-tag');
  await link.click();await p.waitForFunction(t=>location.hash.startsWith('#lead:'+encodeURIComponent(t)),linkTag);
  let s=await st(p);assert.equal(s.agent.thread,tid);assert.equal(s.agent.lead,linkTag);assert.equal(s.turns,th.turns.length);
  // 7. browser Back returns through the leads; reload keeps lead, thread and panel
  await p.goBack();await p.waitForTimeout(300);assert.equal((await st(p)).agent.lead,tagB);
  await p.reload();await p.waitForSelector('.sfd-sheet:not([hidden])');
  s=await st(p);assert.equal(s.agent.thread,tid);assert.equal(s.turns,th.turns.length);
  // 8. cold deep link with a thread id this browser has never seen
  const p2=await ctx.newPage();
  await p2.goto(`${BASE}/?m=${MARKET}#lead:${encodeURIComponent(tagA)}?t=zz9k3x&agent=1`);await p2.waitForSelector('.sfd-sheet:not([hidden])');
  const c=await st(p2);assert.equal(c.agent.thread,'zz9k3x');assert.equal(c.agent.lead,tagA);
  assert.match(await p2.textContent('.sfd-log'),/started a new conversation/);
  await p2.screenshot({path:path.join(SHOTS,`${name}-08-cold-deep-link.png`),animations:'disabled'});
  // 9. an unknown lead goes to the list with a notice, never a blank page
  await p2.close();
  const p3=await ctx.newPage();
  await p3.goto(`${BASE}/?m=${MARKET}#lead:does-not-exist`);await p3.waitForSelector('.sfd-notice');
  assert.match(await p3.evaluate(()=>location.hash),/^#leads/);
  await p3.close();

  // 10. with an AI model wired in (local mock): cost shown BEFORE sending, charged after, failures free
  const ctx2=await browser.newContext({viewport:vp});
  await ctx2.addInitScript(()=>{window.SFDAgentAdapter={name:'mock',ask:async r=>{if(/fail/.test(r.text))throw new Error('boom');return {text:'Mock AI answer ('+r.scope+')'}}}});
  const q=await ctx2.newPage();
  await q.goto(`${BASE}/?m=${MARKET}#lead:${encodeURIComponent(tagA)}?agent=1`);await q.waitForSelector('.sfd-sheet:not([hidden])');
  const read=()=>q.evaluate(()=>({send:document.querySelector('.sfd-send').textContent,meter:document.querySelector('.sfd-meter').textContent,chips:[...document.querySelectorAll('.sfd-sc')].map(x=>x.textContent.replace(/\s+/g,' ').trim())}));
  let r=await read();assert.equal(r.send,'Send \u00b7 1 credit');assert.equal(r.meter,'1 credit \u00b7 50 of 50 left this month');
  assert.deepEqual(r.chips,['This lead \u00b7 1','Whole market \u00b7 3']);
  await q.screenshot({path:path.join(SHOTS,`${name}-10-credit-estimate-lead.png`),animations:'disabled'});
  await q.click('.sfd-sc[data-scope=dataset]');r=await read();assert.equal(r.send,'Send \u00b7 3 credits');
  await q.screenshot({path:path.join(SHOTS,`${name}-11-credit-estimate-market.png`),animations:'disabled'});
  await q.fill('.sfd-input','how many leads are vacant');await q.click('.sfd-send');await q.waitForFunction(()=>document.querySelector('.sfd-meter').textContent.includes('47 of 50'));
  await q.click('.sfd-sc[data-scope=lead]');await q.fill('.sfd-input','fail please');await q.click('.sfd-send');await q.waitForTimeout(300);
  assert.equal(await credits(q),3,'failed AI call charged nothing');
  await q.click('.sfd-q[data-q=why]');await q.waitForTimeout(300);assert.equal(await credits(q),3,'canned questions stay free with a model wired in');
  await q.fill('.sfd-input','why does it matter');await q.click('.sfd-send');await q.waitForFunction(()=>document.querySelector('.sfd-meter').textContent.includes('46 of 50'));
  assert.equal(await credits(q),4);
  await q.screenshot({path:path.join(SHOTS,`${name}-12-credits-after-answers.png`),animations:'disabled'});
  await ctx2.close();
  assert.deepEqual(errors,[],'no page errors');
  await ctx.close();
}

// The possible-estate answer, on one real obituary record (tests/fixtures/obit_matches_ventura_sample.json) shown through mocked data routes.
async function estate(browser){
  const fx=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/obit_matches_ventura_sample.json'),'utf8')).matches[0];
  const dir=path.join(root,'data','ventura_ca');
  if(!fs.existsSync(path.join(dir,'dossiers','index.json')))return;
  const tmpl=JSON.parse(fs.readFileSync(path.join(dir,'leads.json'),'utf8')).leads[0];
  const lead={...tmpl,tag:fx.tag,cid:fx.tag,addr:fx.addr,owner:fx.owner,score:fx.score};
  const {shardOf}=require(path.join(root,'lib/agent-template.js'));
  const shard=JSON.parse(fs.readFileSync(path.join(dir,'dossiers',shardOf(tmpl.tag)+'.json'),'utf8'));
  const dos={...shard[tmpl.tag],tag:fx.tag,parcel:{...shard[tmpl.tag].parcel,situs:fx.addr},owner:{...shard[tmpl.tag].owner,name:fx.owner},
    possible_deceased_owner:{obit_name:fx.obit_name,obit_city:fx.obit_city,died:fx.died,seen:fx.seen,age:fx.age,source:fx.source,source_url:fx.url,match_basis:(fx.evidence||[]).join('; '),confidence:fx.confidence,score:fx.score}};
  dos.narrative={...dos.narrative,why_now:`Possible estate: an unconfirmed ${fx.confidence}-confidence obituary match for ${fx.obit_name} in ${fx.obit_city} (died ${fx.died}). Verify before any contact.`,opener:'Mail first, no call. Letter: "I\'m a local real estate investor writing about the property at '+fx.addr+'. If you are handling this property and ever want to talk about options for it, I\'d be glad to answer questions. No pressure, and no reply is needed."'};
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});   // block the SW so route mocks see the requests
  const p=await ctx.newPage();
  await p.route(/\/data\/ventura_ca\/leads\.json/,async r=>{const j=JSON.parse(fs.readFileSync(path.join(dir,'leads.json'),'utf8'));j.leads.unshift(lead);r.fulfill({json:j})});
  await p.route(new RegExp(`/data/ventura_ca/dossiers/${shardOf(fx.tag)}\\.json`),async r=>{const f=path.join(dir,'dossiers',shardOf(fx.tag)+'.json');const j=JSON.parse(fs.readFileSync(f,'utf8'));j[fx.tag]=dos;r.fulfill({json:j})});
  await p.goto(`${BASE}/?m=ventura_ca#lead:${fx.tag}?agent=1`);await p.waitForSelector('.sfd-q[data-q=estate]');
  await p.click('.sfd-q[data-q=estate]');await p.waitForSelector('.sfd-turn.agent');
  const t=await p.textContent('.sfd-log');assert.match(t,/unconfirmed possible estate/);assert.match(t,/Letter only: mail first, no calls/);
  await p.click('.sfd-q[data-q=opener]');await p.waitForFunction(()=>document.querySelectorAll('.sfd-turn.agent').length>=2);
  assert.match(await p.textContent('.sfd-log'),/Mail first, no call/);
  await p.screenshot({path:path.join(SHOTS,'phone-13-possible-estate-answer.png'),animations:'disabled'});
  await ctx.close();
}
main().catch(e=>{console.error(e);process.exit(1)});
