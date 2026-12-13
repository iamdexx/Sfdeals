import { test } from "node:test";
import assert from "node:assert/strict";
import { allMarketsText, listedText, marketDescription, signalLabels } from "../lib/seo.ts";

test("2,500 is the listing cap and prints as 2,500+", () => {
  assert.equal(listedText(2500), "2,500+");
  assert.equal(listedText(2634), "2,500+");
  assert.equal(listedText(1093), "1,093");
});
test("signal labels skip ownership flags, year buckets and empty signals", () => {
  const sigs = [{ label: "Before 1996", n: 5 }, { label: "Tax lien", n: 226 }, { label: "Unused", n: 0 }, { label: "Absentee", n: 9 }, { label: "Out of state", n: 3 }, { label: "Estate of", n: 4 }];
  assert.deepEqual(signalLabels(sigs), ["tax lien", "estate of"]);
});
test("market description has a count, two signals and stays within 160 characters", () => {
  const d = marketDescription({ name: "Phoenix", st: "AZ", listed: 2500, sigs: [{ label: "Tax lien", n: 226 }, { label: "Delinquent tax", n: 2500 }, { label: "Absentee", n: 2386 }] });
  assert.equal(d, "Browse 2,500+ ranked distressed-property leads in Phoenix, AZ: tax lien, delinquent tax. Scored on distress signals from county public records.");
  assert.match(marketDescription({ name: "X", st: "TX", listed: 40, sigs: [{ label: "Absentee", n: 40 }] }), /: absentee owners\./);
  const long = marketDescription({ name: "Averyveryverylongcityname", st: "TX", listed: 40, sigs: [{ label: "A very very long signal label indeed one", n: 4 }, { label: "Another very long signal label for the test", n: 4 }] });
  assert.ok(long.length <= 160);
});
test("all-markets text uses the real count", () => {
  assert.match(allMarketsText(58), /across 58 U\.S\. markets/);
});
