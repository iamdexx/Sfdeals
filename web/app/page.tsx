import Link from "next/link";
import { ChatView, type Prompt, type TopDeal } from "@/components/Assistant.tsx";
import { Hero, Reveal } from "@/components/Hook.tsx";
import { Chip, ScoreBadge } from "@/components/ui.tsx";
import { getMarkets, getPulse } from "@/lib/data.ts";
import { compactMoney } from "@/lib/labels.ts";
import { TOOLS } from "@/lib/nav.ts";
import { ASK_TITLE } from "@/lib/pitch.ts";

// Home: the hook (art panel, pitch, real proof numbers, live feed, one CTA) above the fold; then today's hottest deals
// as a compact carousel, how it works (real photos in the art's duotone), and the assistant as the interaction layer
// with markets and tools under it. Copy: lib/pitch.ts. Design tokens: app/globals.css. Old home: /home-classic.

const PHOTOS = [
  { src: "/img/boarded-gary.svg", alt: "A boarded-up older house with a bare yard", step: "Public records flag it", text: (n: string) => `Tax defaults, code cases, vacancies and liens from ${n} county and city feeds, checked every few hours.` },
  { src: "/img/abandoned-mosca.svg", alt: "An abandoned farmhouse on open land", step: "We score the owner", text: () => "Every property gets a seller score. The more signs of distress on record, the higher it ranks." },
  { src: "/img/hero-porch.svg", alt: "An older brick house with a lit porch at night", step: "You make the call", text: () => "Ask in plain English, save the deal, and see what to offer. Real addresses and owners, no sign-up." },
];

function MiniDeal({ r }: { r: TopDeal }) {
  const chip = r.c[0];
  return (
    <Link href={`/m/${r.mk}/${r.id}`} className="lift block w-[17.5rem] shrink-0 snap-start rounded-[1.25rem] border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{r.a || "Address on file"}</p><p className="truncate text-sm text-muted">{r.name}</p></div>
        <ScoreBadge score={r.s} sev={r.sev} />
      </div>
      {chip && <div className="mt-3"><Chip sev={chip[1]} className="max-w-full">{chip[0]}</Chip></div>}
      <p className="mt-3 border-t border-line pt-2 text-sm text-muted num">{r.v > 0 ? <>County value <b className="text-text">{compactMoney(r.v)}</b></> : r.w > 0 ? <>Owes <b className="text-text">{compactMoney(r.w)}</b></> : "Open the deal for details"}</p>
    </Link>
  );
}

export default function Home() {
  const markets = getMarkets(), pulse = getPulse();
  const live = markets.filter((m) => m.listed > 0);
  const top: TopDeal[] = live.flatMap((m) => m.top.map((r) => ({ ...r, name: `${m.name}, ${m.st}` }))).sort((a, b) => b.s - a.s).slice(0, 8);
  const am = markets.map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue }));
  const big = [...live].sort((a, b) => b.listed - a.listed);
  const [m1, m2, m3] = [big[0], big[1] ?? big[0], big[2] ?? big[0]];
  const sig2 = m2?.sigs[0]?.label.toLowerCase();
  const prompts: Prompt[] = m1 ? [
    { label: `10 hottest deals in ${m1.name}`, q: `Give me the 10 hottest deals in ${m1.name}`, sub: `${m1.listed.toLocaleString("en-US")} ranked properties` },
    { label: sig2 ? `${sig2[0].toUpperCase()}${sig2.slice(1)} in ${m2.name}` : `Hot deals in ${m2.name}`, q: sig2 ? `${sig2} in ${m2.name}` : `hot deals in ${m2.name}`, sub: "Straight from county records" },
    { label: `Who buys houses in ${m3.name}?`, q: `buyers in ${m3.name}`, sub: "Cash buyers from deed records" },
    { label: "What should I offer on a house?", q: "what should I offer", sub: "Plain-English offer calculator" },
  ] : [];
  const askHead = (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Ask AI · preview</p>
      <h2 className="mt-2 text-3xl font-extrabold md:text-4xl">{ASK_TITLE}</h2>
      <p className="mx-auto mt-2 max-w-xl text-muted">Type a city, a ZIP or what you&apos;re after. You get real properties back, ranked by how likely the owner is to sell.</p>
    </>
  );
  const below = (
    <div className="mt-12 space-y-10">
      <section aria-labelledby="mk-h">
        <div className="mb-3 flex items-end justify-between gap-4"><h3 id="mk-h" className="font-display text-xl font-bold">{pulse.markets} metros and counting</h3><Link href="/m" className="text-sm font-medium text-accent hover:underline">All markets →</Link></div>
        <div className="flex flex-wrap gap-2">{big.slice(0, 14).map((m) => (
          <Link key={m.key} href={`/m/${m.key}`} className="lift inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-medium shadow-card">{m.name}, {m.st}<span className="num text-xs text-faint">{m.listed.toLocaleString("en-US")}</span></Link>
        ))}</div>
      </section>
      <section aria-labelledby="tools-h">
        <h3 id="tools-h" className="mb-3 font-display text-xl font-bold">Tools</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {TOOLS.filter((t) => t.href.startsWith("/tools/")).map(({ href, icon, label, desc }) => (
            <Link key={href} href={href} title={desc} className="lift rounded-[1.25rem] border border-line bg-surface p-4 shadow-card">
              <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">{icon}</span>
              <span className="mt-3 block font-semibold">{label}</span><span className="mt-0.5 block text-sm text-muted">{desc}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
  return (
    <>
      <Hero pulse={pulse} />
      <Reveal className="mt-16 md:mt-24">
        <section id="today" aria-labelledby="today-h" className="scroll-mt-20">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Today</p><h2 id="today-h" className="mt-1 text-3xl font-extrabold md:text-4xl">The hottest deal in each market</h2></div>
            <Link href="/deals" className="shrink-0 text-sm font-medium text-accent hover:underline">All top deals →</Link>
          </div>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 [scrollbar-width:thin]">{top.map((r) => <MiniDeal key={r.mk + r.id} r={r} />)}</div>
        </section>
      </Reveal>
      <Reveal className="mt-14 md:mt-20">
        <section aria-labelledby="how-h" className="ink-panel scan-edge relative overflow-hidden rounded-[32px] p-6 shadow-[0_40px_100px_-40px_rgba(4,120,87,.6)] md:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">How it works</p>
          <h2 id="how-h" className="mt-1 max-w-2xl text-3xl font-extrabold md:text-4xl">From a public record to a phone call in three steps.</h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {PHOTOS.map((p, i) => (
              <li key={p.src} className="group overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.04]">
                <div className="relative aspect-[3/2] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt={p.alt} width={960} height={640} loading="lazy" decoding="async" className="size-full object-cover grayscale contrast-125 transition duration-700 group-hover:scale-105" />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-emerald-500/55 via-[#05140f]/40 to-[#05140f]/85 mix-blend-multiply" />
                  <div aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.06)_1px,transparent_1px)] bg-[size:28px_28px]" />
                  <span className="absolute left-4 top-4 grid size-10 place-items-center rounded-full border border-emerald-300/60 bg-[#052e22] font-display text-lg font-bold text-emerald-200 shadow-[0_0_24px_-4px_rgba(52,211,153,.9)]">{i + 1}</span>
                </div>
                <div className="p-5"><h3 className="font-display text-xl font-bold text-white">{p.step}</h3><p className="mt-1 text-sm leading-relaxed text-white/70">{p.text(pulse.feedsOk.toLocaleString("en-US"))}</p></div>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>
      <Reveal className="mt-14 md:mt-20">
        <section id="ask" aria-label="Ask AI" className="scroll-mt-16 rounded-[32px] border border-line bg-surface/80 px-4 py-10 shadow-card backdrop-blur md:px-10 md:py-14">
          <ChatView variant="home" markets={am} hero={askHead} below={below} prompts={prompts} top={top} />
        </section>
      </Reveal>
    </>
  );
}
