import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_THEME, themeScript } from "../lib/theme.ts";

// Runs the head script against a fake page to check the order: ?theme= param, then saved choice, then the default.
function run(def: "light" | "dark" | "system", search = "", saved: string | null = null, prefersDark = false) {
  const store: Record<string, string> = saved ? { sfd_theme: saved } : {};
  const doc = { documentElement: { dataset: {} as Record<string, string> } };
  new Function("location", "localStorage", "matchMedia", "document", themeScript(def))(
    { search }, { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
    () => ({ matches: prefersDark }), doc);
  return { theme: doc.documentElement.dataset.theme, saved: store.sfd_theme };
}

test("default theme is one setting and light/dark/system all resolve", () => {
  assert.ok(["light", "dark", "system"].includes(DEFAULT_THEME));
  assert.equal(run("light").theme, "light");
  assert.equal(run("dark").theme, "dark");
  assert.equal(run("system", "", null, true).theme, "dark");
  assert.equal(run("system", "", null, false).theme, "light");
});

test("saved choice beats the default; ?theme= beats both and is remembered", () => {
  assert.equal(run("light", "", "dark").theme, "dark");
  assert.deepEqual(run("light", "?theme=dark", "light"), { theme: "dark", saved: "dark" });
  assert.equal(run("dark", "?theme=bogus").theme, "dark");
});
