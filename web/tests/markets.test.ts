import { test } from "node:test";
import assert from "node:assert/strict";
import { groupMarkets, matchMarkets, parseSwitch, pushRecent, resolveMarket, toggleFav } from "../lib/markets.ts";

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
