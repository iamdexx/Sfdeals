"use client";
import { useEffect } from "react";
import { chat, type Msg } from "./assist.ts";
import { localStore } from "./local.ts";
import { removeThread, upsertThread, type Thread } from "./threads.ts";

// Chat history in this browser (localStorage): the sidebar lists past conversations, New chat starts a fresh one.
export const threads = localStore<Thread<Msg>[]>("sfd_threads", []);
export const activeThread = localStore<string | null>("sfd_thread_id", null);
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()));

/** Mirrors the live chat into the history list. Mounted once, in the app shell. */
export function useThreadSync() {
  const msgs = chat.use();
  useEffect(() => {
    if (!msgs.length) { if (activeThread.get()) activeThread.set(null); return; }
    let id = activeThread.get();
    if (!id) { id = newId(); activeThread.set(id); }
    const list = threads.get(), next = upsertThread(list, id, msgs, Date.now());
    if (next !== list) threads.set(next);
  }, [msgs]);
}

export function newChat() { chat.set([]); activeThread.set(null); }
export function openThread(id: string) {
  const t = threads.get().find((x) => x.id === id);
  if (!t) return;
  activeThread.set(t.id); chat.set(t.msgs);
}
export function deleteThread(id: string) {
  threads.set((l) => removeThread(l, id));
  if (activeThread.get() === id) newChat();
}
