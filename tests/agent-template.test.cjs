const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../lib/agent-template.js');
const R=require('../lib/agent-route.js');
const D={tag:'A1',owner:{name:'FIELD, THOMAS ROSS',entity:false,mailing:'11421 BOWLES AVE, CA 92841',mail_state:'CA',absentee:true,out_of_state:false},
 parcel:{situs:'125 S STINSON ST'},categories:['tax_sale','code'],signals:[{signal:'taxsale',category:'tax_sale',label:'tax defaulted 5+ years',dates:{as_of:'2026-06-30'},amounts:{owed:27250.6},ids:{}},{signal:'code',category:'code',label:'open code case',dates:{opened:'2026-11-30'},amounts:{},ids:{case:'COD2026-11547'}}],
 equity:{assessed_value:50357,public_claims:27250.6,claims_to_value:0.541},score:{total:90,breakdown:[{label:'absentee owner',points:20},{label:'other scorer components',points:70,unattributed:true}]},
 possible_deceased_owner:null,narrative:{why_this_lead:'WHY TEXT',why_now:'NOW TEXT',opener:'OPENER TEXT'}};
const L={tag:'A1',addr:'125 S STINSON ST',owner:'FIELD, THOMAS ROSS',score:90,why:['absentee','tax defaulted 5+ years']};
const ask=(qid,o)=>T.answer(Object.assign({qid,scope:'lead',lead:L,dossier:D},o||{}));
test('every template answer is kind template and costs 0',()=>{
 for(const q of T.leadQuestions(D)){const a=ask(q.id);assert.equal(a.kind,'template');assert.equal(a.cost,0);assert.ok(a.text.length>3,q.id)}
 for(const q of T.datasetQuestions({sigs:['all','tax','vacant']})){const a=T.answer({qid:q.id,scope:'dataset',pool:[L],filters:{q:'',sig:'all'},marketName:'X'});assert.equal(a.cost,0);assert.ok(a.text)}
});
test('canned lead answers come straight from the dossier narrative and fields',()=>{
 assert.equal(ask('why').text,'WHY TEXT');assert.equal(ask('now').text,'NOW TEXT');assert.match(ask('opener').text,/OPENER TEXT/);
 assert.match(ask('score').text,/\+20 absentee owner[\s\S]*\+70 other scorer components/);
 assert.match(ask('equity').text,/\$50,357.*not market value.*\$27,251.*54%/);
 assert.match(ask('records').text,/tax defaulted 5\+ years, \$27,251 owed[\s\S]*case COD2026-11547/);
 assert.match(ask('verify').text,/treasurer|tax sale/i);
 assert.match(ask('owner').text,/FIELD, THOMAS ROSS[\s\S]*11421 BOWLES AVE[\s\S]*Absentee owner/);
});
test('estate answer says unconfirmed possible estate and letter only; the question appears only with a match',()=>{
 assert.ok(!T.leadQuestions(D).some(q=>q.id==='estate'));
 const d2=Object.assign({},D,{possible_deceased_owner:{obit_name:'Joaquin Gonzales Castor',obit_city:'Ventura',died:'2026-11-04',confidence:'high',match_basis:'surname match',source:'echovita'}});
 assert.ok(T.leadQuestions(d2).some(q=>q.id==='estate'));
 const t=ask('estate',{dossier:d2}).text;
 assert.match(t,/unconfirmed possible estate/);assert.match(t,/Letter only: mail first, no calls/);assert.match(t,/Joaquin Gonzales Castor/);
 assert.match(ask('verify',{dossier:d2}).text,/Mail first, no calls/);
});
test('free text maps to a canned question; unknown text is refused plainly, still free',()=>{
 assert.equal(T.match('why now?','lead'),'now');assert.equal(T.match('what should I say to them','lead'),'opener');
 assert.equal(T.match('who owns this','lead'),'owner');assert.equal(T.match('how is the score made','lead'),'score');
 assert.equal(T.match('top leads','dataset',{sigs:[]}),'top');assert.equal(T.match('show me tax ones','dataset',{sigs:['all','tax']}),'sig:tax');
 const r=ask(null,{text:'what is the weather'});
 assert.equal(r.matched,false);assert.equal(r.cost,0);assert.match(r.text,/without an AI model/);assert.match(r.text,/They cost 0 credits/);
 assert.match(T.answer({scope:'thread',text:'compare',lead:L,dossier:D}).text,/needs an AI model/);
});
test('without a dossier the answer uses the lead row and says so',()=>{
 const a=T.answer({qid:'why',scope:'lead',lead:L,dossier:null});
 assert.match(a.text,/absentee; tax defaulted/);assert.match(a.text,/Full dossier not built for this market yet/);
 assert.match(T.answer({qid:'owner',scope:'lead',lead:L,dossier:null}).text,/FIELD, THOMAS ROSS/);
});
test('dataset answers use the list pool, link to real leads, and the list link carries the filters',()=>{
 const pool=[{tag:'1',addr:'1 A ST',score:50,why:['tax delinquent $5']},{tag:'2',addr:'2 B ST',score:95,why:['absentee','vacant','condemned','2 code violations']},{tag:'3',addr:'3 C ST',score:70,why:['vacant'],stale:true}];
 const top=T.answer({qid:'top',scope:'dataset',pool,marketName:'Testville'}).text;
 assert.match(top,/1\. \[\[lead:2\|2 B ST\]\]/);assert.ok(!top.includes('3 C ST'));   // stale leads are not in the list
 const c=T.answer({qid:'count',scope:'dataset',pool,filters:{q:'',sig:'tax'}}).text;
 assert.match(c,/^1 lead match signal/);assert.match(c,/\[\[list:sig=tax\|Open them in the list\]\]/);
 const html=R.markersToLinks(top,{thread:'abc123',known:t=>pool.some(l=>l.tag===t)});
 assert.match(html,/href="#lead:2\?t=abc123&amp;agent=1"/);
 const s3=T.answer({qid:'stack3',scope:'dataset',pool}).text;assert.match(s3,/^1 lead with 3 or more/);
});
test('shard rule matches docs/ai-enrichment.md',()=>{
 assert.equal(T.shardOf('126-031-18'),'0'+([...'126-031-18'].reduce((a,c)=>a+c.charCodeAt(0),0)%16).toString(16));
 assert.match(T.shardOf('15289316000'),/^0[0-9a-f]$/);
});
