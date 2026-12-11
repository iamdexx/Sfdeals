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
  var st = {mode: 'list', q: '', sig: 'all'}, libP = null, geoP = null, map = null;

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
  function chips(l) { return (l.why || []).map(function (w) { var h = human(w); return h ? '<span class="tag sev-' + severity(l, w) + '">' + esc(h) + '</span>' : ''; }).join(''); }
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
  function render(c) {
    var q = st.q.toLowerCase();
    var match = function (l, s) { return s === 'all' || (l.why || []).some(function (w) { return w.indexOf(s) >= 0; }); };
    var qm = c.rows.filter(function (l) { return !q || (l.addr || '').toLowerCase().indexOf(q) >= 0 || (l.owner || '').toLowerCase().indexOf(q) >= 0 || String(l.zip || '').indexOf(q) === 0; });
    var list = qm.filter(function (l) { return match(l, st.sig); });
    var m = c.meta || {}, count = m.count != null ? m.count : c.rows.length, hot = m.hot != null ? m.hot : c.rows.filter(function (l) { return (l.why || []).some(function (w) { return WEAK.indexOf(w) < 0; }); }).length;
    var sigs = (c.sigs || ['all']).map(function (s) { return {s: s, n: qm.filter(function (l) { return match(l, s); }).length}; }).filter(function (x) { return x.n || x.s === 'all' || x.s === st.sig; });
    var focus = document.activeElement && document.activeElement.id === 'mt-q' ? document.activeElement.selectionStart : null;
    c.el.innerHTML =
      '<section class="mt-hero" data-data-path="' + esc(c.dataPath) + '"><h2>' + esc(c.name) + '</h2><div class="mt-kpis"><div><b>' + Number(count).toLocaleString() + '</b><span>leads</span></div><div class="hot"><b>' + Number(hot).toLocaleString() + '</b><span>hot leads</span></div></div>' + (m.as_of ? '<div class="mut">Data as of ' + esc(m.as_of) + '</div>' : '') + '</section>' +
      '<div class="mt-filters"><div class="mt-frow"><input id="mt-q" type="search" placeholder="Search address, owner, ZIP" aria-label="Search leads" value="' + esc(st.q) + '"><div class="mt-seg" role="group" aria-label="View"><button type="button" data-mode="list" aria-pressed="' + (st.mode === 'list') + '">Table</button><button type="button" data-mode="map" aria-pressed="' + (st.mode === 'map') + '">Map</button></div></div>' +
      '<div class="mt-chips" role="group" aria-label="Signal filter">' + sigs.map(function (x) { return '<button type="button" class="mt-chip" data-sig="' + esc(x.s) + '" aria-pressed="' + (x.s === st.sig) + '">' + esc(x.s === 'all' ? 'All' : human(x.s)) + ' <b>' + x.n.toLocaleString() + '</b></button>'; }).join('') + '</div>' +
      '<div class="mt-frow2"><span class="mut">' + list.length.toLocaleString() + ' shown</span>' + (c.extra || '') + '</div></div>' +
      (st.mode === 'map'
        ? '<div class="mt-map" id="mt-map" role="region" aria-label="Map of leads"></div><div class="mut" id="mt-mapnote"></div><div id="mt-zip"></div>'
        : '<table class="mt-table"><thead><tr><th>Address</th><th>Owner</th><th>Signals</th><th>Score</th></tr></thead><tbody>' + list.slice(0, 300).map(row).join('') + '</tbody></table>' + (list.length > 300 ? '<div class="mut">Showing 300. Narrow the search or pick a signal.</div>' : '') + (list.length ? '' : '<div class="card mut">No leads match.</div>'));
    function row(l) { var s = c.statusOf ? c.statusOf(l.tag) : ''; return '<tr class="mt-row" tabindex="0" data-tag="' + esc(l.tag) + '"><td><b class="addr">' + esc(l.addr) + '</b>' + (l.zip ? '<div class="mut">' + esc(l.zip) + '</div>' : '') + '</td><td>' + esc(l.owner || '') + (s && s !== 'new' ? ' <span class="status st-' + esc(s) + '">' + esc(s) + '</span>' : '') + '</td><td>' + chips(l) + '</td><td class="score">' + esc(l.score) + '</td></tr>'; }
    var el = c.el;
    var inp = el.querySelector('#mt-q');
    inp.oninput = function () { st.q = this.value; render(c); };
    if (focus !== null) { inp.focus(); inp.setSelectionRange(focus, focus); }
    el.querySelectorAll('.mt-seg button').forEach(function (b) { b.onclick = function () { st.mode = b.getAttribute('data-mode'); render(c); }; });
    el.querySelectorAll('.mt-chip').forEach(function (b) { b.onclick = function () { st.sig = b.getAttribute('data-sig'); render(c); }; });
    el.onclick = function (e) { var r = e.target.closest && e.target.closest('.mt-row'); if (r && !e.target.closest('a,button')) c.open(r.getAttribute('data-tag')); };
    el.onkeydown = function (e) { var r = e.target.closest && e.target.closest('.mt-row'); if (r && e.key === 'Enter') c.open(r.getAttribute('data-tag')); };
    if (st.mode === 'map') drawMap(el.querySelector('#mt-map'), list, {onZip: function (b) {
      var z = el.querySelector('#mt-zip'); if (!z) return;
      z.innerHTML = '<div class="card"><b>ZIP ' + esc(b.zip) + ' \u00b7 ' + b.leads.length + ' lead' + (b.leads.length > 1 ? 's' : '') + '</b><table class="mt-table"><tbody>' + b.leads.slice(0, 50).map(row).join('') + '</tbody></table></div>';
      z.scrollIntoView({behavior: 'smooth', block: 'start'});
    }});
    if (c.onChange) c.onChange(list);
    return list;
  }
  function reset() { st = {mode: 'list', q: '', sig: 'all'}; }
  window.SFDMetro = {human: human, LABELS: LABELS, render: render, signalsSection: signalsSection, chips: chips, severity: severity, detail: detail, reset: reset, state: function () { return st; }};
})();
