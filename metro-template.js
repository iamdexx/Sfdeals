/* SF Deals: the ONE metro template. Every market in data/markets.json (and any market metros.py adds later) renders its
 * Leads page through SFDMetro.render(). Parameterized only by the metro name and its data path (data/<market>/); there is no
 * per-metro page code. Layout: hero (lead count + hot count), one filterable lead table, one map view (OpenStreetMap tiles
 * with attribution, US Census ZIP centroids in geo/zip-centroids.json, no API key), and signal details grouped under one
 * Signals section using each record's human label (never raw field keys). */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); };
  var money = function (n) { return '$' + Math.round(Number(n) || 0).toLocaleString('en-US'); };
  var WEAK = ['absentee', 'out of state', 'investor owned'];
  // Central label map: every status / internal key shown to a user goes through human(). Unknown snake_case keys become
  // a title-cased phrase, never the raw key; empty or internal-only values are hidden ('').
  var LABELS = {not_run: 'Not checked yet', ok: 'Up to date', stale: 'Out of date', unavailable: 'Unavailable', partial: 'Partly updated', failed: 'Update failed', tag_only: '', optional: '', unverified: 'Not verified', research_only: ''};
  function human(s) {
    s = String(s == null ? '' : s).trim();
    if (!s || s === 'undefined' || s === 'null' || s === 'NaN') return '';
    if (Object.prototype.hasOwnProperty.call(LABELS, s)) return LABELS[s];
    if (/_/.test(s) && !/\s/.test(s)) { var t = s.replace(/_+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); }
    return s;
  }
  var st = {mode: 'list', q: '', sig: 'all', sort: 'score'}, libP = null, geoP = null, map = null;

  // ---- signal metadata -> human text (labels come from the pipeline's own "label" field) ----
  function entries(l) { var out = []; Object.keys(l.signals || {}).forEach(function (k) { [].concat(l.signals[k]).forEach(function (e) { if (e && typeof e === 'object') out.push(e); }); }); return out; }
  function dateOf(e) {
    var ks = ['since', 'date', 'sale_date', 'opened', 'mailed', 'year', 'as_of'];
    for (var i = 0; i < ks.length; i++) { var v = e[ks[i]]; if (v == null || v === '' || v === 0) continue;
      if (typeof v === 'number' && v > 1e11) v = new Date(v).toISOString().slice(0, 10);
      return (ks[i] === 'since' || ks[i] === 'year' ? 'since ' : 'dated ') + String(v).slice(0, 10); }
    return '';
  }
  function detail(e) {
    var a = [['owed', ' owed'], ['amount', ' owed'], ['min_bid', ' minimum bid'], ['judgment', ' judgment'], ['unpd', ' unpaid fees']].filter(function (x) { return Number(e[x[0]]) > 0; })[0];
    return [a ? money(e[a[0]]) + a[1] : '', e.case ? 'case ' + e.case : '', dateOf(e)].filter(Boolean).join(' · ');
  }
  function severity(l, w) {
    if (WEAK.indexOf(w) >= 0) return 'tag';
    var e = entries(l).filter(function (x) { return x.label === w; })[0];
    if (e && e.tag_only) return 'tag';
    if (e && typeof e.weight === 'number') return e.weight >= 40 ? 'hot' : e.weight >= 30 ? 'strong' : e.weight >= 15 ? 'med' : 'tag';
    return /sheriff|bank|condemned|land tax|trustee|tax sale|pre-foreclosure|foreclos/i.test(w) ? 'hot' : /tax|vacant|secure|fire/i.test(w) ? 'strong' : /citation|violation|code|abatement|complaint|permit|structural|evict|lien/i.test(w) ? 'med' : 'tag';
  }
  function chips(l) { return chipsHtml(l); }
  // Write-up hero (deterministic template from the lead row only; no LLM, nothing invented): why this owner might sell.
  var ORDER = {hot: 0, strong: 1, med: 2, tag: 3}, WORD = {hot: 'Hot', strong: 'Strong', med: 'Medium', tag: 'Tag only'};
  function sevChips(l) { return (l.why || []).map(function (w, i) { return {label: human(w), raw: w, level: severity(l, w), i: i}; }).filter(function (c) { return c.label; }).sort(function (a, b) { return ORDER[a.level] - ORDER[b.level] || a.i - b.i; }); }
  function topSeverity(l) { var c = sevChips(l); return c.length ? c[0].level : 'tag'; }
  function writeup(l) {
    var why = l.why || [], ents = entries(l);
    var who = why.indexOf('out of state') >= 0 ? 'Absentee owner mailing out of state' + (l.mail_state ? ' (' + l.mail_state + ')' : '') : why.indexOf('absentee') >= 0 ? 'Absentee owner' : 'Owner-occupied or unknown occupancy';
    var strong = sevChips(l).filter(function (c) { return c.level !== 'tag'; });
    var parts = strong.slice(0, 3).map(function (c) { var e = ents.filter(function (x) { return x.label === c.raw; })[0], d = e ? detail(e) : ''; return c.label + (d ? ' (' + d + ')' : ''); });
    return who + '. ' + (parts.length ? strong.length + ' distress signal' + (strong.length > 1 ? 's' : '') + ': ' + parts.join('; ') + '.' : 'No distress filing beyond the ownership pattern.');
  }
  function heroHtml(l) { return '<section class="mt-write" aria-label="Write-up"><div class="mt-wl">Write-up <span class="mt-prov">Template</span></div><p>' + esc(writeup(l)) + '</p><div class="mut" style="font-size:12.5px">Public records can be paid or closed after publication; verify current status before outreach.</div></section>'; }
  function badge(l) { var t = topSeverity(l); return '<div class="mt-score sev-' + t + '" aria-label="Score ' + esc(l.score) + ', ' + WORD[t] + '">' + esc(l.score) + '<small>' + WORD[t] + '</small></div>'; }
  function chipsHtml(l) { return sevChips(l).map(function (c) { return '<span class="tag sev-' + c.level + '">' + esc(c.label) + '</span>'; }).join(''); }
  // One lead card: write-up first, then address / owner / score badge and severity chips. Used by the list, the map sheet and Today.
  function cardHtml(l, status, next) {
    var own = (l.owner || '') + (l.mail && l.mail !== l.addr ? ' \u00b7 mails to ' + (l.mail_city || l.mail) : '') + (l.zip ? ' \u00b7 ' + l.zip : '');
    return '<div class="card mt-row" role="link" tabindex="0" data-tag="' + esc(l.tag) + '">' + heroHtml(l).replace('<div class="mut" style="font-size:12.5px">Public records can be paid or closed after publication; verify current status before outreach.</div>', '') +
      '<div class="mt-body"><div class="mt-head"><div style="min-width:0"><div class="addr">' + esc(l.addr) + '</div><div class="mut">' + esc(own) + '</div></div>' + badge(l) + '</div><div>' + chipsHtml(l) +
      (status && status !== 'new' ? ' <span class="status st-' + esc(status) + '">' + esc(status) + '</span>' : '') + (next ? ' <span class="mut">next ' + esc(next) + '</span>' : '') + '</div></div></div>';
  }
  // One Signals section for a lead: every labelled record with its amount / case / date.
  function signalsSection(l) {
    var rows = entries(l).filter(function (e) { return human(e.label); }).map(function (e) {
      var d = detail(e); return '<li><b>' + esc(human(e.label)) + '</b>' + (d ? ' <span class="mut">' + esc(d) + '</span>' : '') + (e.link ? ' · <a href="' + esc(e.link) + '" target="_blank" rel="noopener">source record</a>' : '') + '</li>';
    });
    return rows.length ? '<ul class="mt-sigs">' + rows.join('') + '</ul>' : '';
  }

  // ---- map (lazy: Leaflet is vendored and loads only when the map opens) ----
  function lib() {
    if (window.L) return Promise.resolve(window.L);
    return libP || (libP = new Promise(function (ok, bad) {
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js'; s.onload = function () { ok(window.L); }; s.onerror = bad; document.head.appendChild(s);
    }));
  }
  function geo() { return geoP || (geoP = fetch('/geo/zip-centroids.json').then(function (r) { return r.json(); }).then(function (j) { return j.zips || {}; })); }
  function drawMap(el, list, o) {
    if (!list.some(function (l) { return l.zip; })) { el.outerHTML = '<div class="card mut" id="mt-map-empty">This metro\u2019s lead data has no ZIP codes yet, so leads can\u2019t be placed on the map. The table above lists them all.</div>'; return; }
    Promise.all([lib(), geo()]).then(function (r) {
      var L = r[0], zips = r[1], g = {}, off = 0, R = {hot: 0, strong: 1, med: 2, tag: 3};
      list.forEach(function (l) { var z = String(l.zip || '').slice(0, 5), p = zips[z]; if (!p) { off++; return; }
        var b = g[z] || (g[z] = {zip: z, at: p, leads: [], sev: 'tag'}); b.leads.push(l);
        (l.why || []).forEach(function (w) { var s = severity(l, w); if (R[s] < R[b.sev]) b.sev = s; }); });
      if (!document.body.contains(el)) return;
      if (map) { map.remove(); map = null; }
      map = L.map(el);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors \u00b7 ZIP centroids: US Census'}).addTo(map);
      var pts = [];
      Object.keys(g).forEach(function (k) { var b = g[k], n = b.leads.length, d = Math.round(Math.min(54, 24 + Math.sqrt(n) * 4));
        L.marker(b.at, {icon: L.divIcon({className: 'mt-zip sev-' + b.sev, html: String(n), iconSize: [d, d]}), title: 'ZIP ' + b.zip + ': ' + n + ' leads'})
          .on('click', function () { o.onZip(b); }).addTo(map); pts.push(b.at); });
      if (pts.length) map.fitBounds(pts, {padding: [24, 24], maxZoom: 13});
      var note = document.getElementById('mt-mapnote');
      if (note) note.textContent = Object.keys(g).length + ' ZIP areas \u00b7 bubbles show lead counts at ZIP centroids (not parcels)' + (off ? ' \u00b7 ' + off + ' leads without a mapped ZIP are in the table' : '');
    }).catch(function () { if (document.body.contains(el)) el.outerHTML = '<div class="card mut">The map could not load (offline?). The table still works.</div>'; });
  }

  /* render(ctx): ctx = {name, dataPath, meta, rows, sigs, el, open(tag), statusOf(tag), extra(html), onChange(st)}
   * name + dataPath identify the metro; meta/rows are what dataPath/leads.json holds. */
  // the published score is clamped to 100; score_raw (only on leads that were above 100) keeps the real order. Ties on the shown score break on it first.
  function rawScore(l) { return l.score_raw != null ? l.score_raw : l.score; }
  // Same order as the pipeline (sfdeals/metro/rank.py rank_key): raw score, then independent signal families (nfam), then newest signal (last_sig; undated last), then address. Value is not a step.
  // rank.py compares the full signal timestamp (_last, epoch ms), but publishes last_sig as the date only (YYYY-MM-DD), so same-day leads
  // can be ordered by time of day in a way the published fields cannot reproduce. leads.json is written in pipeline order, so when raw score,
  // nfam and last_sig all tie, leads from the published file keep their published position (setPublishedOrder); anything else falls to address.
  var pubPos = null;
  function setPublishedOrder(rows) {
    pubPos = new Map();
    (rows || []).forEach(function (l, i) { if (l && l.tag != null && !pubPos.has(String(l.tag))) pubPos.set(String(l.tag), i); });
  }
  function cmpStr(x, y) { return x < y ? -1 : x > y ? 1 : 0; }  // code-point order, like Python string comparison
  function tieOrder(a, b) {
    var d = rawScore(b) - rawScore(a) || (b.nfam || 0) - (a.nfam || 0) || cmpStr(String(b.last_sig || ''), String(a.last_sig || ''));
    if (d) return d;
    if (pubPos && a.tag != null && b.tag != null) {
      var ia = pubPos.get(String(a.tag)), ib = pubPos.get(String(b.tag));
      if (ia !== undefined && ib !== undefined) return ia - ib;
    }
    return cmpStr(String(a.addr || ''), String(b.addr || ''));
  }
  function render(c) {
    var q = st.q.toLowerCase();
    var match = function (l, s) { return s === 'all' || (l.why || []).some(function (w) { return w.indexOf(s) >= 0; }); };
    var qm = c.rows.filter(function (l) { return !q || (l.addr || '').toLowerCase().indexOf(q) >= 0 || (l.owner || '').toLowerCase().indexOf(q) >= 0 || String(l.zip || '').indexOf(q) === 0; });
    var list = qm.filter(function (l) { return match(l, st.sig); });
    var strongN = function (l) { return sevChips(l).filter(function (c) { return c.level !== 'tag'; }).length; };
    if (st.sort === 'signals') list = list.slice().sort(function (a, b) { return strongN(b) - strongN(a) || tieOrder(a, b); });
    else if (st.sort === 'value') list = list.slice().sort(function (a, b) { return (b.value || 0) - (a.value || 0) || tieOrder(a, b); });
    var m = c.meta || {}, count = m.count != null ? m.count : c.rows.length, hot = m.hot != null ? m.hot : c.rows.filter(function (l) { return (l.why || []).some(function (w) { return WEAK.indexOf(w) < 0; }); }).length;
    var sigs = (c.sigs || ['all']).map(function (s) { return {s: s, n: qm.filter(function (l) { return match(l, s); }).length}; }).filter(function (x) { return x.n || x.s === 'all' || x.s === st.sig; });
    if (!c.rows || !c.rows.length) {
      // Market with no listed leads: one short notice instead of an empty list, map and filters. No status values or error text.
      var place = String(c.name || 'This market').replace(/,\s*[A-Z]{2}$/, '');
      c.el.innerHTML = '<section class="mt-hero" data-data-path="' + esc(c.dataPath) + '"><h2>' + esc(c.name) + '</h2></section>' +
        '<div class="card" id="mt-unavailable"><b>' + esc(place) + ' records aren\u2019t available yet</b><div class="mut">We\u2019re working on getting them. Check back soon.</div></div>';
      if (c.onChange) c.onChange([]);
      return [];
    }
    var focus = document.activeElement && document.activeElement.id === 'mt-q' ? document.activeElement.selectionStart : null;
    c.el.innerHTML =
      '<section class="mt-hero" data-data-path="' + esc(c.dataPath) + '"><h2>' + esc(c.name) + '</h2><div class="mt-kpis"><div><b>' + Number(count).toLocaleString() + '</b><span>leads</span></div><div class="hot"><b>' + Number(hot).toLocaleString() + '</b><span>hot leads</span></div></div>' + (m.as_of ? '<div class="mut">Data as of ' + esc(m.as_of) + '</div>' : '') + '</section>' +
      '<div class="mt-filters"><div class="mt-frow"><input id="mt-q" type="search" placeholder="Search address, owner, ZIP" aria-label="Search leads" value="' + esc(st.q) + '"><div class="mt-seg" role="group" aria-label="View"><button type="button" data-mode="list" aria-pressed="' + (st.mode === 'list') + '">List</button><button type="button" data-mode="map" aria-pressed="' + (st.mode === 'map') + '">Map</button></div></div>' +
      '<div class="mt-chips" role="group" aria-label="Signal filter">' + sigs.map(function (x) { return '<button type="button" class="mt-chip" data-sig="' + esc(x.s) + '" aria-pressed="' + (x.s === st.sig) + '">' + esc(x.s === 'all' ? 'All' : human(x.s)) + ' <b>' + x.n.toLocaleString() + '</b></button>'; }).join('') + '</div>' +
      '<div class="mt-frow2"><span class="mut">' + list.length.toLocaleString() + ' shown</span><select id="mt-sort" aria-label="Sort"><option value="score"' + (st.sort === 'score' ? ' selected' : '') + '>Sort: Score</option><option value="signals"' + (st.sort === 'signals' ? ' selected' : '') + '>Sort: Most signals</option>' + (c.rows.some(function (l) { return l.value; }) ? '<option value="value"' + (st.sort === 'value' ? ' selected' : '') + '>Sort: Assessed value</option>' : '') + '</select>' + (c.extra || '') + '</div></div>' +
      (st.mode === 'map'
        ? '<div class="mt-map" id="mt-map" role="region" aria-label="Map of leads"></div><div class="mut" id="mt-mapnote"></div><div id="mt-zip"></div>'
        : '<div class="mt-grid">' + list.slice(0, 300).map(row).join('') + '</div>' + (list.length > 300 ? '<div class="mut">Showing 300. Narrow the search or pick a signal.</div>' : '') + (list.length ? '' : '<div class="card mut">No leads match.</div>'));
    function row(l) { return cardHtml(l, c.statusOf ? c.statusOf(l.tag) : '', c.nextOf ? c.nextOf(l.tag) : ''); }
    var el = c.el;
    el.querySelector('#mt-sort').onchange = function () { st.sort = this.value; render(c); };
    var inp = el.querySelector('#mt-q');
    inp.oninput = function () { st.q = this.value; render(c); };
    if (focus !== null) { inp.focus(); inp.setSelectionRange(focus, focus); }
    el.querySelectorAll('.mt-seg button').forEach(function (b) { b.onclick = function () { st.mode = b.getAttribute('data-mode'); render(c); }; });
    el.querySelectorAll('.mt-chip').forEach(function (b) { b.onclick = function () { st.sig = b.getAttribute('data-sig'); render(c); }; });
    el.onclick = function (e) { var r = e.target.closest && e.target.closest('.mt-row'); if (r && !e.target.closest('a,button')) c.open(r.getAttribute('data-tag')); };
    el.onkeydown = function (e) { var r = e.target.closest && e.target.closest('.mt-row'); if (r && e.key === 'Enter') c.open(r.getAttribute('data-tag')); };
    if (st.mode === 'map') drawMap(el.querySelector('#mt-map'), list, {onZip: function (b) {
      var z = el.querySelector('#mt-zip'); if (!z) return;
      z.innerHTML = '<div class="mt-zipsheet"><b>ZIP ' + esc(b.zip) + ' \u00b7 ' + b.leads.length + ' lead' + (b.leads.length > 1 ? 's' : '') + '</b>' + b.leads.slice(0, 50).map(row).join('') + '</div>';
      z.scrollIntoView({behavior: 'smooth', block: 'start'});
    }});
    if (c.onChange) c.onChange(list);
    return list;
  }
  function reset() { st = {mode: 'list', q: '', sig: 'all', sort: 'score'}; }
  window.SFDMetro = {rawScore: rawScore, tieOrder: tieOrder, setPublishedOrder: setPublishedOrder, cardHtml: cardHtml, heroHtml: heroHtml, badge: badge, writeup: writeup, topSeverity: topSeverity, WORD: WORD, human: human, LABELS: LABELS, render: render, signalsSection: signalsSection, chips: chips, severity: severity, detail: detail, reset: reset, state: function () { return st; }};
})();
