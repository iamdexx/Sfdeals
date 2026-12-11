// Pages Function for the founding list (the only billing route) + zero-auth guard on every function file.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const m = await import("../sfdeals/pages_functions/api/founding.js");
const kv = () => { const d = new Map(); return { d, put: async (k, v) => d.set(k, v) }; };
const post = (env, body) => m.onRequestPost({ request: new Request("https://x/api/founding", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), env });

test("founding: stores only an email, no credentials needed, duplicates collapse", async () => {
  const INBOUND = kv();
  assert.equal((await post({ INBOUND }, { email: "A@X.com " })).status, 200);
  assert.equal((await post({ INBOUND }, { email: "a@x.com" })).status, 200);
  assert.equal(INBOUND.d.size, 1);
  const [[k, v]] = [...INBOUND.d]; assert.equal(k, "founding:a@x.com");
  assert.deepEqual(Object.keys(JSON.parse(v)).sort(), ["at", "email"]);
});
test("founding: bad email 400, honeypot ignored, missing KV 503, no GET handler (nothing readable)", async () => {
  const INBOUND = kv();
  assert.equal((await post({ INBOUND }, { email: "nope" })).status, 400);
  assert.equal((await post({ INBOUND }, "not json")).status, 400);
  assert.equal((await post({ INBOUND }, { email: "a@x.com", website: "spam" })).status, 200); assert.equal(INBOUND.d.size, 0);
  assert.equal((await post({}, { email: "a@x.com" })).status, 503);
  assert.equal(m.onRequestGet, undefined);
  assert.equal((await m.onRequestOptions()).status, 200);
});
test("ZERO AUTH: the billing function has no auth, token or 401/403 handling and only the allowed route files exist", () => {
  const src = fs.readFileSync(path.join(root, "sfdeals/pages_functions/api/founding.js"), "utf8");
  assert.ok(!/authorization|bearer|token|password|secret|cookie|40[13]\b/i.test(src.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n")));
  const files = fs.readdirSync(path.join(root, "sfdeals/pages_functions"), { recursive: true }).filter((f) => f.endsWith(".js")).sort();
  assert.deepEqual(files, ["api/founding.js", "api/inbound.js"]);
});
