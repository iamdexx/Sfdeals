import { test } from "node:test";
import assert from "node:assert/strict";
import { dossierRows, routeDeal, situation, signalWord, type Dossier } from "../lib/dealchat.ts";

const D: Dossier = { mk: "orangeco_ca", id: "1", addr: "1 Main St", place: "Orange County, CA", zip: "92701", owner: "SMITH JOHN", mail: "", absentee: "Absentee owner",
  value: 412000, owed: 0, score: 88, sev: "hot", landuse: "", year: 0, sqft: 0, sale: "",
  signals: [{ label: "tax default", sev: "hot", facts: [["Default date", "2025-06-30"], ["Amount", "$8,100"]] }, { label: "obituary match", sev: "strong", facts: [] }] };

test("suggested questions route to the right card", () => {
  assert.equal(routeDeal("What's a fair offer here?"), "offer");
  assert.equal(routeDeal("Who else bought nearby?"), "buyers");
  assert.equal(routeDeal("What's the owner's situation?"), "situation");
  assert.equal(routeDeal("show me the dossier"), "dossier");
  assert.equal(routeDeal("hello"), "help");
});

test("dossier shows only fields we have", () => {
  const rows = dossierRows(D).map(([k]) => k);
  assert.ok(rows.includes("Owner") && rows.includes("County value estimate"));
  assert.ok(!rows.includes("Owed on record") && !rows.includes("Year built") && !rows.includes("Last sale"));
});

test("owner's situation sticks to public records with hedged wording", () => {
  const s = situation(D).join(" ");
  assert.match(s, /Tax default \(2025-06-30\)/);
  assert.match(s, /possible estate/);
  assert.doesNotMatch(s, /\b(died|dead|death|divorce|sick|ill|bankrupt|desperate)\b/i);
  assert.equal(signalWord("obituary match"), "Possible estate (from public records)");
});
