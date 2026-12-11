import { test } from "node:test";
import assert from "node:assert/strict";
import { RAW_TOKEN, dateText, human, lookupLinks, money, sevOf, shortLabel, signalFacts, slugTag } from "../lib/labels.ts";

test("human() never returns raw keys, statuses or JS empties", () => {
  for (const v of ["ok", "stale", "missing", "failed", "stale_reason", "failed_sources", "tag_only", null, undefined, NaN, "null", "undefined", "NaN"])
    assert.equal(human(v), "", String(v));
  assert.equal(human("not_run"), "Not checked yet");
  assert.equal(human("some_new_status"), "Some new status");
  assert.equal(human("UNSAFE STRUCTURE"), "Unsafe Structure");
});

test("chip labels drop the source note but keep protected wording", () => {
  assert.equal(shortLabel("tax defaulted (on the Treasurer-Tax Collector's defaulted roll)"), "Tax defaulted");
  assert.equal(shortLabel("obituary match (unconfirmed possible estate)"), "Obituary match (unconfirmed possible estate)");
});

test("severity follows scorer weights", () => {
  assert.equal(sevOf("x", 45), "hot"); assert.equal(sevOf("x", 35), "strong"); assert.equal(sevOf("x", 20), "med");
  assert.equal(sevOf("absentee", 60), "tag"); assert.equal(sevOf("x", 50, true), "tag");
});

test("formatting", () => {
  assert.equal(money(11016.51), "$11,017"); assert.equal(money(0), ""); assert.equal(money("abc"), "");
  assert.equal(dateText("2024-07-29T00:00:00.000"), "Jul 29, 2024"); assert.equal(dateText(1783382400000), "Jul 7, 2026");
  assert.equal(dateText("NULL"), ""); assert.equal(slugTag("110.68-4-1./1102"), "110-68-4-1-1102");
});

test("signal facts are human and skip unknown fields", () => {
  const { facts } = signalFacts({ sig: "taxdefault", weight: 35, owed: 11016.51, since: "2025", defaults: "003", stale_reason: "x", status: "IN_REVIEW" });
  assert.deepEqual(facts, [["Owed", "$11,017"], ["Since", "2025"], ["Status", "In review"]]);
  assert.ok(!facts.flat().some((t) => RAW_TOKEN.test(t)));
});

test("lookup snippets become safe links", () => {
  const l = lookupLinks('AIN {tag}: <a href="https://x.gov/p?id={tag}" target="_blank">Assessor</a> · <a href="javascript:alert(1)">bad</a>', "12 3", "1 MAIN ST");
  assert.deepEqual(l, [{ label: "Assessor", href: "https://x.gov/p?id=12%203" }]);
});
