import type { Metadata } from "next";

// One place for the public site URL, so a custom domain can replace the Vercel one with an env var.
export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sfdeals.vercel.app";
export const SITE_NAME = "SF Deals";
export const DEFAULT_TITLE = "SF Deals: distressed property leads from public records";
export const DEFAULT_DESCRIPTION = "Motivated-seller leads ranked by distress score: tax defaults, code cases, vacancies and more, refreshed from public records.";

/** Canonical, Open Graph and Twitter tags for one page. A page's own openGraph/twitter replaces the layout's, so the
 *  site-wide fields are repeated here. Relative paths resolve against metadataBase. */
export function pageMeta({ title, description, path }: { title: string; description?: string; path: string }): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  return {
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, type: "website", locale: "en_US" },
    twitter: { card: "summary", title, description },
  };
}
