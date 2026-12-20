import Link from "next/link";
import { getIndex, getSummary, ranked } from "@/lib/data";
import { RankTable, SectionTitle } from "@/components/ui";
import Search from "@/components/Search";
import { fmtDate, OUTCOME_LABEL, pct } from "@/lib/fmt";
import Avatar from "@/components/Avatar";
import { profileHref } from "@/lib/links";
import hc from "@/data/hc_summary.json";

export default function Home() {
  const s = getSummary();
  const idx = getIndex();
  const top = ranked(idx, s.min_ranked).slice(0, 10);
  const seniors = ranked(idx.filter((r) => r.senior), s.min_ranked).slice(0, 10);
  const busiest = idx.filter((r) => !r.partial_name).sort((a, b) => b.apps - a.apps).slice(0, 10);
  const notable = idx.filter((r) => r.photo).sort((a, b) => b.apps - a.apps).slice(0, 12);
  const pet = s.side_mean.pet;

  return (
    <div>
      {/* hero */}
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-5 py-16 grid lg:grid-cols-[1.35fr_1fr] gap-12 items-center">
          <div>
            <div className="eyebrow text-accent">Reported judgments · {s.years[0]}–{s.years[1]}</div>
            <h1 className="serif text-4xl md:text-[3.25rem] font-semibold leading-[1.1] mt-3 text-ink">
              A public record of advocates before the Supreme Court of India
            </h1>
            <p className="mt-5 text-ink-2 text-[17px] leading-relaxed max-w-2xl">
              Appearances and case outcomes for every advocate named in {s.judgments.toLocaleString("en-IN")} reported judgments,
              with each outcome measured against a baseline for the side represented and the type of matter.
            </p>
            <div className="mt-7 max-w-lg">
              <Search placeholder="Search an advocate by name" />
            </div>
            <div className="mt-4 flex gap-3 text-sm">
              <Link href="/rankings/" className="btn btn-primary">View rankings</Link>
              <Link href="/methodology/" className="btn">How outcomes are measured</Link>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px bg-line border rule rounded-md overflow-hidden">
            <Fig n={s.judgments} label="Judgments analysed" />
            <Fig n={s.appearances} label="Recorded appearances" />
            <Fig n={s.advocates_total} label="Advocates named" />
            <Fig n={s.advocates_profiled} label="Advocate profiles" />
          </dl>
        </div>
      </section>

      {/* baseline explainer */}
      <section className="max-w-6xl mx-auto px-5 py-14 grid lg:grid-cols-[1fr_1fr] gap-12 items-center border-b rule">
        <div>
          <div className="eyebrow">Why a baseline is needed</div>
          <h2 className="serif text-3xl font-semibold mt-2">The side represented explains most of a raw success rate</h2>
          <p className="text-ink-2 mt-4 leading-relaxed">
            Reported judgments are largely matters the Court admitted for full hearing, and most such appeals are allowed. Counsel for
            appellants and petitioners obtain a favourable outcome in {pct(pet)} of scored judgments; counsel for respondents in{" "}
            {pct(1 - pet)}. A standing counsel who mostly defends the State would appear weak on a raw percentage regardless of ability.
          </p>
          <p className="text-ink-2 mt-3 leading-relaxed">
            Courtcard therefore reports each advocate&rsquo;s results <b>relative to the baseline</b> for the same side and jurisdiction,
            adjusted for sample size. <Link href="/methodology/" className="link">Read the methodology</Link>.
          </p>
        </div>
        <div className="card p-7">
          <div className="eyebrow mb-5">Favourable outcomes by side represented</div>
          <SideBar label="Appellant / Petitioner" v={pet} color="var(--appellant)" />
          <div className="h-6" />
          <SideBar label="Respondent" v={1 - pet} color="var(--respondent)" />
          <p className="text-xs text-muted mt-6">Per judgment; a partly allowed outcome counts as one half. Remands and other dispositions excluded.</p>
        </div>
      </section>

      {/* portraits */}
      <section className="border-y rule bg-panel">
        <div className="max-w-6xl mx-auto px-5 py-12">
          <SectionTitle title="Notable advocates" sub="Portraits from Wikimedia Commons, shown with their licence on each profile" right={<More href="/rankings/?sort=apps" />} />
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-5">
            {notable.map((r) => (
              <Link key={r.slug} href={profileHref(r.slug, r.apps)} className="group text-center">
                <Avatar name={r.name} photo={r.photo} size={96} className="mx-auto transition group-hover:scale-105" />
                <div className="mt-3 text-sm font-medium group-hover:text-accent leading-snug">{r.name}</div>
                <div className="text-xs text-muted num">{r.apps} judgments · {r.first}–{r.last}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* latest + explore */}
      <section className="max-w-6xl mx-auto px-5 py-14 grid lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2">
          <SectionTitle title="Latest judgments" sub={`Added automatically · updated ${s.generated}`} right={<More href="/judgments/" />} />
          <ul className="card divide-y divide-line">
            {(s.latest ?? []).slice(0, 8).map((j) => (
              <li key={j.id} className="px-4 py-3">
                <Link className="link font-medium" href={`/judgment/?id=${j.id}`}>{j.t}</Link>
                <div className="text-xs text-muted mt-1">{fmtDate(j.d)} · {j.cite} · {j.area} · {OUTCOME_LABEL[j.o] ?? j.o} · {j.n} counsel</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4 content-start">
          {[
            ["/judgments/", "Search judgments", `${s.judgments.toLocaleString("en-IN")} Supreme Court judgments since ${s.years[0]}, with counsel for every side.`],
            ["/high-courts/", "High Courts", `${hc.cases.toLocaleString("en-IN")} High Court cases and ${hc.profiles.toLocaleString("en-IN")} advocate profiles.`],
            ["/insights/", "Insights", "How the Court, its bar and its caseload have changed since 1950."],
            ["/data/", "Open data", "Download the advocate statistics and judgment index for your own research."],
          ].map(([href, title, body]) => (
            <Link key={href} href={href} className="card p-5 hover:border-accent transition block">
              <div className="serif text-lg font-semibold">{title} →</div>
              <p className="text-sm text-muted mt-1">{body}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* rankings */}
      <section className="max-w-6xl mx-auto px-5 py-14 grid lg:grid-cols-2 gap-x-12 gap-y-14">
        <div>
          <SectionTitle title="Highest relative to baseline" sub={`Minimum ${s.min_ranked} scored outcomes`} right={<More href="/rankings/" />} />
          <div className="card overflow-hidden"><RankTable rows={top} compact /></div>
        </div>
        <div>
          <SectionTitle title="Senior Advocates" sub={`Relative to baseline · minimum ${s.min_ranked} scored outcomes`} right={<More href="/rankings/?senior=1" />} />
          <div className="card overflow-hidden"><RankTable rows={seniors} compact /></div>
        </div>
        <div>
          <SectionTitle title="Most appearances" sub="All reported judgments in the period" right={<More href="/rankings/?sort=apps" />} />
          <div className="card overflow-hidden"><RankTable rows={busiest} compact /></div>
        </div>
        <div className="card p-7 self-start bg-panel-2!">
          <h3 className="serif text-xl font-semibold">Reading these figures</h3>
          <ul className="text-sm text-ink-2 mt-4 space-y-3 list-disc pl-5 leading-relaxed">
            <li>Coverage is limited to <b>reported</b> judgments, a small share of the Court&rsquo;s disposals. Orders at the admission stage are not yet included.</li>
            <li>All counsel listed for a party share that party&rsquo;s outcome. Each profile separates arguing, senior and briefed appearances.</li>
            <li>Advocates are identified by name as printed. Namesakes may be combined and spelling variants may be split.</li>
            <li>Figures describe a public record. They are not an assessment of professional competence.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

function Fig({ n, label }: { n: number; label: string }) {
  return (
    <div className="bg-panel px-6 py-6">
      <dd className="serif num text-4xl font-semibold text-ink">{n.toLocaleString("en-IN")}</dd>
      <dt className="text-sm text-muted mt-1">{label}</dt>
    </div>
  );
}

function SideBar({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between items-baseline text-sm mb-2">
        <span className="font-medium">{label}</span>
        <span className="serif num text-2xl font-semibold">{pct(v)}</span>
      </div>
      <div className="h-2.5 bg-panel-2 rounded-full"><div className="h-2.5 rounded-full" style={{ width: `${v * 100}%`, background: color }} /></div>
    </div>
  );
}

function More({ href }: { href: string }) {
  return <Link href={href} className="text-sm link whitespace-nowrap">View all →</Link>;
}
