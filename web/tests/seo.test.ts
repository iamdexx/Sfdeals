import { test } from "node:test";
import assert from "node:assert/strict";
import { allMarketsText, clipSources, listedText, marketDescription, marketIntro, marketJsonLd, homeJsonLd, signalLabels } from "../lib/seo.ts";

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
test("sources are cut at 160 characters on a word boundary", () => {
  assert.equal(clipSources("County parcel layer."), "County parcel layer");
  const c = clipSources("County assessor parcel layer, ".repeat(12));
  assert.ok(c.length <= 164 && c.endsWith("..."));
});
test("market intro: counts, signals with counts, date, no stale note when fresh", () => {
  const m = { name: "Phoenix", st: "AZ", listed: 2500, count: 273131, hot: 21567, updated: "2026-12-13T04:28:17Z", fresh: true, sources: "County Assessor parcel layer",
    sigs: [{ label: "all" }, { label: "Tax lien", n: 226 }, { label: "Unused", n: 0 }] };
  const t = marketIntro(m).join(" ");
  assert.match(t, /Phoenix, AZ has 2,500\+ ranked leads from 273,131 properties checked, and 21,567/);
  assert.match(t, /tax lien \(226\)\./);
  assert.doesNotMatch(t, /unused|few days old/);
  assert.match(t, /Data last updated December 13, 2026\./);
  assert.match(marketIntro({ ...m, fresh: false }).join(" "), /few days old/);
});
test("json-ld: breadcrumb and collection page only, valid dates, absolute urls", () => {
  const ld = marketJsonLd({ key: "phx", name: "Phoenix", st: "AZ", listed: 2500, sigs: [], updated: "2026-12-13T04:28:17Z" }, "https://x.test", "d");
  const parsed = JSON.parse(JSON.stringify(ld));
  assert.deepEqual(parsed["@graph"].map((x: { "@type": string }) => x["@type"]), ["BreadcrumbList", "CollectionPage"]);
  assert.equal(parsed["@graph"][0].itemListElement[2].item, "https://x.test/m/phx");
  assert.equal(parsed["@graph"][1].dateModified, "2026-12-13T04:28:17.000Z");
  assert.equal((marketJsonLd({ key: "k", name: "A", st: "B", listed: 1, sigs: [], updated: "" }, "https://x.test", "d")["@graph"][1] as { dateModified?: string }).dateModified, undefined);
  assert.deepEqual(homeJsonLd("https://x.test")["@graph"].map((x) => x["@type"]), ["WebSite", "Organization"]);
});
