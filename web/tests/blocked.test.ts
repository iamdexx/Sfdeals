// A parked market (status.json "blocked") lists no leads and is left out of the homepage totals (spec fix-riversid_ca).
// Runs prepare-data.mjs on a throwaway copy of the app tree, so nothing under the real generated/ or public/ changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const WEB = path.join(import.meta.dirname, "..");

function build(statuses: Record<string, string>) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sfd-blocked-"));
  for (const sub of ["scripts", "lib"]) {
    fs.mkdirSync(path.join(tmp, "web", sub), { recursive: true });
    for (const f of fs.readdirSync(path.join(WEB, sub))) if (/\.(mjs|ts)$/.test(f)) fs.copyFileSync(path.join(WEB, sub, f), path.join(tmp, "web", sub, f));
  }
  const data = path.join(tmp, "data");
  const put = (p: string, o: unknown) => { fs.mkdirSync(path.dirname(path.join(data, p)), { recursive: true }); fs.writeFileSync(path.join(data, p), JSON.stringify(o)); };
  const lead = (tag: string) => ({ tag, addr: tag + " MAIN ST", zip: "92501", owner: "A OWNER", score: 60, value: 300000, why: ["absentee"], signals: {} });
  const mk: Record<string, unknown> = {}, st: Record<string, unknown> = {};
  for (const [k, status] of Object.entries(statuses)) {
    mk[k] = { name: k, st: "CA", sigs: ["all"], sources: "x" };
    put(k + "/leads.json", { updated: "2026-12-13T05:00:00Z", count: 100, hot: 7, leads: [lead("1"), lead("2"), lead("3")] });
    st[k] = { status, count: 100, hot: 7, updated: "2026-12-13T05:00:00Z" };
  }
  put("markets.json", mk);
  put("status.json", { markets: st });
  execFileSync(process.execPath, [path.join(tmp, "web", "scripts", "prepare-data.mjs")], { cwd: path.join(tmp, "web"), env: { ...process.env, SFD_DATA_DIR: data }, stdio: "pipe" });
  const gen = path.join(tmp, "web", "generated");
  return { markets: JSON.parse(fs.readFileSync(path.join(gen, "markets.json"), "utf8")), pulse: JSON.parse(fs.readFileSync(path.join(gen, "pulse.json"), "utf8")), tmp };
}

test("a blocked market lists nothing, is not fresh, and is left out of the pulse sums", () => {
  const { markets, pulse, tmp } = build({ riverside: "blocked", okmarket: "ok" });
  const r = markets.find((m: { key: string }) => m.key === "riverside");
  assert.equal(r.listed, 0);
  assert.equal(r.fresh, false);
  assert.equal(r.blocked, true);
  assert.equal(r.count, 0);
  assert.equal(r.hot, 0);
  const o = markets.find((m: { key: string }) => m.key === "okmarket");
  assert.equal(o.listed, 3);
  assert.equal(o.blocked, undefined);
  assert.equal(pulse.markets, 1);
  assert.equal(pulse.leads, 3);
  assert.equal(pulse.hot, 7);
  assert.equal(pulse.scanned, 100);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, "web", "public", "d", "riverside.json"), "utf8")), []);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("without a blocked status the same data is listed and counted", () => {
  const { markets, pulse, tmp } = build({ riverside: "stale", okmarket: "ok" });
  assert.equal(markets.find((m: { key: string }) => m.key === "riverside").listed, 3);
  assert.equal(pulse.markets, 2);
  assert.equal(pulse.leads, 6);
  fs.rmSync(tmp, { recursive: true, force: true });
});
