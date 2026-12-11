/* SF Deals agent: template answers (used when no AI model is wired in). Spec: docs/agent-handoff-spec.md section 6.
 * Pure functions, no DOM, no network. Every answer restates values from the lead's dossier (data/<market>/dossiers/, built by
 * sfdeals/enrich) or, when the dossier is missing, from the lead row itself. Nothing is invented, nothing costs credits.
 * Answers use link markers [[lead:<tag>|<label>]] and [[list:<params>|<label>]] that agent-route.js turns into in-app links. */
(function (root) {
  'use strict';
  const WEAK = ['absentee', 'out of state', 'investor owned'];

  const money = n => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  // Same rule as docs/ai-enrichment.md and sfdeals/enrich/dossier.py shard(): sum of character codes mod 16, two hex digits.
  const shardOf = tag => ('0' + ([...String(tag)].reduce((a, c) => a + c.charCodeAt(0), 0) % 16).toString(16)).slice(-2);

  const LEAD_QUESTIONS = [
    {id: 'why', label: 'Why is this a lead?'},
    {id: 'now', label: 'Why now?'},
    {id: 'opener', label: 'What do I say first?'},
    {id: 'score', label: 'What makes up the score?'},
    {id: 'owner', label: 'Who owns it, and where do they get mail?'},
    {id: 'equity', label: 'How big are the claims next to the value?'},
    {id: 'records', label: 'What public records are on file?'},
    {id: 'verify', label: 'What should I check before reaching out?'},
    {id: 'estate', label: 'Is there a possible estate?', only: d => !!(d && d.possible_deceased_owner)}
  ];

  function leadQuestions(dossier) { return LEAD_QUESTIONS.filter(q => !q.only || q.only(dossier)).map(q => ({id: q.id, label: q.label})); }

  function datasetQuestions(ctx) {
    ctx = ctx || {};
    const out = [{id: 'top', label: 'Top 5 leads by score'}, {id: 'count', label: 'How many leads match my list filters?'}, {id: 'stack3', label: 'Leads with 3+ signals'}];
    (ctx.sigs || []).filter(s => s && s !== 'all' && !/signals$/.test(s)).slice(0, 3).forEach(s => out.push({id: 'sig:' + s, label: 'Show ' + s + ' leads'}));
    return out;
  }

  // Free text -> canned question id (or null). Keyword rules, most specific first.
  function match(text, scope, ctx) {
    const t = String(text || '').toLowerCase();
    if (scope === 'lead') {
      if (/\bscore\b|points|breakdown|\brank/.test(t)) return 'score';
      if (/why now|timing|how recent|latest|when\b|how long|urgent/.test(t)) return 'now';
      if (/opener|what (do|should) i say|script|first (call|line|words|contact)|reach out with|letter|\bsay\b/.test(t)) return 'opener';
      if (/\bowns?\b|owner|mail(ing)?\b|absentee|out of state/.test(t)) return 'owner';
      if (/equity|value|claim|\bowe|lien|worth|assessed/.test(t)) return 'equity';
      if (/estate|deceased|obit|passed away|probate|died/.test(t)) return 'estate';
      if (/\bcheck\b|verify|before (i |we )?(reach|call|contact|mail|write)|due diligence/.test(t)) return 'verify';
      if (/records?|filings?|signals?|on file|documents?|cases?/.test(t)) return 'records';
      if (/why|flag|interesting|distress|motivat|\blead\b|tell me about|summary|summari[sz]e/.test(t)) return 'why';
      return null;
    }
    const sig = ((ctx && ctx.sigs) || []).filter(s => s && s !== 'all' && !/signals$/.test(s)).find(s => t.includes(s.toLowerCase()));
    if (/3\+|three|stack|multiple signals|several signals|most signals/.test(t)) return 'stack3';
    if (/\btop\b|best|highest|biggest|hottest|rank/.test(t)) return 'top';
    if (sig) return 'sig:' + sig;
    if (/how many|count|number of|filters?|match/.test(t)) return 'count';
    return null;
  }

  // ---- facts: the dossier when there is one, else a minimal stand-in built from the lead row ----
  function factsFromRow(l) {
    const why = l.why || [];
    return {
      row: true, tag: String(l.tag),
      parcel: {situs: l.addr, county: l.county || null, units: l.units, year_built: l.year || null},
      owner: {name: (l.owner || '').trim() || null, entity: false, mailing: [l.mail, l.mail_city, l.mail_state].filter(Boolean).join(', ') || null,
              mail_state: l.mail_state || null, absentee: why.includes('absentee'), out_of_state: why.includes('out of state')},
      signals: [], flags: why, score: {total: l.score, breakdown: []}, equity: l.value ? {assessed_value: l.value} : null, possible_deceased_owner: null, narrative: null
    };
  }
  const NOTE_ROW = '\n\n(Full dossier not built for this market yet; this answer uses the lead row only.)';

  function bullets(arr) { return arr.map(x => '\u2022 ' + x).join('\n'); }

  function amountText(e) {
    const a = e.amounts || {};
    const k = ['owed', 'amount', 'min_bid', 'due', 'judgment'].find(x => a[x]);
    return k ? money(a[k]) + (k === 'min_bid' ? ' minimum bid' : k === 'judgment' ? ' judgment' : ' owed') : '';
  }

  const VERIFY = {
    tax_default: 'Check the county treasurer for the current balance. The amount in the record may have been paid since publication.',
    tax_sale: 'Check the tax sale status with the county; a parcel can be redeemed or sold after the list was published.',
    foreclosure: 'Confirm the sale date and status with the sheriff or trustee. Sales are postponed, cancelled or paid off.',
    code: 'Look up the city or county code record: open or closed, and what was cited.',
    condition: 'Look up the city or county record for the condition finding: open or closed.',
    abatement: 'Look up the abatement record for the current status.',
    vacancy: 'Confirm the property is still vacant (a drive-by or the city registry).',
    estate: 'Treat any possible estate as unconfirmed and check probate or title records before any contact.'
  };

  const ANSWERS = {
    why(d) { return d.narrative ? d.narrative.why_this_lead : 'Flags on this lead: ' + ((d.flags || []).join('; ') || 'none listed') + '. Score ' + d.score.total + '.'; },
    now(d) {
      if (d.narrative) return d.narrative.why_now;
      return 'Timing needs the full dossier. The lead row has flags (' + ((d.flags || []).join('; ') || 'none') + ') but not their dates.';
    },
    opener(d) { return d.narrative ? 'Suggested opener (template):\n' + d.narrative.opener : 'The opener needs the full dossier. Verify the owner and property use first.'; },
    score(d) {
      const b = (d.score && d.score.breakdown) || [];
      if (!b.length) return 'Score ' + (d.score && d.score.total) + '. The score parts are not in the lead row; they come with the full dossier.';
      const parts = b.map(p => (p.points >= 0 ? '+' : '') + p.points + ' ' + p.label);
      return 'Score ' + d.score.total + ' is made of:\n' + bullets(parts);
    },
    owner(d) {
      const o = d.owner || {}, lines = [];
      lines.push(o.name ? 'Owner: ' + o.name + (o.entity ? ' (an entity)' : '') + '.' : 'The county does not publish an owner name for this parcel.');
      lines.push(o.mailing ? 'Mailing address: ' + o.mailing + '.' : 'No separate mailing address in the record.');
      lines.push((o.absentee ? 'Absentee owner' : 'Not flagged absentee') + (o.out_of_state ? ', mailing out of state' + (o.mail_state ? ' (' + o.mail_state + ')' : '') : '') + '.');
      return lines.join('\n');
    },
    equity(d) {
      const e = d.equity;
      if (!e || !e.assessed_value) return 'No assessed value in the record, so claims cannot be compared with value.';
      let t = 'Assessed value ' + money(e.assessed_value) + ' (county assessed value, not market value).';
      if (e.last_sale_price) t += ' Last recorded sale price ' + money(e.last_sale_price) + '.';
      if (e.public_claims) t += ' Largest public claim on record ' + money(e.public_claims) + (e.claims_to_value ? ', about ' + Math.round(e.claims_to_value * 100) + '% of assessed value' : '') + '.';
      else t += ' No public claim amount in the record.';
      return t;
    },
    records(d) {
      const ev = (d.signals || []).filter(e => !e.tag_only);
      if (!ev.length) return d.row ? 'Flags on the lead row: ' + ((d.flags || []).join('; ') || 'none') + '. Individual records come with the full dossier.' : 'No dated public records in the dossier beyond ownership flags.';
      const lines = ev.slice(0, 8).map(e => {
        const dt = Object.values(e.dates || {}).filter(Boolean).sort().pop();
        return [e.label, amountText(e), e.ids && e.ids.case ? 'case ' + e.ids.case : '', dt ? 'dated ' + dt : ''].filter(Boolean).join(', ');
      });
      return plural(ev.length, 'record') + ' on file' + (ev.length > 8 ? ' (first 8 shown)' : '') + ':\n' + bullets(lines) + '\nSource links are on the lead card.';
    },
    verify(d) {
      const cats = new Set((d.categories || []).concat((d.signals || []).map(e => e.category)));
      const items = ['Confirm the current owner and title with the county recorder.', 'Records can be paid or closed since publication. Confirm each one with its source.'];
      Object.keys(VERIFY).forEach(c => { if (cats.has(c)) items.push(VERIFY[c]); });
      if (d.owner && d.owner.absentee) items.push('The mailing address differs from the property. Confirm where the owner actually lives.');
      if (d.possible_deceased_owner) items.push('Mail first, no calls, for a possible estate.');
      return 'Before reaching out:\n' + bullets(items);
    },
    estate(d) {
      const p = d.possible_deceased_owner;
      if (!p) return 'No obituary match is on file for this lead. That does not mean the owner is alive; it means nothing matched.';
      const bits = [p.obit_name, p.obit_city, p.died ? 'died ' + p.died : p.published ? 'published ' + p.published : ''].filter(Boolean).join(', ');
      return 'Unconfirmed possible estate: a ' + (p.confidence || 'possible') + '-confidence obituary match (' + bits + '). This is an unconfirmed possible estate, not a verified one.' +
        (p.match_basis ? '\nMatch basis: ' + p.match_basis + '.' : '') + (p.source ? '\nSource: ' + p.source + '.' : '') +
        '\nLetter only: mail first, no calls. Verify before any contact.';
    }
  };

  const listHref = f => [f.sig && f.sig !== 'all' ? 'sig=' + encodeURIComponent(f.sig) : '', f.q ? 'q=' + encodeURIComponent(f.q) : ''].filter(Boolean).join('&');
  const matchesSig = (l, s) => s === 'all' || (l.why || []).some(w => w.includes(s));
  const strong = l => (l.why || []).filter(w => WEAK.indexOf(w) < 0).length;
  const byScore = (a, b) => (b.score - a.score) || String(a.addr).localeCompare(b.addr);
  const lead = l => '[[lead:' + l.tag + '|' + l.addr + ']]';
  const lines = (arr, n) => arr.sort(byScore).slice(0, n).map((l, i) => (i + 1) + '. ' + lead(l) + ' \u00b7 score ' + l.score + (l.why && l.why.length ? ' \u00b7 ' + l.why.slice(0, 3).join(', ') : '')).join('\n');

  function datasetAnswer(qid, ctx) {
    // pool = the leads the list shows, so counts match the list link
    const all = (ctx.pool || ctx.leads || []).filter(l => !l.stale), f = ctx.filters || {q: '', sig: 'all'}, name = ctx.marketName || 'this market';
    if (qid === 'top') return all.length ? 'Top ' + Math.min(5, all.length) + ' leads by score in ' + name + ':\n' + lines(all.slice(), 5) : 'No leads are loaded for ' + name + ' yet.';
    if (qid === 'count') {
      const q = (f.q || '').toLowerCase();
      const n = all.filter(l => matchesSig(l, f.sig || 'all') && (!q || String(l.addr).toLowerCase().includes(q) || String(l.owner || '').toLowerCase().includes(q))).length;
      const set = (f.sig && f.sig !== 'all' ? 'signal \u201c' + f.sig + '\u201d' : '') + (f.q ? (f.sig && f.sig !== 'all' ? ' and ' : '') + 'search \u201c' + f.q + '\u201d' : '');
      return plural(n, 'lead') + ' ' + (set ? 'match ' + set : 'in your list (no filters set)') + '.\n[[list:' + listHref(f) + '|Open them in the list]]';
    }
    if (qid === 'stack3') {
      const hits = all.filter(l => strong(l) >= 3);
      return plural(hits.length, 'lead') + ' with 3 or more distress signals (absentee and out-of-state flags not counted).' + (hits.length ? '\n' + lines(hits, 3) : '') + '\n[[list:sig=' + encodeURIComponent('3+ signals') + '|Open them in the list]]';
    }
    if (qid.indexOf('sig:') === 0) {
      const s = qid.slice(4), hits = all.filter(l => matchesSig(l, s));
      return plural(hits.length, 'lead') + ' carry the \u201c' + s + '\u201d flag in ' + name + '.' + (hits.length ? '\n' + lines(hits, 3) : '') + '\n[[list:sig=' + encodeURIComponent(s) + '|Show them in the list]]';
    }
    return null;
  }

  /* answer({qid, text, scope: 'lead'|'thread'|'dataset', lead: row|null, dossier: dossier|null, pool: rows the list shows, filters, sigs, marketName})
   * -> {text, kind: 'template', cost: 0, qid, matched} */
  function answer(req) {
    const scope = req.scope === 'lead' && req.lead ? 'lead' : 'dataset';
    let qid = req.qid || match(req.text, scope, req);
    const out = text => ({text, kind: 'template', cost: 0, qid: qid || null, matched: !!qid});
    if (scope === 'lead') {
      const d = req.dossier || factsFromRow(req.lead);
      if (!qid || !ANSWERS[qid]) { qid = null; return out(refusal(leadQuestions(d), 'lead')); }
      return out(ANSWERS[qid](d) + (d.row ? NOTE_ROW : ''));
    }
    if (req.scope === 'thread') { qid = null; return out('Comparing leads needs an AI model. Template answers cover one lead at a time: open a lead and ask a suggested question, or ask about the whole market.'); }
    if (!qid) return out(refusal(datasetQuestions(req), 'dataset'));
    const t = datasetAnswer(qid, req);
    return t ? out(t) : out(refusal(datasetQuestions(req), 'dataset'));
  }

  function refusal(qs, scope) {
    return 'I can\u2019t answer that without an AI model; none is connected yet. Template answers cover the suggested ' + (scope === 'lead' ? 'questions about this lead' : 'questions about the market') + ' below (' + qs.length + '). They cost 0 credits.';
  }

  const api = {shardOf, leadQuestions, datasetQuestions, match, answer, factsFromRow, money, WEAK};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SFDTemplate = api;
})(typeof window !== 'undefined' ? window : this);
