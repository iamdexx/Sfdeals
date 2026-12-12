import type { Metadata } from "next";
import { Card } from "@/components/ui.tsx";

export const metadata: Metadata = { title: "Call script" };

const STEPS: [string, string][] = [
  ["Introduce yourself", "“Hi, is this [owner name]? My name is [your name], I'm a local home buyer. I'm calling about the property at [address]. Do you have a minute?”"],
  ["Ask, don't assume", "“I buy houses in the area and wanted to ask whether you'd ever consider selling it.” Don't mention taxes, liens, code cases, a death in the family or any other record. Let them tell you their situation."],
  ["Listen", "“What would you want to do with the property if timing and price worked for you?” Ask about condition, occupancy and timing. Take notes."],
  ["Be clear about what you are", "“I'd buy it as-is and can close on your timeline. I'm an investor, so my offer will be below full retail value, and you're welcome to compare it with listing through an agent.”"],
  ["Next step", "“Could I take a look at the property this week, and then send you a written offer?” Confirm the best number and time."],
  ["If they say no", "“Understood, thanks for your time. I won't call again.” Then mark the number do-not-call and keep that promise."],
];

export default function CallScript() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">Call script</h1>
      <p className="mt-1 text-muted">A short, respectful opener for owner calls. Adapt the words; keep the rules.</p>
      <ol className="mt-6 space-y-3">
        {STEPS.map(([h, t], i) => (
          <li key={h}><Card className="flex gap-4 p-4"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent">{i + 1}</span><div><h2 className="font-semibold">{h}</h2><p className="mt-1 text-muted">{t}</p></div></Card></li>
        ))}
      </ol>
      <Card className="mt-6 p-4 text-sm text-muted">
        <b className="text-text">Before you dial:</b> check the National Do Not Call Registry and your state&apos;s rules, call only between 8 am and 9 pm the owner&apos;s local time, never use an autodialer or prerecorded message on cell phones without consent, and get consent before recording a call (California and several other states require everyone&apos;s consent). This is general guidance, not legal advice.
      </Card>
    </div>
  );
}
