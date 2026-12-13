import { test } from "node:test";
import assert from "node:assert/strict";
import { aliasKey, groupMarkets, nearbyMarkets, matchMarkets, parseSwitch, pushRecent, resolveMarket, toggleFav } from "../lib/markets.ts";

const M = [
  { key: "birmingh_al", name: "Birmingham", st: "AL", listed: 1093 }, { key: "boston_ma", name: "Boston", st: "MA", listed: 58 },
  { key: "buffalo_ny", name: "Buffalo", st: "NY", listed: 2500 }, { key: "newyork_ny", name: "New York", st: "NY", listed: 2500 },
  { key: "rocheste_ny", name: "Rochester", st: "NY", listed: 2500 }, { key: "sananton_tx", name: "San Antonio", st: "TX", listed: 1954 },
  { key: "sandiego_ca", name: "San Diego", st: "CA", listed: 76 }, { key: "sanjose_ca", name: "San Jose", st: "CA", listed: 2500 },
  { key: "philadel_pa", name: "Philadelphia", st: "PA", listed: 2500 }, { key: "dallas_tx", name: "Dallas", st: "TX", listed: 2500 },
  { key: "riversid_ca", name: "Riverside", st: "CA", listed: 0 },
];

test("type-ahead matches city, state name and abbreviation", () => {
  assert.equal(matchMarkets("buf", M)[0].key, "buffalo_ny");
  assert.deepEqual(matchMarkets("alabama", M).map((m) => m.key), ["birmingh_al"]);
  assert.deepEqual(matchMarkets("NY", M).map((m) => m.key).sort(), ["buffalo_ny", "newyork_ny", "rocheste_ny"]);
  assert.equal(matchMarkets("", M).length, M.length);
});

test("parser understands switch phrases", () => {
  const a = parseSwitch("show me Buffalo", M); assert.equal(a?.kind, "one"); assert.equal(a?.kind === "one" && a.m.key, "buffalo_ny");
  const b = parseSwitch("switch to Birmingham", M); assert.equal(b?.kind === "one" && b.m.key, "birmingh_al");
  const c = parseSwitch("go to Boston deals", M); assert.equal(c?.kind === "one" && c.m.key, "boston_ma");
  const d = parseSwitch("Switch to Birmingham, Alabama.", M); assert.equal(d?.kind === "one" && d.m.key, "birmingh_al");
  const e = parseSwitch("take me to philly", M); assert.equal(e?.kind === "one" && e.m.key, "philadel_pa");
  const f = parseSwitch("switch to buffallo", M); assert.equal(f?.kind === "one" && f.m.key, "buffalo_ny"); // typo
});

test("ambiguous names give a pick list, unknown names give suggestions", () => {
  const a = parseSwitch("switch to san", M); assert.equal(a?.kind, "many"); assert.equal(a?.kind === "many" && a.list.length, 3);
  const b = parseSwitch("go to Atlantis", M); assert.equal(b?.kind, "none"); assert.equal(b?.kind === "none" && b.near.length, 3);
});

test("deal searches are not mistaken for switches", () => {
  assert.equal(parseSwitch("show me vacant houses in Dallas", M), null);
  assert.equal(parseSwitch("show me the 10 hottest deals", M), null);
  assert.equal(parseSwitch("10 hottest deals in Buffalo", M), null);
});

test("switching updates recent and favorites", () => {
  let recent: string[] = [];
  for (const k of ["buffalo_ny", "boston_ma", "buffalo_ny", "dallas_tx", "sanjose_ca", "birmingh_al"]) recent = pushRecent(recent, k);
  assert.deepEqual(recent, ["birmingh_al", "sanjose_ca", "dallas_tx", "buffalo_ny"]);
  assert.deepEqual(toggleFav(toggleFav([], "boston_ma"), "boston_ma"), []);
  assert.equal(resolveMarket("Riverside", M).kind, "one");
});

test("markets group by region then state", () => {
  const g = groupMarkets(M);
  assert.ok(g.find((r) => r.region === "Northeast")?.states.some((s) => s.st === "NY" && s.markets.length === 3));
  assert.equal(g.flatMap((r) => r.states.flatMap((s) => s.markets)).length, M.length);
});

// Labels after the Dec 13 relabels: sanfranc_ca is "Oakland", newyork_ny is "Brookhaven (Suffolk County)"; plus the new sf and stl markets.
const R = [
  { key: "buffalo_ny", name: "Buffalo", st: "NY", listed: 2500 }, { key: "rocheste_ny", name: "Rochester", st: "NY", listed: 2500 },
  { key: "newyork_ny", name: "Brookhaven (Suffolk County)", st: "NY", listed: 2500 },
  { key: "sanfranc_ca", name: "Oakland", st: "CA", listed: 252 }, { key: "sanjose_ca", name: "San Jose", st: "CA", listed: 2500 },
  { key: "sananton_tx", name: "San Antonio", st: "TX", listed: 1954 }, { key: "sandiego_ca", name: "San Diego", st: "CA", listed: 76 },
  { key: "sf", name: "Sioux Falls", st: "SD", listed: 1867 }, { key: "stl", name: "St. Louis", st: "MO", listed: 2376 },
  { key: "losangel_ca", name: "Los Angeles", st: "CA", listed: 2500 }, { key: "washingt_va", name: "Washington", st: "DC", listed: 1883 },
];
const first = (q: string) => matchMarkets(q, R)[0]?.key;
const resolved = (q: string) => { const r = resolveMarket(q, R); return r.kind === "one" ? r.m.key : r.kind; };

test("relabeled markets: old names still find them first in type-ahead", () => {
  assert.equal(first("san francisco"), "sanfranc_ca");
  assert.equal(first("San Francisco, CA"), "sanfranc_ca");
  assert.equal(first("new york"), "newyork_ny");
  assert.equal(first("new york ny"), "newyork_ny");
  assert.equal(first("New York, NY"), "newyork_ny");
});

test("relabeled markets: old names resolve to them in the assistant", () => {
  assert.equal(resolved("san francisco"), "sanfranc_ca");
  assert.equal(resolved("new york"), "newyork_ny");
  assert.equal(resolved("new york ny"), "newyork_ny");
});

test("sf is Sioux Falls, not Oakland", () => {
  assert.equal(first("sf"), "sf");
  assert.equal(resolved("sf"), "sf");
  assert.equal(first("sioux falls"), "sf");
  assert.equal(first("Sioux Falls, SD"), "sf");
  assert.equal(first("san francisco"), "sanfranc_ca");
  assert.equal(first("san fran"), "sanfranc_ca");
});

test("st louis matches with or without the period", () => {
  for (const q of ["st louis", "st. louis", "St. Louis", "ST LOUIS", "st louis mo", "st. louis, mo"]) {
    assert.equal(first(q), "stl", q);
    assert.equal(resolved(q), "stl", q);
  }
});

test("periods in alias keys still work", () => {
  assert.equal(aliasKey("la"), "losangel_ca");
  assert.equal(first("l.a."), "losangel_ca");
  assert.equal(resolved("d.c."), "washingt_va");
});

test("washington dc resolves to the DC market", () => {
  const dc = [{ key: "washingt_va", name: "Washington", st: "DC", listed: 1883 }];
  assert.equal(resolveMarket("Washington DC", dc).kind, "one");
});
test("nearbyMarkets: same state first, same region only, never itself or an empty market", () => {
  const n = nearbyMarkets(M[2], M, 6).map((m) => m.key);
  assert.deepEqual(n.slice(0, 2), ["newyork_ny", "rocheste_ny"]);
  assert.ok(!n.includes("buffalo_ny") && !n.includes("riversid_ca"));
  assert.ok(n.includes("philadel_pa") && !n.includes("dallas_tx"));
  assert.deepEqual(nearbyMarkets(M[6], M, 2).map((m) => m.key), ["sanjose_ca"]);
});

test("FS-4: closest markets for a search that matches nothing are covered markets, typos first, max 3", async () => {
  const { closestMarkets } = await import("../lib/markets.ts");
  const R = [
    ...M, { key: "phx", name: "Phoenix", st: "AZ", listed: 2636 }, { key: "omaha_ne", name: "Omaha", st: "NE", listed: 2546 },
    { key: "stl", name: "St. Louis", st: "MO", listed: 2376 }, { key: "kansasci_mo", name: "Kansas City", st: "MO", listed: 2500 },
  ];
  assert.equal(matchMarkets("Bostn", R).length, 0);
  assert.equal(closestMarkets("Bostn", R)[0].key, "boston_ma"); // typo: closest spelling first
  assert.equal(closestMarkets("phily", R)[0].key, "philadel_pa"); // alias spelling
  const sp = closestMarkets("Springfield", R);
  assert.equal(sp.length, 3);
  assert.deepEqual(sp.map((m) => m.key), ["phx", "omaha_ne", "buffalo_ny"]); // no alike spelling: largest listed, ties by name
  assert.deepEqual(closestMarkets("Springfield MO", R).map((m) => m.key), ["kansasci_mo", "stl", "phx"]); // named state first
  for (const q of ["Springfield", "Bostn", "xyzzy", "Springfield IL"]) {
    const c = closestMarkets(q, R);
    assert.ok(c.length <= 3 && c.every((m) => R.includes(m)), q); // only markets we cover
  }
  assert.deepEqual(closestMarkets("   ", R), []);
});

test("FS-4 label: 'Closest markets:' only for a genuine spelling match, otherwise 'Popular markets:'", async () => {
  const { marketSuggestions, suggestionLabel } = await import("../lib/markets.ts");
  const R = [
    ...M, { key: "phx", name: "Phoenix", st: "AZ", listed: 2636 }, { key: "omaha_ne", name: "Omaha", st: "NE", listed: 2546 },
    { key: "stl", name: "St. Louis", st: "MO", listed: 2376 }, { key: "kansasci_mo", name: "Kansas City", st: "MO", listed: 2500 },
  ];
  const label = (q: string) => suggestionLabel(marketSuggestions(q, R));
  assert.equal(label("Bostn"), "Closest markets:"); // typo of a name
  assert.equal(label("phily"), "Closest markets:"); // typo of an alias
  assert.equal(label("Springfield"), "Popular markets:"); // most-listed fallback
  assert.equal(label("xyzzy"), "Popular markets:");
  assert.equal(label("Springfield MO"), "Popular markets:"); // state fallback
  assert.equal(label("bostn TX"), "Popular markets:"); // this fixture has no Houston; the TX list holds no spelling match for "bostn"
  assert.deepEqual(marketSuggestions("Bostn", R).markets.map((m) => m.key), ["boston_ma", "rocheste_ny", "birmingh_al"]);
  assert.deepEqual(marketSuggestions("Springfield", R).markets.map((m) => m.key), ["phx", "omaha_ne", "buffalo_ny"]);
});

test("FS-4 chat fuzzy match: Atlantis no longer auto-switches to Atlanta; real typos still do; 'san' still asks which one", () => {
  const A = [...M, { key: "atlanta_ga", name: "Atlanta", st: "GA", listed: 0 }, { key: "baltimor_md", name: "Baltimore", st: "MD", listed: 2500 }];
  const sw = (q: string) => parseSwitch(q, A);
  const atl = sw("go to Atlantis");
  assert.equal(atl?.kind, "none"); // 2 edits from Atlanta: no-match state with suggestions, not a switch
  assert.equal(atl?.kind === "none" && atl.near[0].key, "atlanta_ga"); // Atlanta is still offered as a suggestion
  assert.equal(resolveMarket("Atlantis", A).kind, "none");
  for (const [q, key] of [["switch to Bostn", "boston_ma"], ["switch to Philadelpha", "philadel_pa"], ["switch to buffallo", "buffalo_ny"],
    ["switch to balitmore", "baltimor_md"], ["go to Alanta", "atlanta_ga"]] as const) {
    const r = sw(q); assert.equal(r?.kind, "one", q); assert.equal(r?.kind === "one" && r.m.key, key, q);
  }
  const san = sw("switch to san");
  assert.equal(san?.kind, "many"); assert.equal(san?.kind === "many" && san.list.length, 3);
});
