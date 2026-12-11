// Runs against the generated build data (npm run data first): every user-facing string a market or deal carries
// must be free of raw tokens, and every market comes from markets.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { RAW_TOKEN } from "../lib/labels.ts";

const GEN = path.join(import.meta.dirname, "..", "generated");
const markets = JSON.parse(fs.readFileSync(path.join(GEN, "markets.json"), "utf8"));
const src = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "..", "data", "markets.json"), "utf8"));

test("one entry per markets.json market, nothing else", () => {
  assert.deepEqual(markets.map((m: { key: string }) => m.key).sort(), Object.keys(src).sort());
});

test("market and deal text has no raw tokens", () => {
  const bad: string[] = [];
  const check = (where: string, s: unknown) => { if (typeof s === "string" && RAW_TOKEN.test(s)) bad.push(`${where}: ${s}`); };
  for (const m of markets) {
    check(m.key, m.name); m.sigs.forEach((s: { label: string }) => check(m.key, s.label));
    const deals = JSON.parse(fs.readFileSync(path.join(GEN, "deals", `${m.key}.json`), "utf8"));
    for (const d of Object.values(deals) as Record<string, unknown>[]) {
      for (const k of ["owner", "mail", "absentee", "landuse", "sale", "city", "county"]) check(m.key, d[k]);
      for (const c of d.chips as [string][]) check(m.key, c[0]);
      for (const s of d.signals as { label: string; facts: [string, string][] }[]) { check(m.key, s.label); s.facts.forEach(([k, v]) => { check(m.key, k); check(m.key, v); }); }
    }
  }
  assert.deepEqual(bad.slice(0, 20), []);
});

test("a market with no listed leads has zero rows (the page shows the records-coming message)", () => {
  const rv = markets.find((m: { key: string }) => m.key === "riversid_ca");
  if (rv) assert.equal(rv.listed, 0);
});
