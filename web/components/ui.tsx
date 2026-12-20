import Link from "next/link";
import type { IndexRow, Rec } from "@/lib/data";
import { pct, pts, ptsClass } from "@/lib/fmt";
import { profileHref } from "@/lib/links";
import Avatar from "@/components/Avatar";

/** Success rate vs baseline: filled bar = actual, tick = baseline, band = 90% interval. */
export function BaselineBar({ rec, color = "var(--accent)" }: { rec: Rec; color?: string }) {
  if (rec.win === null || rec.exp === null) return <div className="text-xs text-muted">No scored outcomes</div>;
  const ci = rec.ci ?? [rec.win, rec.win];
  return (
    <div>
      <div className="relative h-2.5 w-full bg-panel-2 rounded-full" aria-label={`Success rate ${pct(rec.win)}; baseline ${pct(rec.exp)}`}>
        <div className="absolute inset-y-0 rounded-full opacity-20" style={{ left: `${ci[0] * 100}%`, width: `${(ci[1] - ci[0]) * 100}%`, background: color }} />
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${rec.win * 100}%`, background: color }} />
        <div className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${rec.exp * 100}%` }} title="Baseline" />
      </div>
      <div className="flex justify-between text-[11px] text-muted mt-1.5">
        <span>Success rate {pct(rec.win)}</span>
        <span>Baseline {pct(rec.exp)}</span>
      </div>
    </div>
  );
}

export function RecCells({ r }: { r: Rec }) {
  return (
    <>
      <td className="r num">{r.apps}</td>
      <td className="r num text-pos">{r.w}</td>
      <td className="r num text-neg">{r.l}</td>
      <td className="r num text-mid">{r.p}</td>
      <td className="r num">{pct(r.win)}</td>
      <td className="r num text-muted">{pct(r.exp)}</td>
      <td className={`r num font-medium ${ptsClass(r.dec >= 5 ? r.wae : null)}`}>{r.dec >= 5 ? pts(r.wae) : "–"}</td>
    </>
  );
}

export function RecHead({ first }: { first: string }) {
  return (
    <tr>
      <th>{first}</th>
      <th className="r">Appearances</th>
      <th className="r" title="Favourable outcomes">Fav.</th>
      <th className="r" title="Unfavourable outcomes">Unfav.</th>
      <th className="r" title="Partly favourable outcomes">Partly</th>
      <th className="r">Success</th>
      <th className="r">Baseline</th>
      <th className="r" title="Percentage points relative to baseline (shown from 5 scored outcomes)">Δ pts</th>
    </tr>
  );
}

export function RankTable({ rows, compact = false }: { rows: IndexRow[]; compact?: boolean }) {
  return (
    <table className="data">
      <thead>
        <tr>
          <th className="w-8">#</th>
          <th>Advocate</th>
          <th className="r">Appearances</th>
          {!compact && <th className="r">Scored</th>}
          <th className="r">Success</th>
          <th className="r" title="Adjusted percentage points relative to baseline">Δ baseline</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.slug}>
            <td className="num text-muted">{i + 1}</td>
            <td>
              <span className="inline-flex items-center gap-3">
                <Avatar name={r.name} photo={r.photo} size={32} />
                <span>
                  <Link href={profileHref(r.slug, r.apps)} className="link font-medium">{r.name}</Link>
                  {r.senior && <span className="badge badge-accent ml-2">Senior Advocate</span>}
                </span>
              </span>
            </td>
            <td className="r num">{r.apps}</td>
            {!compact && <td className="r num">{r.n}</td>}
            <td className="r num">{pct(r.win)}</td>
            <td className={`r num font-semibold ${ptsClass(r.wae_shrunk)}`}>{pts(r.wae_shrunk)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Metric({ label, value, sub, cls = "" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; cls?: string }) {
  return (
    <div className="card px-4 sm:px-5 py-4 min-w-0">
      <div className="eyebrow">{label}</div>
      <div className={`serif num text-2xl sm:text-[1.75rem] leading-tight font-semibold mt-1 break-words ${cls}`}>{value}</div>
      {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 mb-4">
      <div>
        <h2 className="serif text-xl sm:text-2xl font-semibold">{title}</h2>
        {sub && <p className="text-sm text-muted mt-1">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
