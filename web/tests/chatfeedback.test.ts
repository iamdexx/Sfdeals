import { test } from "node:test";
import assert from "node:assert/strict";
import { isAppend, countChange } from "../lib/reveal.ts";
import { applySpec, parseQuery, refineSpec, type FilterSpec } from "../lib/assistant.ts";
import type { Row } from "../lib/types.ts";

test("new replies and tool cards are revealed; reloads and thread switches are not", () => {
  assert.equal(isAppend(undefined, ["a", "b"]), false); // first render after load
  assert.equal(isAppend("b", ["a", "b"]), false); // nothing new
  assert.equal(isAppend("b", ["a", "b", "c", "d"]), true); // "What to offer" adds a user line and the offer card
  assert.equal(isAppend(null, ["u1", "r1"]), true); // first question of a fresh chat
  assert.equal(isAppend(null, ["a", "b", "c", "d", "e"]), false); // a restored thread
  assert.equal(isAppend("x", ["a", "b"]), false); // switched to another thread
  assert.equal(countChange(12, 7), "12 → 7 deals");
});

const M = [{ key: "omaha_ne", name: "Omaha", st: "NE" }];
const rows = Array.from({ length: 40 }, (_, i) => ({ id: "r" + i, s: 100 - i, sev: i < 8 ? "hot" : i < 20 ? "strong" : "med", z: "68104", w: i * 100, v: 100000, f: [], c: [], a: "x", o: "y" })) as unknown as Row[];

test("follow-ups narrow the previous search and change the results", () => {
  const first = parseQuery("10 hottest deals in Omaha", M)!;
  assert.equal(applySpec(rows, first, []).length, 8); // only 8 hot rows exist
  const broad: FilterSpec = { market: "omaha_ne", sort: "score" };
  assert.equal(applySpec(rows, broad, []).length, 25);
  const hot = refineSpec(broad, parseQuery("hot only", M, "omaha_ne")!, "hot only");
  assert.equal(hot.severity, "hot"); assert.equal(applySpec(rows, hot, []).length, 8);
  const top = refineSpec(hot, parseQuery("top 5", M, "omaha_ne")!, "top 5");
  assert.equal(top.severity, "hot"); assert.equal(top.limit, 5); assert.equal(applySpec(rows, top, []).length, 5);
  const owed = refineSpec(top, parseQuery("the ones that owe the most", M, "omaha_ne")!, "the ones that owe the most");
  assert.equal(owed.sort, "owed"); assert.equal(owed.limit, 5);
});
