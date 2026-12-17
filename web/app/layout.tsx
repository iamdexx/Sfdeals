import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { AppShell } from "@/components/Nav.tsx";
import { getMarkets } from "@/lib/data.ts";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, SITE, SITE_NAME } from "@/lib/site.ts";
import { DEFAULT_THEME, themeScript } from "@/lib/theme.ts";
import { withShortLabels } from "@/lib/markets.ts";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display-face", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: DEFAULT_TITLE, template: "%s · SF Deals" },
  description: DEFAULT_DESCRIPTION,
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US" },
  twitter: { card: "summary" },
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/icon.svg", sizes: "any", type: "image/svg+xml" }], apple: [{ url: "/icons/180", sizes: "180x180", type: "image/png" }] },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F6F3EE" }, { media: "(prefers-color-scheme: dark)", color: "#1B1814" }], width: "device-width", initialScale: 1, viewportFit: "cover" };


// The homepage always opens at the top. The browser restores the previous scroll position on reload after our own
// reset runs, so turn that restoration off for / before it happens (a URL hash still jumps to its target).
const scrollScript = `try{if(location.pathname==="/"&&!location.hash&&"scrollRestoration" in history){history.scrollRestoration="manual";scrollTo(0,0);addEventListener("pageshow",function(){if(!location.hash)scrollTo(0,0)})}}catch(e){}`;


// Returning visitors: the assistant panel's saved width (localStorage sfd_panel, clamped to the 320-640 drag range) is set
// before first paint, so the docked panel and the page do not first draw at the 480px default and then jump to the saved width.
const panelWidthScript = `try{var p=JSON.parse(localStorage.getItem("sfd_panel")||"null");if(p&&typeof p.w==="number"&&isFinite(p.w)){document.documentElement.style.setProperty("--apw-saved",Math.round(Math.max(320,Math.min(640,p.w)))+"px")}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const markets = withShortLabels(getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue })));
  return (
    <html lang="en" data-theme={DEFAULT_THEME === "dark" ? "dark" : "light"} className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript() }} /><script dangerouslySetInnerHTML={{ __html: scrollScript }} /><script dangerouslySetInnerHTML={{ __html: panelWidthScript }} /></head>
      <body className="font-sans antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">Skip to content</a>
        <AppShell markets={markets}>{children}</AppShell>
      </body>
    </html>
  );
}
