"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { chat, type Msg } from "./assist.ts";
import { localStore } from "./local.ts";
import { pickThread, removeThread, syncStep, type Thread } from "./threads.ts";

// Chat history in this browser (localStorage), like the credits. Works like ChatGPT: the bare `/` is always a fresh
// new chat; once a chat starts its URL becomes /?c=<id>, and reloading that URL restores the exact conversation.
export const threads = localStore<Thread<Msg>[]>("sfd_threads", []);
export const activeThread = localStore<string | null>("sfd_thread_id", null);
const scrolls = localStore<Record<string, number>>("sfd_scroll", {});
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : String(Date.now()));
const noop = () => () => {};
/** False during server render and hydration, true after. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/** Mirrors the live chat into history, keeps ?c=<id> in the URL on chat pages, restores scroll. Mounted once. */
export function useThreadSync(path = "") {
  const msgs = chat.use(), active = activeThread.use(), hydrated = useHydrated();
  const chatPage = path === "/" || path === "/assistant";
  useEffect(() => {
    if (!hydrated) return;
    const cur = activeThread.get(), list = threads.get();
    const next = syncStep(list, cur, msgs, Date.now(), newId);
    if (next.active !== cur) activeThread.set(next.active);
    if (next.list !== list) threads.set(next.list);
  }, [msgs, hydrated]);
  // Once per page load: open the thread named in ?c=, then restore where the person was scrolled.
  const opened = useRef("");
  useEffect(() => {
    if (!hydrated || !chatPage || opened.current === path) return;
    opened.current = path;
    const url = new URLSearchParams(location.search).get("c"), landing = path === "/";
    const id = pickThread(threads.get(), url, activeThread.get(), landing);
    if (id && id !== activeThread.get()) openThread(id);
    else if (!id && landing) newChat(); // the previous chat stays in history, one click away
    // A fresh load or reload always starts at the top of the page (top bar, hero and the chat header visible).
    // This used to restore the saved window position for ?c= chats, which reopened the page scrolled down. The thread
    // itself still opens at its latest message inside the chat window.
    if (!location.hash) window.scrollTo(0, 0);
  }, [hydrated, chatPage, path]);
  useEffect(() => { // keep the URL in step with the active conversation (no navigation, no re-render)
    if (!hydrated || !chatPage) return;
    const u = new URL(location.href);
    if (active) u.searchParams.set("c", active); else u.searchParams.delete("c");
    if (u.href !== location.href) history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  }, [active, hydrated, chatPage]);
  useEffect(() => { // remember the scroll position per conversation
    if (!hydrated || !chatPage) return;
    let t = 0;
    const on = () => { clearTimeout(t); t = window.setTimeout(() => { const id = activeThread.get(); if (id) scrolls.set((s) => ({ ...s, [id]: Math.round(window.scrollY) })); }, 250); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", on); };
  }, [hydrated, chatPage]);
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
