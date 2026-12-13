// One metro template for every market: metro-template.js, parameterized only by metro name + data path.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const root=path.join(__dirname,'..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ctx={window:{},document:{},fetch:()=>{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'metro-template.js'),'utf8'),ctx);const T=ctx.window.SFDMetro;
test('no separate OC/SoCal workspace, research page or raw status headings remain',()=>{
  assert.ok(!fs.existsSync(path.join(root,'pilot/index.html')));
  for(const s of ['research=1','Separate code-only research','Documented tax-default notices','current balance unverified','Orange County & Southern California','pilotStart','pilotMore','OC_RESEARCH'])assert.ok(!html.includes(s),s);
  assert.match(html,/location\.replace\('\/\?m=orangeco_ca'/);
});
test('Leads renders through the shared template with only name + data path as metro inputs',()=>{
  assert.match(html,/SFDMetro\.render\(\{name:MK\.name\+', '\+MK\.st,dataPath:`\$\{DATA_ROOT\}\/\$\{mk\}\/`/);
  assert.match(html,/<h3>Signals<\/h3>\$\{SFDMetro\.signalsSection\(l\)\}/);
});
test('Signals section uses human labels with amounts and dates, never raw keys',()=>{
  const l={why:['absentee','on the 2026A county tax sale list'],signals:{taxsale:[{sig:'taxsale',weight:45,label:'on the 2026A county tax sale list',min_bid:14114,item:196}],code:[{sig:'code',weight:25,label:'open LADBS code case (City of LA)',case:'1019167',opened:'2024-09-05T00:00:00.000'}]}};
  const h=T.signalsSection(l);
  assert.match(h,/on the 2026A county tax sale list<\/b> <span class="mut">\$14,114 minimum bid/);assert.match(h,/case 1019167 · dated 2024-09-05/);
  for(const k of ['taxsale','min_bid','sig','weight','item'])assert.ok(!new RegExp('>'+k+'<').test(h),k);
  assert.equal(T.severity(l,'on the 2026A county tax sale list'),'hot');assert.equal(T.severity(l,'absentee'),'tag');
});
test('every registered market loads the same template (no per-metro page files)',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(root,'data/markets.json'),'utf8'));assert.ok(Object.keys(m).length>=50);
  const pages=fs.readdirSync(root).filter(f=>/\.html$/.test(f));assert.deepEqual(pages.sort(),['index.html','offline.html']);
});
test('central label map: raw status tokens never reach users',()=>{
  assert.equal(T.human('not_run'),'Not checked yet');assert.equal(T.human('tag_only'),'');assert.equal(T.human('some_new_status'),'Some new status');
  for(const x of [undefined,null,'undefined','NaN',''])assert.equal(T.human(x),'');
  const h=T.chips({why:['not_run','on the 2026A county tax sale list'],signals:{}});assert.ok(!/not_run|_/.test(h.replace(/class="[^"]*"/g,'')),h);
  // user-facing literal text in the app shell and template has no snake_case status token
  const shown=(html+fs.readFileSync(path.join(root,'metro-template.js'),'utf8')).match(/>[^<>{}]*</g)||[];
  for(const t of shown)assert.ok(!/\b(not_run|tag_only|research_only|TODO)\b/.test(t),t);
});
test('UI v2: dark default + light toggle, severity chips, score badge, write-up first, sort, List|Map',()=>{
  assert.match(html,/dataset\.theme=t==="light"\?"light":"dark"/);assert.match(html,/id="sfd-theme"/);assert.match(html,/href="\/ui\.css"/);
  const l={score:125,addr:'1 MAIN ST',owner:'A B',why:['absentee','on the 2026A county tax sale list','open LADBS code case'],signals:{taxsale:[{weight:45,label:'on the 2026A county tax sale list',min_bid:14114}],code:[{weight:25,label:'open LADBS code case',case:'9'}]}};
  const c=T.cardHtml(l,'new','');
  assert.ok(c.indexOf('mt-write')<c.indexOf('1 MAIN ST'),'write-up comes first');
  assert.match(c,/mt-score sev-hot/);assert.match(c,/\$14,114 minimum bid/);
  assert.ok(c.indexOf('sev-hot">on the 2026A')<c.indexOf('sev-tag">absentee'),'strongest chip first');
  assert.equal(T.topSeverity({why:['absentee'],signals:{}}),'tag');
  const src=fs.readFileSync(path.join(root,'metro-template.js'),'utf8');assert.match(src,/id="mt-sort"/);assert.match(src,/>List<\/button>/);
  assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/VERSION = 'v5-ui-redesign-\d+'/);
});
test('no auth, tokens or credentials introduced by the redesign',()=>{
  for(const f of ['index.html','metro-template.js','ui.css'])assert.ok(!/password|login|api[_-]?key|bearer|authorization/i.test(fs.readFileSync(path.join(root,f),'utf8')),f);
});

test('pages declare an icon so browsers never request /favicon.ico (404 in the console)', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['index.html', 'offline.html']) {
    assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /<link rel="icon"[^>]+icon-192\.png/, f);
  }
});

test('map is its own stacking context so Leaflet panes never cover the sticky header or bottom nav', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui.css'), 'utf8');
  assert.match(css, /\.mt-map\{[^}]*isolation:isolate/);
});

test('a market with no listed leads shows a short notice, no empty list, map or filters, and no raw status', () => {
  const el = {innerHTML: '', querySelector: () => null, querySelectorAll: () => []};
  const meta = {count: 4870, hot: 0, as_of: '2026-12-11', stale_reason: 'source guard tripped: HTTP Error 403: Forbidden'};
  const out = T.render({name: 'Riverside, CA', dataPath: 'data/riversid_ca/', meta, rows: [], sigs: ['all'], el, open() {}});
  assert.equal(out.length, 0);
  assert.match(el.innerHTML, /Riverside records aren\u2019t available yet/);
  assert.match(el.innerHTML, /Check back soon/);
  for (const bad of ['mt-filters', 'mt-map', 'mt-grid', 'No leads match', 'failed_sources', 'stale', '403', 'guard', '4,870']) assert.ok(!el.innerHTML.includes(bad), bad);
  // a market with leads still renders the list
  const el2 = {innerHTML: '', querySelector: () => ({onchange: null, oninput: null}), querySelectorAll: () => []};
  T.render({name: 'San Diego, CA', dataPath: 'data/sandiego_ca/', meta: {count: 7982, hot: 75}, rows: [{tag: '1', addr: '1 A ST', owner: 'X', score: 50, why: ['absentee'], signals: {}}], sigs: ['all'], el: el2, open() {}});
  assert.match(el2.innerHTML, /mt-grid/);
  assert.ok(!el2.innerHTML.includes('mt-unavailable'));
});
test('score ties at the published cap of 100 break on score_raw first, then address (Analyst spec test 12)', () => {
  const m = html.match(/const compareLeads=([^;]*);/);
  assert.ok(m, 'compareLeads present');
  const cmp = vm.runInNewContext('(' + m[1] + ')', {SFDMetro: T});
  const rows = [{addr: '1 A ST', score: 100, score_raw: 105}, {addr: '2 B ST', score: 100, score_raw: 200}, {addr: '3 C ST', score: 99}, {addr: '0 Z ST', score: 100, score_raw: 105}, {addr: '4 D ST', score: 200}];
  assert.deepEqual(rows.slice().sort(cmp).map(l => l.addr), ['2 B ST', '4 D ST', '0 Z ST', '1 A ST', '3 C ST']);  // raw 200 twice (2 B by address; 4 D is an inbound seller lead scored 200 with no score_raw), raw 105 by address, then 99
  assert.equal(T.rawScore({score: 100, score_raw: 200}), 200); assert.equal(T.rawScore({score: 80}), 80);
  assert.ok(!/b\.score\s*-\s*a\.score/.test(fs.readFileSync(path.join(root, 'metro-template.js'), 'utf8') + html), 'no sort left on the clamped score alone');
});

test('lead order matches the pipeline: raw score, families, newest signal date, address; value is not a step',()=>{
  const L=(addr,o)=>Object.assign({addr:addr,score:60},o);
  const rows=[L('9 Z ST',{value:9e6}),L('1 A ST',{nfam:1,last_sig:'2026-01-01'}),L('2 B ST',{nfam:2}),L('3 C ST',{nfam:1,last_sig:'2026-11-01'}),L('4 D ST',{nfam:1,last_sig:'2026-11-01'}),L('5 E ST',{score:100,score_raw:145}),L('6 F ST',{score:100,score_raw:130})];
  assert.deepEqual(rows.slice().sort(T.tieOrder).map(l=>l.addr),['5 E ST','6 F ST','2 B ST','3 C ST','4 D ST','1 A ST','9 Z ST']);
});
test('Leads tab sorts with the template tie order (no address-only or score-only comparator left)',()=>{
  assert.match(html,/const compareLeads=SFDMetro\.tieOrder/);assert.match(html,/\.sort\(SFDMetro\.tieOrder\)\.slice\(0,25\)/);assert.ok(!/SFDMetro\.rawScore\(b\)-SFDMetro\.rawScore\(a\)/.test(html));
});
