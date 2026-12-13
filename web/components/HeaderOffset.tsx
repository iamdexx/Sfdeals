"use client";
import { useLayoutEffect } from "react";

/** Publishes the real height of the sticky site header as --hdr on <html>, so sticky bars under it (the Deals filter bar)
 *  sit flush against it at every width instead of guessing a Tailwind offset. globals.css holds the pre-measure fallback. */
export function HeaderOffset() {
  useLayoutEffect(() => {
    const el = document.querySelector("body > header, #app-header, header");
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--hdr", `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => { ro.disconnect(); document.documentElement.style.removeProperty("--hdr"); };
  }, []);
  return null;
}
