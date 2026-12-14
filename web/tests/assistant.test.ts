import { test } from "node:test";
import assert from "node:assert/strict";
import { applySpec, chipsFor, isBuyerQuestion, parseQuery, removeChip, sanitizeSpec } from "../lib/assistant.ts";
import type { Row } from "../lib/types.ts";

const M = [{ key: "orangeco_ca", name: "Orange County", st: "CA" }, { key: "losangel_ca", name: "Los Angeles", st: "CA" }];
const row = (id: string, s: number, sev: Row["sev"], f: number[], w = 0, z = "92801"): Row => ({ id, a: id, z, o: "", s, v: 100000, w, sev, c: [], f });

test("sanitizeSpec keeps only known fields and real markets", () => {
  assert.deepEqual(sanitizeSpec({ market: "orangeco_ca", limit: 10, severity: "hot", sort: "score", bogus: 1, zip: "9280" }, M), { market: "orangeco_ca", limit: 10, severity: "hot", sort: "score" });
  assert.equal(sanitizeSpec({ market: "atlantis" }, M).market, undefined);
  assert.equal(sanitizeSpec({ market: "Los Angeles" }, M).market, "losangel_ca");
  assert.equal(sanitizeSpec({ limit: 5000 }, M).limit, 100);
});

test("applySpec filters real rows; removing a chip widens results", () => {
  const rows = [row("a", 90, "hot", [0]), row("b", 80, "strong", [1], 5000), row("c", 70, "hot", [1], 9000, "92802")];
  const spec = { market: "orangeco_ca", severity: "hot" as const, limit: 10 };
  assert.deepEqual(applySpec(rows, spec, ["Tax sale", "Vacant"]).map((r) => r.id), ["a", "c"]);
  assert.deepEqual(applySpec(rows, { ...spec, signals: ["vacant"] }, ["Tax sale", "Vacant"]).map((r) => r.id), ["c"]);
  const chips = chipsFor(spec, M);
  assert.deepEqual(chips.map((c) => c.label), ["Orange County, CA", "Hot only", "Top 10"]);
  assert.equal(applySpec(rows, removeChip(spec, "severity"), ["Tax sale", "Vacant"]).length, 3);
  assert.deepEqual(applySpec(rows, { sort: "owed" }, []).map((r) => r.id), ["c", "b", "a"]);
});

test("keyword parser understands the headline query", () => {
  assert.deepEqual(parseQuery("give me the 10 hottest deals in Orange County", M), { market: "orangeco_ca", sort: "score", limit: 10, severity: "hot" });
  assert.equal(parseQuery("what's the weather", M), null);
});

// Market detection after the Dec 13 relabels: sanfranc_ca is "Oakland", newyork_ny is "Brookhaven (Suffolk County)"; plus sf and stl.
const R = [
  { key: "buffalo_ny", name: "Buffalo", st: "NY" }, { key: "rocheste_ny", name: "Rochester", st: "NY" },
  { key: "newyork_ny", name: "Brookhaven (Suffolk County)", st: "NY" },
  { key: "sanfranc_ca", name: "Oakland", st: "CA" }, { key: "sanjose_ca", name: "San Jose", st: "CA" },
  { key: "sf", name: "Sioux Falls", st: "SD" }, { key: "stl", name: "St. Louis", st: "MO" },
  { key: "losangel_ca", name: "Los Angeles", st: "CA" }, { key: "dallas_tx", name: "Dallas", st: "TX" },
];
const mk = (q: string, here?: string) => parseQuery(q, R, here)?.market;

test("assistant parseQuery finds relabeled and new markets by alias, alone", () => {
  assert.equal(mk("san francisco"), "sanfranc_ca");
  assert.equal(mk("new york"), "newyork_ny");
  assert.equal(mk("new york ny"), "newyork_ny");
  assert.equal(mk("sf"), "sf");
  assert.equal(mk("sioux falls"), "sf");
  assert.equal(mk("st louis"), "stl");
  assert.equal(mk("st. louis"), "stl");
});

test("assistant parseQuery finds them inside a sentence", () => {
  assert.equal(mk("deals in san francisco"), "sanfranc_ca");
  assert.equal(mk("10 hottest deals in new york"), "newyork_ny");
  assert.equal(mk("vacant houses in new york ny"), "newyork_ny");
  assert.equal(mk("deals in sf"), "sf");
  assert.equal(mk("hot deals in sf"), "sf");
  assert.equal(mk("show me sioux falls deals"), "sf");
  assert.equal(mk("what's hot in st louis?"), "stl");
  assert.equal(mk("vacant houses in St. Louis"), "stl");
});

test("assistant aliases only match whole words, and the current market is not hijacked", () => {
  assert.equal(mk("transfer the deed"), undefined);
  assert.equal(mk("deals in dallas"), "dallas_tx");
  assert.equal(mk("hot only", "dallas_tx"), "dallas_tx");
  assert.equal(mk("what's the weather"), undefined);
});

test("buyer questions are recognised as buyer-list requests", () => {
  for (const q of ["Who buys houses in Houston?", "who buys houses in Baltimore?", "who's buying in Houston", "who’s buying in Houston", "who is buying in Austin", "buyers in Houston", "cash buyers Houston", "who buys here", "Who buys here?", "who bought in Houston"]) {
    assert.equal(isBuyerQuestion(q), true, q);
  }
});

test("deal questions are not buyer-list requests", () => {
  for (const q of ["houses in Houston", "deals in Houston under 200k", "10 hottest deals in Houston", "vacant houses in Houston", "what should I offer", "Houston"]) {
    assert.equal(isBuyerQuestion(q), false, q);
  }
  assert.equal(parseQuery("houses in Houston", [{ key: "houston_tx", name: "Houston", st: "TX" }])?.market, "houston_tx");
  assert.equal(parseQuery("deals in Houston under 200k", [{ key: "houston_tx", name: "Houston", st: "TX" }])?.market, "houston_tx");
});
