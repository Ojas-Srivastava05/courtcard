import Link from "next/link";
import type { Profile, Rec } from "@/lib/data";
import { BaselineBar, Metric, RecCells, RecHead, SectionTitle } from "@/components/ui";
import CaseLog from "@/components/CaseLog";
import Avatar, { PhotoCredit } from "@/components/Avatar";
import { pct, pts, ptsClass } from "@/lib/fmt";
import { profileHref } from "@/lib/links";

/** Presentational profile; used by the prebuilt pages and the client-rendered long-tail page. */
export default function ProfileView({ p }: { p: Profile }) {
  const r = p.record;
  const small = r.dec < 15;
  const sides: [string, Rec | undefined, string][] = [
    ["For appellants / petitioners", p.by_side["Appellant / Petitioner"] ?? p.by_side["Appellant / petitioner"], "var(--appellant)"],
    ["For respondents", p.by_side["Respondent"], "var(--respondent)"],
  ];

  return (
    <div>
      {/* header */}
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-5 pt-8 pb-10">
          <nav className="text-xs text-muted mb-6">
            <Link href="/" className="hover:text-ink">Home</Link> <span className="mx-1">/</span>
            <Link href="/rankings/" className="hover:text-ink">Advocates</Link> <span className="mx-1">/</span>
            <span className="text-ink-2">{p.name}</span>
          </nav>
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex items-start gap-5 md:gap-7">
            <div className="shrink-0">
              <Avatar name={p.name} photo={p.person?.photo} size={112} className="shadow-sm" />
            </div>
            <div>
              <h1 className="serif text-4xl md:text-5xl font-semibold text-ink">{p.name}</h1>
              {p.person?.desc && (
                <p className="text-ink-2 mt-2">
                  {p.person.desc.charAt(0).toUpperCase() + p.person.desc.slice(1)}
                  {p.person.wiki && <> · <a className="link" href={p.person.wiki} target="_blank" rel="noopener noreferrer">Wikipedia</a></>}
                </p>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                {p.tags.map((t) => (
                  <span key={t} className={`badge ${t.startsWith("Common") || t.startsWith("Name may") ? "badge-warn" : t.includes("Senior") || t.includes("General") ? "badge-accent" : ""}`}>{t}</span>
                ))}
              </div>
              <p className="text-sm text-muted mt-3">
                Appearances in reported judgments, {p.first_year === p.last_year ? p.first_year : `${p.first_year}–${p.last_year}`}
                {p.variants.length > 1 && <> · Also printed as: {p.variants.slice(1).join("; ")}</>}
              </p>
              <PhotoCredit photo={p.person?.photo} />
            </div>
            </div>
            <Link href={`/compare/?a=${p.slug}`} className="btn">Compare with another advocate</Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            <Metric label="Appearances" value={r.apps} sub={`${r.dec} with a scored outcome`} />
            <Metric
              label="Outcomes"
              value={<span><span className="text-pos">{r.w}</span><span className="text-muted text-xl"> / </span><span className="text-neg">{r.l}</span><span className="text-muted text-xl"> / </span><span className="text-mid">{r.p}</span></span>}
              sub="Favourable / unfavourable / partly"
            />
            <Metric label="Success rate" value={pct(r.win)} sub={r.ci ? `90% interval ${pct(r.ci[0])}–${pct(r.ci[1])}` : "No scored outcomes"} />
            <Metric label="Relative to baseline" value={pts(r.wae_shrunk)} cls={ptsClass(r.wae_shrunk)} sub={`Adjusted percentage points · baseline ${pct(r.exp)}`} />
          </div>
          <Docket cases={p.cases} />
          {small && (
            <p className="text-xs text-mid mt-4">
              Fewer than 15 scored outcomes: this profile is not ranked, and the baseline comparison is adjusted strongly toward zero.
            </p>
          )}
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-5">
        {/* by side */}
        <section className="py-10 border-b rule">
          <SectionTitle title="Outcomes by side represented" sub="Each side has its own baseline: appeals that reach a reported judgment are allowed more often than not." />
          <div className="grid md:grid-cols-2 gap-5">
            {sides.map(([label, rec, color]) => (
              <div key={label} className="card p-6">
                <div className="flex justify-between items-baseline gap-3">
                  <h3 className="font-semibold">{label}</h3>
                  <span className="text-sm text-muted num">{rec?.apps ?? 0} appearances</span>
                </div>
                {rec && rec.dec > 0 ? (
                  <>
                    <div className="mt-5"><BaselineBar rec={rec} color={color} /></div>
                    <div className="grid grid-cols-3 gap-3 mt-5 text-sm">
                      <Mini l="Favourable / unfav. / partly" v={`${rec.w} / ${rec.l} / ${rec.p}`} />
                      <Mini l="Success vs baseline" v={`${pct(rec.win)} vs ${pct(rec.exp)}`} />
                      <Mini l="Difference" v={rec.dec >= 5 ? `${pts(rec.wae)} pts` : "–"} cls={ptsClass(rec.dec >= 5 ? rec.wae : null)} />
                    </div>
                  </>
                ) : <p className="text-sm text-muted mt-4">No scored outcomes for this side.</p>}
              </div>
            ))}
          </div>
        </section>

        {/* breakdowns */}
        <section className="py-10 border-b rule grid gap-10">
          <Breakdown title="By subject area" sub="Subject areas are inferred from headnote keywords." data={p.by_area} />
          <div className="grid lg:grid-cols-2 gap-10">
            <Breakdown title="By role" sub="As printed in the list of appearances." data={p.by_role} />
            <Breakdown title="By participation" sub="Whether the judgment names the advocate as making submissions." data={p.by_argued} />
          </div>
          <div className="grid lg:grid-cols-2 gap-10">
            <Breakdown title="By jurisdiction" data={p.by_juris} />
          </div>
        </section>

        <section className="py-10 border-b rule">
          <SectionTitle title="Appearances by year" />
          <YearBars data={p.by_year} />
        </section>

        {/* counsel network */}
        <section className="py-10 border-b rule grid lg:grid-cols-[1.4fr_1fr] gap-10">
          <div>
            <SectionTitle title="Frequent opposing counsel" sub="Lead, senior and law-officer counsel on the other side of a scored judgment." />
            {p.opponents.length ? (
              <div className="card scroll-x">
                <table className="data">
                  <thead><tr><th>Advocate</th><th className="r">Judgments</th><th className="r">Outcomes for {p.name.split(" ").slice(-1)[0]}</th><th /></tr></thead>
                  <tbody>
                    {p.opponents.map((o) => (
                      <tr key={o.slug}>
                        <td><span className="inline-flex items-center gap-2.5"><Avatar name={o.name} photo={o.photo} size={26} /><Link className="link" href={profileHref(o.slug, o.apps)}>{o.name}</Link></span></td>
                        <td className="r num">{o.w + o.l + o.p}</td>
                        <td className="r num whitespace-nowrap"><span className="text-pos">{o.w}</span> / <span className="text-neg">{o.l}</span> / <span className="text-mid">{o.p}</span></td>
                        <td className="r"><Link className="text-xs link" href={`/compare/?a=${p.slug}&b=${o.slug}`}>Compare</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-muted">No recorded instances as lead counsel.</p>}
          </div>
          <div>
            <SectionTitle title="Frequent co-counsel" sub="Listed for the same party." />
            {p.cocounsel.length ? (
              <ul className="card divide-y divide-line text-sm">
                {p.cocounsel.map((c) => (
                  <li key={c.slug} className="flex items-center justify-between px-4 py-2.5">
                    <span className="inline-flex items-center gap-2.5"><Avatar name={c.name} photo={c.photo} size={26} /><Link className="link" href={profileHref(c.slug, c.apps)}>{c.name}</Link></span>
                    <span className="num text-muted">{c.n} judgments</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">None recorded.</p>}
          </div>
        </section>

        {/* record */}
        <section className="py-10">
          <SectionTitle
            title="Judgments"
            sub="The complete record behind the figures above. Baseline is the usual favourable-outcome rate for the side represented in that jurisdiction."
            right={<Link className="text-sm link whitespace-nowrap" href="/about/">Report an error</Link>}
          />
          <CaseLog slug={p.slug} initial={p.cases.slice(0, 25)} total={p.cases.length} />
        </section>
      </div>
    </div>
  );
}

function Mini({ l, v, cls = "" }: { l: string; v: string; cls?: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted">{l}</div>
      <div className={`num font-semibold mt-0.5 ${cls}`}>{v}</div>
    </div>
  );
}

function Breakdown({ title, sub, data }: { title: string; sub?: string; data: Record<string, Rec> }) {
  return (
    <div>
      <SectionTitle title={title} sub={sub} />
      <div className="card overflow-x-auto">
        <table className="data">
          <thead><RecHead first="" /></thead>
          <tbody>
            {Object.entries(data).map(([k, v]) => (
              <tr key={k}><td className="font-medium">{k}</td><RecCells r={v} /></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function YearBars({ data }: { data: Record<string, Rec> }) {
  const years = Object.keys(data).sort();
  const max = Math.max(...years.map((y) => data[y].apps));
  return (
    <div className="card p-6">
      <div className={`flex items-end h-44 ${years.length > 16 ? "gap-px" : "gap-3"}`}>
        {years.map((y, i) => {
          const r = data[y];
          const h = (n: number) => `${(n / max) * 100}%`;
          return (
            <div key={y} className="flex-1 min-w-0 max-w-14 h-full flex flex-col justify-end" title={`${y}: ${r.apps} appearances (${r.w} favourable, ${r.l} unfavourable, ${r.p} partly)`}>
              {years.length <= 16 && <div className="num text-[11px] text-center text-muted mb-1">{r.apps}</div>}
              <div className="flex flex-col-reverse rounded-sm overflow-hidden" style={{ height: h(r.apps) }}>
                <div style={{ height: `${(r.w / r.apps) * 100}%`, background: "var(--pos)" }} />
                <div style={{ height: `${(r.p / r.apps) * 100}%`, background: "var(--mid)" }} />
                <div style={{ height: `${(r.l / r.apps) * 100}%`, background: "var(--neg)" }} />
                <div style={{ height: `${(r.other / r.apps) * 100}%`, background: "#cfd5de" }} />
              </div>
              <div className="num text-[11px] text-muted text-center mt-1.5 h-4 overflow-visible whitespace-nowrap">
                {years.length <= 16 || i === 0 || i === years.length - 1 || Number(y) % 10 === 0 ? y : ""}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-5 text-xs text-muted mt-5">
        <Legend c="var(--pos)" l="Favourable" /><Legend c="var(--mid)" l="Partly favourable" /><Legend c="var(--neg)" l="Unfavourable" /><Legend c="#cfd5de" l="Not scored" />
      </div>
    </div>
  );
}

function Legend({ c, l }: { c: string; l: string }) {
  return <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: c }} />{l}</span>;
}

const TICK: Record<string, string> = { W: "var(--pos)", L: "var(--neg)", D: "var(--mid)", "-": "var(--none)" };

/** One line per judgment, oldest to newest: the whole record at a glance. */
function Docket({ cases }: { cases: Profile["cases"] }) {
  if (cases.length < 3) return null;
  const rows = [...cases].sort((a, b) => a.d.localeCompare(b.d));
  const n = rows.length;
  return (
    <figure className="mt-8">
      <svg viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" className="w-full h-8 block" role="img"
        aria-label={`${n} judgments from ${rows[0].d.slice(0, 4)} to ${rows[n - 1].d.slice(0, 4)}, coloured by outcome`} shapeRendering="crispEdges">
        {rows.map((c, i) => <rect key={c.id + i} x={i} y={0} width={n > 400 ? 1 : 0.8} height={10} fill={TICK[c.r] ?? TICK["-"]}><title>{`${c.d}: ${c.t}`}</title></rect>)}
      </svg>
      <figcaption className="flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-muted mt-2">
        <span className="num">{rows[0].d.slice(0, 4)}</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <span>Each line is one judgment, oldest to newest:</span>
          <Legend c="var(--pos)" l="favourable" /><Legend c="var(--mid)" l="partly" /><Legend c="var(--neg)" l="unfavourable" /><Legend c="var(--none)" l="not scored" />
        </span>
        <span className="num">{rows[n - 1].d.slice(0, 4)}</span>
      </figcaption>
    </figure>
  );
}
