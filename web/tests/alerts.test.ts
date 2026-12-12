import { test } from "node:test";
import assert from "node:assert/strict";
import { matchLeads, isDue, nextDue, DEFAULT_PREFS } from "../lib/alerts.ts";
import { parseQuery } from "../lib/assistant.ts";
import type { Row } from "../lib/types.ts";

const m = { key: "x", name: "Testville", st: "TX", sigs: ["Vacant", "Tax sale"] };
const row = (id: string, s: number, sev: Row["sev"], f: number[], v = 0, z = "70001", a = "1 MAIN ST"): Row => ({ id, a, z, o: "", s, v, w: 0, sev, c: [], f });
const rows = [row("a", 90, "hot", [0], 100000), row("b", 95, "hot", [1], 300000, "70002"), row("c", 99, "strong", [0]), row("d", 80, "hot", [], 0, "70001", "9 OAK AVE")];

test("alerts match only hot leads, best score first", () => {
  assert.deepEqual(matchLeads(rows, m, { signals: [], min: 0, max: 0, places: "" }).map((r) => r.id), ["b", "a", "d"]);
});
test("alerts filter by signal, price and place", () => {
  assert.deepEqual(matchLeads(rows, m, { signals: ["vacant"], min: 0, max: 0, places: "" }).map((r) => r.id), ["a"]);
  assert.deepEqual(matchLeads(rows, m, { signals: [], min: 0, max: 200000, places: "" }).map((r) => r.id), ["a"]);
  assert.deepEqual(matchLeads(rows, m, { signals: [], min: 0, max: 0, places: "70002" }).map((r) => r.id), ["b"]);
  assert.deepEqual(matchLeads(rows, m, { signals: [], min: 0, max: 0, places: "oak" }).map((r) => r.id), ["d"]);
});
test("alert schedule", () => {
  const p = { ...DEFAULT_PREFS, on: true, metros: ["x"] };
  assert.equal(isDue(p), true);
  assert.equal(isDue({ ...p, last: Date.now() }), false);
  assert.equal(nextDue({ ...p, last: 0, freq: "weekly" }) <= Date.now(), true);
  assert.equal(isDue({ ...p, last: Date.now() - 8 * 864e5, freq: "weekly" }), true);
  assert.equal(isDue({ ...p, on: false }), false);
});
test("parser uses the market on screen only for deal-like words", () => {
  const ms = [{ key: "x", name: "Testville", st: "TX" }];
  assert.equal(parseQuery("10 hottest deals", ms, "x")?.market, "x");
  assert.equal(parseQuery("10 hottest deals", ms, "x")?.limit, 10);
  assert.equal(parseQuery("what is the weather", ms, "x"), null);
  assert.equal(parseQuery("deals in 70001", ms, "x")?.limit, undefined);
});
