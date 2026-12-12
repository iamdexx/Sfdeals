// Runs against the generated build data (npm run data first): the homepage pulse only states counted facts.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const GEN = path.join(import.meta.dirname, "..", "generated");
const pulse = JSON.parse(fs.readFileSync(path.join(GEN, "pulse.json"), "utf8"));
const markets = JSON.parse(fs.readFileSync(path.join(GEN, "markets.json"), "utf8"));

test("pulse totals match the market summaries", () => {
  const live = markets.filter((m: { listed: number }) => m.listed > 0);
  assert.equal(pulse.markets, live.length);
  assert.equal(pulse.leads, live.reduce((n: number, m: { listed: number }) => n + m.listed, 0));
  assert.ok(pulse.feedsOk <= pulse.feeds);
  assert.ok(pulse.recent7 <= pulse.recent30);
});

test("every feed item is a real listed deal with a past date", () => {
  for (const it of pulse.feed) {
    const rows = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "public", "d", `${it.mk}.json`), "utf8"));
    assert.ok(rows.some((r: { id: string }) => r.id === it.id), it.mk + "/" + it.id);
    assert.ok(it.at <= Date.now() + 86_400_000);
    assert.ok(it.sig.length > 0);
  }
});
