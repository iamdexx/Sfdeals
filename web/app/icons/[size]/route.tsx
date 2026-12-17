import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import path from "node:path";

// PNG app icons rendered at build time from app/icon.svg (the terracotta tile with the paper "SF"), so the manifest and the
// apple-touch icon get PNGs without committing binary files. The old root icon-192.png / icon-512.png stay unreferenced.
// /icons/192 and /icons/512 keep the SVG's rounded tile; /icons/180 (apple-touch) is full-bleed, because iOS rounds it itself.
const SIZES: Record<string, { px: number; square: boolean }> = {
  "180": { px: 180, square: true },
  "192": { px: 192, square: false },
  "512": { px: 512, square: false },
};

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(SIZES).map((size) => ({ size })); }

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const s = SIZES[size];
  if (!s) return new Response("Not found", { status: 404 });
  let svg = readFileSync(path.join(process.cwd(), "app", "icon.svg"), "utf8");
  if (s.square) svg = svg.replace('rx="14"', 'rx="0"');
  const src = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
  // eslint-disable-next-line @next/next/no-img-element -- ImageResponse (satori) only renders plain <img>
  return new ImageResponse(<img src={src} alt="" width={s.px} height={s.px} />,
    { width: s.px, height: s.px, headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
