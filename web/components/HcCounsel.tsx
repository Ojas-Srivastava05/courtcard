"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { rpc, forSide, HC_OUTCOME, type HcProfile } from "@/lib/db";
import { fmtDate, pct } from "@/lib/fmt";
import Avatar from "@/components/Avatar";
import { courtShort } from "@/components/HcDb";
import { StandingPanel } from "@/components/Standings";
import { Metric, SectionTitle } from "@/components/ui";

const TAG = { fav: ["Favourable", "text-pos"], unf: ["Unfavourable", "text-neg"], part: ["Partly", "text-mid"] } as const;

export default function HcCounsel() {
  const id = useSearchParams().get("id") ?? "";
  const [p, setP] = useState<HcProfile | null | "missing" | "error">(null);
  useEffect(() => {
    if (!id) { setP("missing"); return; }
    rpc<HcProfile>("hc_profile", { p_slug: id, p_limit: 300 })
      .then((d) => { setP(d.advocate ? d : "missing"); if (d.advocate) document.title = `${d.advocate.name} (${d.court?.name}) | Courtcard`; })
      .catch(() => setP("error"));
  }, [id]);
  if (p === null) return <div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (p === "error") return <div className="max-w-6xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">The case database is not reachable right now</h1><p className="text-muted mt-2">Please try again in a minute.</p></div>;
  if (p === "missing") return <div className="max-w-6xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">Advocate not found</h1><Link className="link" href="/high-courts/">Search High Court advocates</Link></div>;
  const a = p.advocate!;
  const scored = a.w + a.l + a.p;
  return (
    <div className="max-w-6xl mx-auto px-5 py-10">
      <nav className="text-xs text-muted mb-6"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/high-courts/" className="hover:text-ink">High Courts</Link> / {p.court ? `High Court · ${courtShort(p.court.name)}` : ""}</nav>
      <div className="flex items-center gap-5">
        <Avatar name={a.name} size={88} />
        <div>
          <div className="eyebrow">{p.court ? `High Court · ${courtShort(p.court.name)}` : ""}</div>
          <h1 className="serif text-4xl font-semibold mt-1">{a.name}</h1>
          <p className="text-sm text-muted mt-1">Named as counsel in High Court orders and judgments, {a.first_year}–{a.last_year}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
        <Metric label="Cases" value={a.apps.toLocaleString("en-IN")} sub="distinct cases (all orders merged)" />
        <Metric label="Outcomes" value={<><span className="text-pos">{a.w}</span> / <span className="text-neg">{a.l}</span> / <span className="text-mid">{a.p}</span></>} sub="favourable / unfavourable / partly" />
        <Metric label="Success rate" value={scored >= 5 ? pct((a.w + a.p / 2) / scored) : "–"} sub={scored >= 5 ? `${scored} scored outcomes` : "fewer than 5 scored outcomes"} />
        <Metric label="Last seen" value={String(a.last_year ?? "–")} sub="year of latest order" />
      </div>
      <p className="text-xs text-muted mt-3">Only cases whose final disposal says allowed, dismissed or partly allowed are scored, and only when the advocate&rsquo;s side is printed. Interim orders and &ldquo;disposed of&rdquo; matters are counted as cases but not scored.</p>

      {p.court && <StandingPanel slug={a.slug} courtCode={p.court.code} />}
      <HcDocket cases={p.cases} />
      <section className="grid lg:grid-cols-2 gap-10 mt-12">
        <div>
          <SectionTitle title="Most frequent opponents" sub="Counsel for the other side in the same cases." />
          {p.opponents.length ? <Peers rows={p.opponents} /> : <p className="text-sm text-muted">None recorded with sides.</p>}
        </div>
        <div>
          <SectionTitle title="Frequent co-counsel" sub="Listed for the same side." />
          {p.cocounsel.length ? <Peers rows={p.cocounsel} /> : <p className="text-sm text-muted">None recorded.</p>}
        </div>
      </section>

      <section className="mt-12">
        <SectionTitle title="Cases" sub={`Newest first${p.cases.length < a.apps ? `, latest ${p.cases.length} of ${a.apps}` : ""}.`} />
        <div className="card overflow-x-auto">
          <table className="data">
            <thead><tr><th>Latest order</th><th>Case</th><th>Side</th><th>Disposal</th><th>For this side</th></tr></thead>
            <tbody>
              {p.cases.map((c) => {
                const f = forSide(c.o, c.side);
                return (
                  <tr key={c.cnr}>
                    <td className="num whitespace-nowrap text-muted">{c.d ? fmtDate(c.d) : "–"}</td>
                    <td><Link className="link" href={`/high-courts/case/?cnr=${c.cnr}`}>{c.t || c.cnr}</Link>{c.n > 1 && <span className="text-xs text-muted"> · {c.n} orders</span>}</td>
                    <td className="text-xs whitespace-nowrap">{c.side === "p" ? "Petitioner" : c.side === "r" ? "Respondent" : "–"}</td>
                    <td className="text-xs">{c.disp || "–"}</td>
                    <td className={`text-xs whitespace-nowrap ${f ? TAG[f][1] : "text-muted"}`}>{f ? TAG[f][0] : "Not scored"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-muted mt-8">Counsel are read automatically from the first pages of each order; names are grouped by spelling within one High Court.
        Outcome labels: {Object.values(HC_OUTCOME).join(", ")}. <Link className="link" href="/methodology/#high-courts">Methodology</Link>.</p>
    </div>
  );
}

function Peers({ rows }: { rows: { slug: string | null; name: string; apps: number; n: number }[] }) {
  return (
    <ul className="card divide-y divide-line text-sm">
      {rows.map((r) => (
        <li key={r.slug ?? r.name} className="flex items-center justify-between px-4 py-2.5">
          <span className="inline-flex items-center gap-2.5"><Avatar name={r.name} size={26} />{r.slug ? <Link className="link" href={`/high-courts/counsel/?id=${r.slug}`}>{r.name}</Link> : r.name}</span>
          <span className="num text-muted">{r.n} case{r.n > 1 ? "s" : ""}</span>
        </li>
      ))}
    </ul>
  );
}

const HC_TICK = { fav: "var(--pos)", unf: "var(--neg)", part: "var(--mid)" } as const;

/** One line per case, oldest to newest, coloured by the outcome for this advocate's side. */
function HcDocket({ cases }: { cases: { cnr: string; d: string | null; t: string; o: string | null; side: string }[] }) {
  const rows = cases.filter((c) => c.d).sort((a, b) => (a.d! < b.d! ? -1 : 1));
  if (rows.length < 3) return null;
  const n = rows.length;
  return (
    <figure className="mt-8">
      <svg viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" className="w-full h-8 block" role="img" shapeRendering="crispEdges"
        aria-label={`${n} cases from ${rows[0].d!.slice(0, 4)} to ${rows[n - 1].d!.slice(0, 4)}, coloured by outcome`}>
        {rows.map((c, i) => {
          const f = forSide(c.o, c.side);
          return <rect key={c.cnr} x={i} y={0} width={n > 400 ? 1 : 0.8} height={10} fill={f ? HC_TICK[f] : "var(--none)"}><title>{`${c.d}: ${c.t}`}</title></rect>;
        })}
      </svg>
      <figcaption className="flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-muted mt-2">
        <span className="num">{fmtDate(rows[0].d!)}</span>
        <span>Each line is one case, oldest to newest: green favourable, amber partly, red unfavourable, grey not scored or side not stated</span>
        <span className="num">{fmtDate(rows[n - 1].d!)}</span>
      </figcaption>
    </figure>
  );
}
