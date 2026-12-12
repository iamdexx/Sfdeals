// Conversation history for the chat home (pure helpers, no React, so tests can run them). The store lives in history.ts.

export type ThreadMsg = { role: string; text: string };
export type Thread<M extends ThreadMsg = ThreadMsg> = { id: string; title: string; at: number; msgs: M[] };
export const MAX_THREADS = 30;

/** A short title from the first thing the person typed. */
export function titleOf(msgs: ThreadMsg[]): string {
  const first = msgs.find((m) => m.role === "user")?.text.trim().replace(/\s+/g, " ") ?? "";
  if (!first) return "New chat";
  return first.length > 48 ? first.slice(0, 47).trimEnd() + "…" : first;
}

/** Save the current conversation under `id`: new threads go first, an existing one moves first only when it changed.
 *  Returns the same list when nothing changed (so callers can skip a write). Empty conversations are not saved. */
export function upsertThread<M extends ThreadMsg>(list: Thread<M>[], id: string, msgs: M[], now: number): Thread<M>[] {
  if (!msgs.length) return list;
  const old = list.find((t) => t.id === id);
  if (old && old.msgs.length === msgs.length && old.msgs.at(-1)?.text === msgs.at(-1)?.text) return list;
  const next: Thread<M> = { id, title: titleOf(msgs), at: now, msgs };
  return [next, ...list.filter((t) => t.id !== id)].slice(0, MAX_THREADS);
}

export function removeThread<M extends ThreadMsg>(list: Thread<M>[], id: string): Thread<M>[] {
  return list.filter((t) => t.id !== id);
}

/** Group label for the sidebar, like ChatGPT: Today, Yesterday, Previous 7 days, Older. */
export function ageGroup(at: number, now: number): string {
  const day = 86_400_000, start = new Date(now); start.setHours(0, 0, 0, 0);
  const t0 = start.getTime();
  if (at >= t0) return "Today";
  if (at >= t0 - day) return "Yesterday";
  if (at >= t0 - 7 * day) return "Previous 7 days";
  return "Older";
}

/** One sync step from the live chat into history. An empty chat changes nothing (on reload the first render is empty
 *  before localStorage is read, and that must not drop the active thread); only New chat clears it. */
export function syncStep<M extends ThreadMsg>(list: Thread<M>[], active: string | null, msgs: M[], now: number, mkId: () => string): { list: Thread<M>[]; active: string | null } {
  if (!msgs.length) return { list, active };
  const id = active ?? mkId();
  return { list: upsertThread(list, id, msgs, now), active: id };
}

/** Which thread to show on load. ?c=<id> opens that thread; an unknown id opens nothing. Without ?c, the landing page
 *  (`/`) is always a fresh new chat; other chat pages keep the last active thread. Never invents or sends anything. */
export function pickThread(list: { id: string }[], urlId: string | null, active: string | null, landing = false): string | null {
  if (urlId) return list.some((t) => t.id === urlId) ? urlId : null;
  if (landing) return null;
  return active && list.some((t) => t.id === active) ? active : null;
}
