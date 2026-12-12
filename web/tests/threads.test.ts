import { test } from "node:test";
import assert from "node:assert/strict";
import { ageGroup, removeThread, titleOf, upsertThread, type Thread } from "../lib/threads.ts";

const u = (text: string) => ({ role: "user", text }), a = (text: string) => ({ role: "assistant", text });

test("titleOf uses the first user message, trimmed", () => {
  assert.equal(titleOf([]), "New chat");
  assert.equal(titleOf([a("hi"), u("  10 hottest   deals in Phoenix ")]), "10 hottest deals in Phoenix");
  assert.ok(titleOf([u("x".repeat(80))]).endsWith("…"));
  assert.ok(titleOf([u("x".repeat(80))]).length <= 48);
});

test("upsertThread adds, updates, skips empties and unchanged", () => {
  let l: Thread[] = [];
  assert.equal(upsertThread(l, "a", [], 1), l);
  l = upsertThread(l, "a", [u("one")], 1);
  l = upsertThread(l, "b", [u("two")], 2);
  assert.deepEqual(l.map((t) => t.id), ["b", "a"]);
  const same = upsertThread(l, "a", [u("one")], 3);
  assert.equal(same, l);
  l = upsertThread(l, "a", [u("one"), a("reply")], 4);
  assert.deepEqual(l.map((t) => t.id), ["a", "b"]);
  assert.equal(l[0].msgs.length, 2);
  assert.deepEqual(removeThread(l, "a").map((t) => t.id), ["b"]);
});

test("upsertThread caps the list", () => {
  let l: Thread[] = [];
  for (let i = 0; i < 40; i++) l = upsertThread(l, String(i), [u("q" + i)], i);
  assert.equal(l.length, 30);
  assert.equal(l[0].id, "39");
});

test("ageGroup buckets by day", () => {
  const now = new Date(2026, 11, 12, 15).getTime();
  assert.equal(ageGroup(new Date(2026, 11, 12, 1).getTime(), now), "Today");
  assert.equal(ageGroup(new Date(2026, 11, 11, 23).getTime(), now), "Yesterday");
  assert.equal(ageGroup(new Date(2026, 11, 8).getTime(), now), "Previous 7 days");
  assert.equal(ageGroup(new Date(2026, 10, 1).getTime(), now), "Older");
});
