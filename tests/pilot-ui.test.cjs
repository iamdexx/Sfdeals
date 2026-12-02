const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8').split('<script>')[1].split('</script>')[0]
 .replace(/loadMarkets\(\)\.then\(load\)\.catch\([^\n]+\);/,'');
function app(pilot,fail=false){
 const elements=new Map(), requests=[], values={sfdeals_market:'stl',sfdeals_stl:'{"crm":{"main":{"notes":"untouched"}},"buyers":[],"calc":{}}'};
 function element(selector){if(!elements.has(selector))elements.set(selector,{innerHTML:'',textContent:'',value:'',appendChild(){},prepend(){},classList:{toggle(){}}});return elements.get(selector)}
 const storage=new Proxy({getItem:k=>values[k]??null,setItem:(k,v)=>{values[k]=String(v)}},{get:(o,k)=>k in o?o[k]:values[k],set:(_,k,v)=>{values[k]=String(v);return true}});
 const context=vm.createContext({URLSearchParams,Date,Map,Set,Proxy,JSON,String,Number,Math,Object,Array,console,encodeURIComponent,
  location:{search:pilot?'?pilot=oc':'',hash:''},localStorage:storage,navigator:{},window:{scrollTo(){}},
  document:{querySelector:element,querySelectorAll:()=>[],createElement:()=>element('created')},
  fetch:async url=>{requests.push(url);const file=path.join(root,url.split('?')[0]);if(fail||!fs.existsSync(file))return {ok:false,json:async()=>{throw Error('not found')}};return {ok:true,json:async()=>JSON.parse(fs.readFileSync(file))}}
 });
 vm.runInContext(source,context);
 return {context,requests,values,elements};
}
test('pilot loads only five pilot markets and defaults to Orange despite main market storage',async()=>{
 const a=app(true);await vm.runInContext('loadMarkets().then(load)',a.context);
 assert.equal(vm.runInContext('mk',a.context),'orange');
 assert.equal(vm.runInContext('Object.keys(MARKETS).length',a.context),5);
 assert.ok(a.requests.every(x=>x.startsWith('data/pilot/')));
 assert.match(a.elements.get('#main').innerHTML,/Five-county coverage/);
 assert.ok(a.values.ocpilot_orange);
 assert.equal(JSON.parse(a.values.sfdeals_stl).crm.main.notes,'untouched');
 vm.runInContext("STORAGE.webhook_url='https://example.invalid';",a.context);
 assert.equal(a.values.ocpilot_webhook_url,'https://example.invalid');assert.equal(a.values.webhook_url,undefined);
 for(const view of ['today','leads','calc','buyers','more'])vm.runInContext(`go('${view}')`,a.context);
 assert.match(a.elements.get('#main').innerHTML,/No California contract template/);
 assert.doesNotMatch(a.elements.get('#main').innerHTML,/purchase-agreement-mo/);
});
test('main app keeps its market and storage',async()=>{
 const a=app(false);await vm.runInContext('loadMarkets()',a.context);
 assert.equal(vm.runInContext('mk',a.context),'stl');
 assert.ok(a.requests[0].startsWith('data/markets.json'));
 assert.equal(a.values.ocpilot_orange,undefined);
});
test('pilot configuration failure does not fall back to Sioux Falls',async()=>{
 const a=app(true,true);await assert.rejects(vm.runInContext('loadMarkets()',a.context));
 assert.equal(vm.runInContext('Object.keys(MARKETS).length',a.context),0);
});
test('pilot record detail preserves unknown ownership and source provenance',async()=>{
 const a=app(true);await vm.runInContext('loadMarkets().then(load)',a.context);
 vm.runInContext(`leads=[{tag:'06059-CASE-COD1',apn:'1234567',addr:'12 MAIN ST APT 2',owner:'',mail:'',mail_city:'',mail_state:'',mail_zip:'',county:'Orange County',muni:'Anaheim',units:null,value:null,score:0,why:['research only'],signals:{code:[{label:'Anaheim case: Review',case:'COD-1',link:'https://example.invalid',date:'2026-12-01'}]},source_url:'https://example.invalid',retrieved_at:'2026-12-02T00:00:00Z'}];lead('06059-CASE-COD1')`,a.context);
 const html=a.elements.get('#main').innerHTML;
 assert.match(html,/Owner unavailable/);assert.match(html,/units unknown/);assert.match(html,/Source and verification/);assert.match(html,/COD-1/);
 assert.doesNotMatch(html,/Step 1 of 6/);
 vm.runInContext("crm('06059-CASE-COD1').notes='pilot note';save()",a.context);
 assert.match(a.values.ocpilot_orange,/pilot note/);assert.equal(JSON.parse(a.values.sfdeals_stl).crm.main.notes,'untouched');
});
