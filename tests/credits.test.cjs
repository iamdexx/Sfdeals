const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../lib/credits.js');
const store=()=>{const v={};return {getItem:k=>v[k]??null,setItem:(k,x)=>{v[k]=String(x)},v}};
test('records per action and persists to localStorage backend',()=>{
 const s=store(),m=C.createMeter({backend:C.localStorageBackend(s),now:()=>new Date('2026-12-11T00:00:00Z')});
 m.record('view_dossier',{tag:'126-031-18'});m.record('view_dossier');m.record('generate_narrative');
 assert.equal(m.used('view_dossier'),2);
 const m2=C.createMeter({backend:C.localStorageBackend(s),now:()=>new Date('2026-12-20T00:00:00Z')});
 assert.equal(m2.used('view_dossier'),2);assert.equal(JSON.parse(s.v.sfdeals_credits).log[0].tag,'126-031-18');
});
test('never blocks, even far over the limit (zero-auth, no gating)',()=>{
 const m=C.createMeter();for(let i=0;i<60;i++)m.record('view_dossier');
 assert.equal(m.allow('view_dossier'),true);assert.equal(m.over('view_dossier'),true);
 const b=m.bannerState();assert.equal(b.show,true);assert.match(b.text,/Everything stays available/);
});
test('month rollover resets usage',()=>{
 let d=new Date('2026-12-31T23:00:00Z');const m=C.createMeter({now:()=>d});m.record('view_dossier');
 d=new Date('2027-01-01T01:00:00Z');assert.equal(m.used('view_dossier'),0);assert.equal(m.planState().period,'2027-01');
});
test('billing adapter supplies the plan; unknown actions are rejected',()=>{
 const m=C.createMeter({billing:{getPlan:()=>({id:'pro',name:'Pro',monthly:{view_dossier:1000}})}});
 m.record('view_dossier');assert.equal(m.remaining('view_dossier'),999);assert.equal(m.limit('generate_narrative'),Infinity);
 assert.equal(m.planState().plan.name,'Pro');assert.throws(()=>m.record('login'));
});
test('no auth surface in the module',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','lib','credits.js'),'utf8').toLowerCase();
 for(const w of ['password','fetch(','authorization','apikey','api_key'])assert.ok(!src.includes(w),w);
});
