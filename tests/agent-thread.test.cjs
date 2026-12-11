const {test}=require('node:test');
const assert=require('node:assert/strict');

const TH=require('../lib/agent-thread.js');
test('thread persists across lead switches and records which lead each turn was about',()=>{
 const mem=TH.memoryStorage();
 let s=TH.createStore({storage:mem});
 const t=s.create('stl');
 s.addTurn(t.id,{role:'user',text:'Why now?',scope:'lead',lead:'A1',label:'2001 CHEROKEE ST',viewing:'A1'});
 s.addTurn(t.id,{role:'agent',text:'Because...',scope:'lead',lead:'A1',label:'2001 CHEROKEE ST',viewing:'A1',kind:'template',cost:0});
 s.addTurn(t.id,{role:'user',text:'And this one?',scope:'lead',lead:'B2',label:'9 ELM ST',viewing:'B2'});
 s.addTurn(t.id,{role:'user',text:'Compare',scope:'thread',leads:['A1','B2'],viewing:'B2'});
 const s2=TH.createStore({storage:mem});                       // reload
 const got=s2.current('stl');
 assert.equal(got.id,t.id);assert.equal(got.turns.length,4);
 assert.deepEqual(got.turns.map(x=>x.lead||null),['A1','A1','B2',null]);
 assert.deepEqual(s2.leadsIn(t.id).map(x=>x.tag),['A1','B2']);   // most recent turn first
 assert.equal(got.title,'Why now?');
});
test('a link with an unknown thread id starts that thread; other markets are never mixed',()=>{
 const s=TH.createStore();
 const a=s.ensure('stl','k3x9q2');assert.equal(a.id,'k3x9q2');assert.equal(a.fromLink,true);assert.equal(a.turns.length,0);
 const b=s.ensure('sf','k3x9q2');assert.notEqual(b.id,'k3x9q2');assert.equal(b.market,'sf');
 assert.equal(s.current('stl').id,'k3x9q2');
});
test('caps keep storage small; a full or broken storage does not throw',()=>{
 const s=TH.createStore({storage:{getItem:()=>null,setItem:()=>{throw new Error('quota')}}});
 const t=s.create('sf');for(let i=0;i<TH.MAX_TURNS+10;i++)s.addTurn(t.id,{role:'user',text:'q'+i,scope:'dataset'});
 assert.equal(s.get(t.id).turns.length,TH.MAX_TURNS);
 const m=TH.createStore();for(let i=0;i<TH.MAX_THREADS+5;i++){const x=m.create('sf');m.addTurn(x.id,{role:'user',text:'x',scope:'dataset'})}
 assert.ok(m.list('sf').length<=TH.MAX_THREADS+1);   // +1: a market's current thread is never evicted
 assert.doesNotThrow(()=>TH.createStore({storage:{getItem:()=>'{not json',setItem(){}}}));
});
