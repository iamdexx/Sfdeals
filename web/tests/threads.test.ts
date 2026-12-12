import { test } from "node:test";
import assert from "node:assert/strict";
import { ageGroup, pickThread, removeThread, syncStep, titleOf, upsertThread, type Thread } from "../lib/threads.ts";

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

test("restore on reload: the active chat survives the empty first render and is not duplicated", () => {
  // Saved state before the reload: one conversation, active.
  const msgs = [u("10 hottest deals in Omaha"), a("reply")];
  let list: Thread[] = upsertThread([], "t1", msgs, 1), active: string | null = "t1";
  let made = 0; const mk = () => "new" + ++made;
  // First render after reload sees an empty chat (storage not read yet): nothing changes.
  ({ list, active } = syncStep(list, active, [], 2, mk));
  assert.equal(active, "t1"); assert.equal(list.length, 1);
  // Then the stored messages arrive: same thread, no new one, nothing sent.
  ({ list, active } = syncStep(list, active, msgs, 3, mk));
  assert.equal(active, "t1"); assert.equal(list.length, 1); assert.equal(made, 0);
  assert.equal(list[0].msgs.length, 2);
  // Refreshing the chat's own URL (?c=t1) restores it exactly.
  assert.equal(pickThread(list, "t1", null, true), "t1");
  // The bare landing page is a fresh chat even though history exists; /assistant keeps the active one.
  assert.equal(pickThread(list, null, "t1", true), null);
  assert.equal(pickThread(list, null, "t1", false), "t1");
});

test("pickThread: ?c= opens that thread, unknown ids fall back to the landing", () => {
  const list = [{ id: "b" }, { id: "a" }];
  assert.equal(pickThread(list, "a", "b", true), "a");
  assert.equal(pickThread(list, "zzz", "b", true), null);
  assert.equal(pickThread([], "zzz", null, true), null);
  assert.equal(pickThread(list, null, "b", true), null);
  assert.equal(pickThread(list, null, "gone"), null);
});

test("only New chat starts a new thread", () => {
  let made = 0; const mk = () => "n" + ++made;
  const s1 = syncStep([], null, [u("first")], 1, mk);
  assert.equal(s1.active, "n1");
  const s2 = syncStep(s1.list, s1.active, [u("first"), a("r"), u("second")], 2, mk);
  assert.equal(s2.active, "n1"); assert.equal(s2.list.length, 1);
  const s3 = syncStep(s2.list, null, [u("fresh")], 3, mk); // after New chat (active cleared)
  assert.equal(s3.active, "n2"); assert.equal(s3.list.length, 2);
});
