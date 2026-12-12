import { test } from "node:test";
import assert from "node:assert/strict";
import { applySpec, chipsFor, costUsd, creditsFor, localParse, removeChip, sanitizeSpec } from "../lib/assistant.ts";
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

test("offline parser understands the headline query", () => {
  assert.deepEqual(localParse("give me the 10 hottest deals in Orange County", M), { market: "orangeco_ca", sort: "score", limit: 10, severity: "hot" });
  assert.equal(localParse("what's the weather", M), null);
});

test("credits are the list-price cost in cents", () => {
  const usd = costUsd("qwen3.5-flash", 2000, 100); // 2000*0.1 + 100*0.4 per million
  assert.equal(usd, 0.00024);
  assert.equal(creditsFor(usd), 0.024);
});
