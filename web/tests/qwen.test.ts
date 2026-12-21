import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQwenPayload, callQwenAssistant, getAssistantMode, getQwenConfig, parseUsage, validateAssistantRequest, DEFAULT_QWEN_BASE_URL, DEFAULT_QWEN_MODEL, type FetchLike } from "../lib/qwen.ts";

const KEY = "test-key-not-real";

test("missing or blank key -> template mode, no network call", async () => {
  for (const env of [{}, { QWEN_API_KEY: "" }, { QWEN_API_KEY: "   " }]) {
    assert.equal(getAssistantMode(env), "template");
    assert.equal(getQwenConfig(env).configured, false);
    let calls = 0;
    const f: FetchLike = async () => { calls++; throw new Error("must not be called"); };
    assert.deepEqual(await callQwenAssistant({ prompt: "hot deals" }, env, f), { mode: "template", connected: false, fallback: true });
    assert.equal(calls, 0);
  }
});

test("getQwenConfig applies defaults and overrides, never leaks the key", () => {
  assert.deepEqual(getQwenConfig({}), { configured: false, baseUrl: DEFAULT_QWEN_BASE_URL, model: DEFAULT_QWEN_MODEL });
  const cfg = getQwenConfig({ QWEN_API_KEY: KEY, QWEN_BASE_URL: "https://example.test/v1/", QWEN_MODEL: "qwen-max" });
  assert.deepEqual(cfg, { configured: true, baseUrl: "https://example.test/v1", model: "qwen-max" });
  assert.equal(JSON.stringify(cfg).includes(KEY), false);
  assert.equal(Object.values(cfg).some((v) => String(v).includes(KEY)), false);
  assert.equal(getAssistantMode({ QWEN_API_KEY: KEY }), "qwen");
});

test("configured key -> OpenAI-compatible request, reply and usage parsed", async () => {
  const seen: { url: string; init: Parameters<FetchLike>[1] }[] = [];
  const f: FetchLike = async (url, init) => {
    seen.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ model: "qwen-plus", choices: [{ message: { content: " Here are 3 deals. " } }], usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } }) };
  };
  const r = await callQwenAssistant({ prompt: "top 3 deals", market: "Houston, TX", context: "3 hot tax-sale leads" }, { QWEN_API_KEY: KEY }, f);
  assert.deepEqual(r, { mode: "qwen", connected: true, reply: "Here are 3 deals.", model: "qwen-plus", usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, `${DEFAULT_QWEN_BASE_URL}/chat/completions`);
  assert.equal(seen[0].init.method, "POST");
  assert.equal(seen[0].init.headers.Authorization, `Bearer ${KEY}`);
  assert.ok(seen[0].init.signal instanceof AbortSignal);
  const body = JSON.parse(seen[0].init.body);
  assert.equal(body.model, DEFAULT_QWEN_MODEL);
  assert.equal(body.messages[0].role, "system");
  assert.match(body.messages[0].content, /SF Deals/);
  assert.match(body.messages[1].content, /Market: Houston, TX/);
  assert.match(body.messages[1].content, /3 hot tax-sale leads/);
  assert.match(body.messages[1].content, /top 3 deals$/);
  assert.equal(JSON.stringify(r).includes(KEY), false);
});

test("upstream errors and timeouts come back as clean errors without the key", async () => {
  const bad: FetchLike = async () => ({ ok: false, status: 401, json: async () => ({}) });
  const r1 = await callQwenAssistant({ prompt: "x" }, { QWEN_API_KEY: KEY }, bad);
  assert.deepEqual(r1, { mode: "qwen", connected: false, error: "Qwen request failed (401)", status: 401 });
  const slow: FetchLike = (_u, init) => new Promise((_, rej) => init.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  const r2 = await callQwenAssistant({ prompt: "x" }, { QWEN_API_KEY: KEY }, slow, 5);
  assert.deepEqual(r2, { mode: "qwen", connected: false, error: "Qwen request timed out", status: 504 });
  assert.equal(JSON.stringify([r1, r2]).includes(KEY), false);
});

test("payload and request validation", () => {
  const p = buildQwenPayload({ prompt: "  hello  " });
  assert.equal(p.messages[1].content, "hello");
  assert.equal(p.model, DEFAULT_QWEN_MODEL);
  assert.equal(validateAssistantRequest({ prompt: " deals " }).ok, true);
  assert.deepEqual(validateAssistantRequest({ prompt: " deals ", market: "fresno_ca" }), { ok: true, input: { prompt: "deals", market: "fresno_ca" } });
  for (const bad of [null, [], "x", {}, { prompt: "" }, { prompt: "   " }, { prompt: 5 }, { prompt: "a".repeat(4001) }, { prompt: "ok", market: 1 }, { prompt: "ok", context: [] }]) {
    assert.equal(validateAssistantRequest(bad).ok, false, JSON.stringify(bad)?.slice(0, 40));
  }
  assert.equal(validateAssistantRequest({ prompt: "a".repeat(4000) }).ok, true);
  assert.deepEqual(parseUsage(undefined), { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 });
  assert.deepEqual(parseUsage({ prompt_tokens: 10, completion_tokens: 5 }), { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 });
});
