// Visible feedback when the chat changes below the fold: scroll the new or updated block into view, then flash it.

/** True when the newest message was appended to the same conversation (not a reload, restore or thread switch). */
export function isAppend(prevLast: string | null | undefined, ids: string[]): boolean {
  if (prevLast === undefined || !ids.length) return false;
  const last = ids[ids.length - 1];
  if (last === prevLast) return false;
  if (prevLast === null) return ids.length <= 2; // first message(s) of a fresh chat
  return ids.includes(prevLast);
}

/** "12 → 7 deals" style label for a result count change. */
export const countChange = (from: number, to: number) => (from === to ? `${to} deal${to === 1 ? "" : "s"} (same)` : `${from} → ${to} deal${to === 1 ? "" : "s"}`);

export const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Smooth-scroll el into view (instant with reduced motion) and flash it briefly. */
export function reveal(el: Element | null | undefined, block: ScrollLogicalPosition = "start") {
  if (!el) return;
  el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block });
  el.classList.remove("flash"); void (el as HTMLElement).offsetWidth; el.classList.add("flash");
  window.setTimeout(() => el.classList.remove("flash"), 1400);
}

/** Scroll el into view INSIDE its chat scroller ([data-scroller]) without moving the page, then flash it.
 *  "start" puts its top at the top of the chat window; "nearest" only scrolls if it is out of view. */
export function revealIn(el: Element | null | undefined, block: "start" | "nearest" = "start") {
  if (!el) return;
  const sc = el.closest("[data-scroller]") as HTMLElement | null;
  if (!sc) return reveal(el, block);
  const r = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
  const top = r.top - s.top + sc.scrollTop - 8;
  const out = r.top < s.top || r.bottom > s.bottom;
  const dest = block === "nearest" && r.bottom > s.bottom && r.height < s.height ? sc.scrollTop + (r.bottom - s.bottom) + 8 : top;
  if (block === "start" || out) {
    // Long jumps would take a second to glide; skip most of the distance, then glide the last stretch.
    if (!reducedMotion() && Math.abs(dest - sc.scrollTop) > sc.clientHeight * 1.5) sc.scrollTop = dest - Math.sign(dest - sc.scrollTop) * sc.clientHeight * 0.6;
    sc.scrollTo({ top: dest, behavior: reducedMotion() ? "auto" : "smooth" });
  }
  el.classList.remove("flash"); void (el as HTMLElement).offsetWidth; el.classList.add("flash");
  window.setTimeout(() => el.classList.remove("flash"), 1400);
}
/** Near the bottom of a scroller (within px). */
export const atBottom = (sc: { scrollTop: number; scrollHeight: number; clientHeight: number }, px = 80) => sc.scrollHeight - sc.scrollTop - sc.clientHeight <= px;
