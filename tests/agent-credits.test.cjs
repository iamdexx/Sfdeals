const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../lib/credits.js');
const at=d=>()=>new Date(d);
test('cost table: template 0, lead 1, thread 2, dataset 3',()=>{
 assert.deepEqual(C.COSTS,{template:0,lead_question:1,thread_question:2,dataset_question:3});
 const m=C.createMeter();
 assert.equal(m.costOf('lead'),1);assert.equal(m.costOf('thread'),2);assert.equal(m.costOf('dataset'),3);
});
test('estimate shows the cost and balance before the call and never records anything',()=>{
 const m=C.createMeter({now:at('2026-12-11T00:00:00Z')});
 const e=m.estimate('lead_question');
 assert.equal(e.credits,1);assert.equal(e.used,0);assert.equal(e.remaining,50);assert.equal(e.after,49);assert.equal(e.free,false);
 assert.equal(e.text,'1 credit \u00b7 50 of 50 left this month');
 assert.equal(m.estimate('dataset_question').text,'3 credits \u00b7 50 of 50 left this month');
 m.estimate('thread_question');m.estimate('dataset_question');
 assert.equal(m.used('agent_credits'),0);
});
test('template answers are free and charge() records nothing for them',()=>{
 const m=C.createMeter();
 const e=m.estimate('template');assert.equal(e.credits,0);assert.equal(e.free,true);assert.match(e.text,/Free/);
 assert.equal(m.charge('template',{tag:'A1'}),0);assert.equal(m.used('agent_credits'),0);
});
test('charge adds the flat cost in one record; the receipt equals the estimate',()=>{
 const m=C.createMeter();
 const est=m.estimate('dataset_question').credits;
 assert.equal(m.charge('dataset_question',{tag:'A1'}),est);
 assert.equal(m.used('agent_credits'),3);assert.equal(m.estimate('lead_question').text,'1 credit \u00b7 47 of 50 left this month');
});
test('past the allowance it says so and still allows everything',()=>{
 const m=C.createMeter();for(let i=0;i<17;i++)m.charge('dataset_question');   // 51 credits
 const e=m.estimate('lead_question');assert.equal(e.over,true);assert.equal(e.remaining,0);
 assert.match(e.text,/past the 50 free credits this month\. Nothing is blocked\./);
 assert.equal(m.allow('agent_credits'),true);
});
test('persists and rolls over with the month; billing adapter can set another allowance',()=>{
 const v={};const s={getItem:k=>v[k]??null,setItem:(k,x)=>{v[k]=x}};
 const m=C.createMeter({backend:C.localStorageBackend(s),now:at('2026-12-11T00:00:00Z')});m.charge('lead_question');m.charge('thread_question');
 const m2=C.createMeter({backend:C.localStorageBackend(s),now:at('2026-12-12T00:00:00Z')});assert.equal(m2.used('agent_credits'),3);
 const m3=C.createMeter({backend:C.localStorageBackend(s),now:at('2027-01-02T00:00:00Z')});assert.equal(m3.used('agent_credits'),0);
 const pro=C.createMeter({billing:{getPlan:()=>({id:'pro',name:'Pro',monthly:{agent_credits:500}})}});
 assert.equal(pro.estimate('lead_question').text,'1 credit \u00b7 500 of 500 left this month');
 const unl=C.createMeter({billing:{getPlan:()=>({id:'x',name:'X',monthly:{}})}});
 assert.equal(unl.estimate('lead_question').text,'1 credit');
});
test('unknown cost kinds are rejected; existing actions are unchanged',()=>{
 const m=C.createMeter();assert.throws(()=>m.estimate('login'));assert.throws(()=>m.charge('x'));
 m.record('view_dossier');assert.equal(m.used('view_dossier'),1);
});
