import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { AppShell } from "@/components/Nav.tsx";
import { getMarkets } from "@/lib/data.ts";
import { DEFAULT_THEME, themeScript } from "@/lib/theme.ts";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display-face", display: "swap" });

export const metadata: Metadata = {
  title: { default: "SF Deals: distressed property leads from public records", template: "%s · SF Deals" },
  description: "Motivated-seller leads ranked by distress score: tax defaults, code cases, vacancies and more, refreshed from public records.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#05140f" }, { media: "(prefers-color-scheme: dark)", color: "#05140f" }], width: "device-width", initialScale: 1, viewportFit: "cover" };


// The homepage always opens at the top. The browser restores the previous scroll position on reload after our own
// reset runs, so turn that restoration off for / before it happens (a URL hash still jumps to its target).
const scrollScript = `try{if(location.pathname==="/"&&!location.hash&&"scrollRestoration" in history){history.scrollRestoration="manual";scrollTo(0,0);addEventListener("pageshow",function(){if(!location.hash)scrollTo(0,0)})}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const markets = getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue }));
  return (
    <html lang="en" data-theme={DEFAULT_THEME === "dark" ? "dark" : "light"} className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript() }} /><script dangerouslySetInnerHTML={{ __html: scrollScript }} /></head>
      <body className="font-sans antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">Skip to content</a>
        <AppShell markets={markets}>{children}</AppShell>
      </body>
    </html>
  );
}
