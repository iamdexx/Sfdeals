// Build step: reads the repo's pipeline output (../data, read-only) and writes what the web app needs.
//   generated/markets.json     market summaries (server)
//   generated/deals/<mk>.json  full deal records, keyed by id (server, deal pages)
//   public/d/<mk>.json         compact rows for the market list (client filters, sort, search, paging)
//   public/d/index.json        name + ZIP index for the search box
// Every market comes from data/markets.json; there is no per-market code.
import fs from "node:fs";
import path from "node:path";
import { human, shortLabel, sevOf, signalFacts, lookupLinks, slugTag, SEV_ORDER, dateText, money } from "../lib/labels.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = path.resolve(process.env.SFD_DATA_DIR || path.join(ROOT, "..", "data"));
const GEN = path.join(ROOT, "generated"), PUB = path.join(ROOT, "public", "d");
for (const d of [path.join(GEN, "deals"), PUB]) fs.mkdirSync(d, { recursive: true });
const read = (p, dflt) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return dflt; } };

const markets = read(path.join(DATA, "markets.json"), {});
const status = read(path.join(DATA, "status.json"), {}).markets || {};
const out = [], zipIndex = {};

for (const [key, m] of Object.entries(markets)) {
  const file = read(path.join(DATA, key, "leads.json"), { leads: [] });
  const leads = Array.isArray(file.leads) ? file.leads : [];
  const sigLabels = (m.sigs || []).filter((s) => s && s !== "all");
  const ids = new Set(), rows = [], deals = {};
  for (const l of leads) {
    let id = slugTag(l.tag ?? l.cid ?? l.addr);
    for (let i = 2; ids.has(id); i++) id = slugTag(l.tag) + "-" + i;
    ids.add(id);
    const ents = Object.values(l.signals || {}).flat().filter((e) => e && typeof e === "object");
    const byLabel = new Map(ents.filter((e) => e.label).map((e) => [e.label, e]));
    const why = (l.why || []).filter((w) => typeof w === "string");
    const chips = why.map((w, i) => ({ t: shortLabel(w), sev: sevOf(w, byLabel.get(w)?.weight, byLabel.get(w)?.tag_only), i }))
      .filter((c) => c.t).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || a.i - b.i);
    const sev = chips[0]?.sev || "tag";
    const owed = Math.max(0, ...ents.map((e) => Number(e.owed ?? e.amount ?? 0) || 0), Number(l.tax_bal) || 0);
    const value = Number(l.value || l.mkt) || 0;
    const zip = String(l.zip || "").slice(0, 5);
    if (/^\d{5}$/.test(zip)) zipIndex[zip] ??= key;
    rows.push({ id, a: String(l.addr || "").trim(), z: zip, o: String(l.owner || "").trim(), s: Number(l.score) || 0, v: value, w: Math.round(owed),
      sev, c: chips.slice(0, 3).map((c) => [c.t, c.sev]), f: sigLabels.map((s, i) => (why.some((w) => w.includes(s)) ? i : -1)).filter((i) => i >= 0) });
    const mailLine = [l.mail, [l.mail_city, l.mail_state].filter(Boolean).join(", "), l.mail_zip].filter((x) => human(x)).join(" ").trim();
    const absentee = why.includes("out of state") ? `Owner mails out of state${l.mail_state ? ` (${l.mail_state})` : ""}` : why.includes("absentee") ? "Owner doesn't live here" : "";
    deals[id] = {
      id, tag: String(l.tag ?? ""), addr: String(l.addr || "").trim(), zip, city: human(l.muni).replace(/\s+[A-Z][a-z]$/, ""), county: human(l.county),
      owner: human(l.owner), mail: mailLine && mailLine !== String(l.addr || "").trim() ? mailLine : "", absentee,
      landuse: typeof l.landuse === "string" ? human(l.landuse) : "", units: Number(l.units) || 0, sqft: Number(l.res_sqft || l.sqft) || 0,
      year: Number(l.year) > 1700 ? Number(l.year) : 0, value,
      sale: [money(l.sale_price), dateText(l.sale_date)].filter(Boolean).join(" on "),
      score: Number(l.score) || 0, sev, chips: chips.map((c) => [c.t, c.sev]),
      signals: ents.filter((e) => human(e.label)).map((e) => ({ label: human(e.label), sev: sevOf(e.label, e.weight, e.tag_only), ...signalFacts(e),
        link: typeof e.link === "string" && /^https?:\/\//.test(e.link) ? e.link : "" })).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev]),
      links: lookupLinks(m.lookup, String(l.tag ?? ""), String(l.addr || "")),
    };
  }
  rows.sort((a, b) => b.s - a.s);
  const st = status[key] || {};
  out.push({
    key, name: human(m.name) || key, st: human(m.st), count: Number(file.count ?? st.count) || 0, hot: Number(file.hot ?? st.hot) || 0, listed: rows.length,
    updated: file.updated || st.updated || "", fresh: st.status ? st.status === "ok" : !file.stale_since,
    sigs: sigLabels.map((s, i) => ({ label: shortLabel(s), n: rows.filter((r) => r.f.includes(i)).length })),
    hasValue: rows.some((r) => r.v > 0), hasOwed: rows.some((r) => r.w > 0),
    top: rows.slice(0, 1).map((r) => ({ ...r, mk: key })),
  });
  fs.writeFileSync(path.join(PUB, `${key}.json`), JSON.stringify(rows));
  fs.writeFileSync(path.join(GEN, "deals", `${key}.json`), JSON.stringify(deals));
}
out.sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(path.join(GEN, "markets.json"), JSON.stringify(out));
fs.writeFileSync(path.join(PUB, "index.json"), JSON.stringify({ zips: zipIndex }));
// Keep serving the raw pipeline files at /data/... exactly as before (the heartbeat, the classic app and people use
// them), and the previous static app at /classic (its assets keep their old root paths).
const REPO = path.resolve(DATA, "..");
const PUBROOT = path.join(ROOT, "public");
fs.rmSync(path.join(PUBROOT, "data"), { recursive: true, force: true });
fs.cpSync(DATA, path.join(PUBROOT, "data"), { recursive: true });
fs.mkdirSync(path.join(PUBROOT, "classic"), { recursive: true });
const CLASSIC = ["app.js", "metro-template.js", "ui.css", "icon-192.png", "icon-512.png", "manifest.json", "offline.html", "vendor", "geo"];
if (fs.existsSync(path.join(REPO, "index.html"))) {
  // The call script tool was removed (Deaven, 2026-12-12): drop its links from the /classic copy only.
  const html = fs.readFileSync(path.join(REPO, "index.html"), "utf8")
    .replace(/\s*<a href="docs\/call-script\.md">Call script<\/a>( · )?/g, " ");
  fs.writeFileSync(path.join(PUBROOT, "classic", "index.html"), html);
  for (const f of CLASSIC) if (fs.existsSync(path.join(REPO, f))) fs.cpSync(path.join(REPO, f), path.join(PUBROOT, f), { recursive: true });
}
console.log(`prepare-data: ${out.length} markets, ${out.reduce((n, m) => n + m.listed, 0)} leads from ${DATA}`);
