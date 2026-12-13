"use client";
import { selectMarket } from "./assist.ts";
import { localStore } from "./local.ts";

// Market access model, browser-only preview. Deaven's confirmed model for the full product: one market is included
// with the account, every extra market is a paid add-on line item. There is no login or billing in the live app, so
// nothing here charges, locks or hides anything. These three stores live in this browser only; real entitlements will
// be kept and enforced on the server behind auth (docs/specs/auth-and-token-billing.md, "Market access model").
export const includedMarket = localStore<string>("sfd_included_market", "");
/** Markets the visitor tapped "Notify me" on for the portfolio add-on. */
export const addonInterest = localStore<string[]>("sfd_addon_interest", []);
/** Markets whose add-on prompt the visitor dismissed with "Not now". */
export const addonDismissed = localStore<string[]>("sfd_addon_dismissed", []);

const without = (l: string[], k: string) => l.filter((x) => x !== k);
export const setInterest = (k: string, on: boolean) => {
  addonInterest.set((l) => (on ? [...without(l, k), k] : without(l, k)));
  if (on) addonDismissed.set((l) => without(l, k));
};
export const dismissAddon = (k: string) => addonDismissed.set((l) => [...without(l, k), k]);

/** Choose a market. The first one a visitor picks becomes their included market. */
export function pickMarket(key: string) {
  if (!key) return;
  selectMarket(key);
  if (!includedMarket.get()) includedMarket.set(key);
}
