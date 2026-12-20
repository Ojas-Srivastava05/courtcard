import type { Metadata } from "next";
import Link from "next/link";
import ins from "@/data/insights.json";
import summary from "@/data/summary.json";
import { BarChart, LineChart, StackedShare } from "@/components/Charts";
import Avatar from "@/components/Avatar";
import { profileHref } from "@/lib/links";

export const metadata: Metadata = { title: "Insights", description: "How the Supreme Court of India, its caseload and its bar have changed since 1950." };

const pctf = (v: number) => `${Math.round(v * 100)}%`;

export default function Page() {
  const y = ins.by_year;
  const decades = Object.entries(ins.decades) as [string, { areas: Record<string, number>; advocates: number; top?: { slug: string; name: string; n: number; apps: number; photo?: string | null }[] }][];
  const areaKeys = Array.from(new Set(decades.flatMap(([, d]) => Object.keys(d.areas))));
  const Card = ({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) => (
    <div className="card p-6">
      <h2 className="serif text-xl font-semibold">{title}</h2>
      <p className="text-sm text-muted mt-1 mb-4">{sub}</p>
      {children}
    </div>
  );
  return (
    <div className="max-w-6xl mx-auto px-5 py-10">
      <div className="eyebrow">Insights · {summary.years[0]}–{summary.years[1]}</div>
      <h1 className="serif text-4xl font-semibold mt-1">Seventy-five years of the Supreme Court bar</h1>
      <p className="text-ink-2 mt-3 max-w-3xl">
        Drawn from all {summary.judgments.toLocaleString("en-IN")} reported judgments and recomputed every night. Every chart describes reported judgments
        only, which are a small and changing share of what the Court decides each year.
      </p>
      <div className="grid lg:grid-cols-2 gap-6 mt-10">
        <Card title="Reported judgments per year" sub="How many decisions were published in the official reports.">
          <BarChart data={y.map((d) => ({ x: d.y, y: d.n }))} label="Reported judgments per year" />
        </Card>
        <Card title="Counsel per judgment" sub="Average number of advocates named in the list of appearances.">
          <LineChart data={y.map((d) => ({ x: d.y, y: d.avg_counsel }))} label="Average counsel per judgment" y1={Math.ceil(Math.max(...y.map((d) => d.avg_counsel)) / 5) * 5} fmt={(v) => v.toFixed(0)} />
        </Card>
        <Card title="How often appeals succeed" sub="Share of decided judgments favourable to the appellant or petitioner (partly allowed counts as half). Dashed line: 50%.">
          <LineChart data={y.map((d) => ({ x: d.y, y: d.pet_rate }))} label="Appellant success rate" y1={1} fmt={pctf} refLine={0.5} color="var(--appellant)" />
        </Card>
        <Card title="Judgments with a Senior Advocate" sub="Share of judgments where at least one counsel is designated Senior. Older reports rarely print the designation.">
          <LineChart data={y.map((d) => ({ x: d.y, y: d.senior_share }))} label="Share with a Senior Advocate" y1={1} fmt={pctf} />
        </Card>
      </div>
      <div className="mt-6">
        <Card title="What the Court decides" sub="Subject areas of reported judgments by decade, inferred from headnote keywords.">
          <StackedShare rows={decades.map(([k, d]) => ({ label: k, v: d.areas }))} keys={areaKeys} />
        </Card>
      </div>
      <h2 className="serif text-2xl font-semibold mt-12 mb-1">The busiest advocates of each decade</h2>
      <p className="text-sm text-muted mb-6">By appearances in reported judgments of that decade.</p>
      <div className="grid md:grid-cols-2 gap-6">
        {decades.filter(([, d]) => d.top?.length).map(([k, d]) => (
          <div key={k} className="card p-5">
            <div className="eyebrow mb-3">{k}s</div>
            <ol className="space-y-2.5">
              {d.top!.map((t, i) => (
                <li key={t.slug} className="flex items-center gap-3 text-sm">
                  <span className="w-4 text-muted num">{i + 1}</span>
                  <Avatar name={t.name} photo={t.photo} size={30} />
                  <Link className="link font-medium flex-1" href={profileHref(t.slug, t.apps)}>{t.name}</Link>
                  <span className="text-muted num">{t.n}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
