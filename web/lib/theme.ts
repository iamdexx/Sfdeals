// The ONE place the default theme is chosen. "light", "dark" or "system" (follows the device setting).
// A visitor's own toggle choice (saved in localStorage) and a ?theme=light|dark URL parameter override it.
export type ThemeDefault = "light" | "dark" | "system";
export const DEFAULT_THEME: ThemeDefault = "light";

/** Runs in <head> before first paint, so there is no flash of the wrong theme. */
export function themeScript(def: ThemeDefault = DEFAULT_THEME): string {
  return `(function(){var d=${JSON.stringify(def)},t;try{var q=new URLSearchParams(location.search).get('theme');` +
    `if(q==='light'||q==='dark'){localStorage.setItem('sfd_theme',q);t=q}else{t=localStorage.getItem('sfd_theme')}}catch(e){}` +
    `if(t!=='light'&&t!=='dark')t=d==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):d;` +
    `document.documentElement.dataset.theme=t})()`;
}
