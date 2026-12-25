"use client";
import Link from "next/link";
import { useState } from "react";
import PacePicker, { usePick } from "@/components/PacePicker";
import { Unavailable } from "@/components/Standings";
import { KIND_LABEL, endedBy, span, usePaceIndex, type KindTime, type PaceIndex } from "@/lib/pace";
import { courtShort } from "@/lib/fmt";
import { T, useLang } from "@/lib/i18n";

const has = (c: { time: Record<string, KindTime> }, k: string) => !!c.time[k];

export default function CaseTime() {
  const ix = usePaceIndex();
  const { court, kind } = usePick();
  if (ix === undefined) return <p className="text-muted py-8">Loading…</p>;
  if (ix === null) return <Unavailable />;
  const c = ix.courts.find((x) => x.slug === court);
  const d = c?.time[kind];
  return (
    <div>
      <PacePicker ix={ix} path="/case-time/" has={has} />
      {c && !d && <p className="text-ink-2 mt-6"><T en="Too few decided cases of this kind in this court. Choose another kind." hi="इस अदालत में इस तरह के तय केस बहुत कम हैं। दूसरा प्रकार चुनें।" /></p>}
      {c && d && <Detail key={c.slug + kind} d={d} court={courtShort(c.name)} slug={c.slug} kind={kind} since={ix.since} standings={!!c.standings[kind]} />}
      <AllCourts ix={ix} kind={kind} current={court} />
    </div>
  );
}

function Detail({ d, court, slug, kind, since, standings }: { d: KindTime; court: string; slug: string; kind: string; since: number; standings: boolean }) {
  const hi = useLang() === "hi";
  const s = (x: number) => span(x, hi);
  const [en, hiK] = KIND_LABEL[kind];
  const noShow = d.no_show ? (100 * d.no_show) / d.n : 0;
  return (
    <section className="mt-8" aria-labelledby="ct-h">
      <h2 id="ct-h" className="serif text-2xl font-semibold">{court}: <T en={en} hi={hiK} /></h2>
      <p className="text-[17px] text-ink mt-3 max-w-[62ch] leading-relaxed">
        <T en={<>Half of these cases ended within <b>{s(d.q[10])}</b> of being registered. Four in five ended within <b>{s(d.q[16])}</b>, and one in twenty took more than <b>{s(d.q[19])}</b>.</>}
           hi={<>आधे केस दर्ज होने के <b>{s(d.q[10])}</b> के भीतर ख़त्म हुए। पाँच में से चार <b>{s(d.q[16])}</b> के भीतर, और बीस में से एक में <b>{s(d.q[19])}</b> से ज़्यादा लगे।</>} />
      </p>
      <p className="text-sm text-muted mt-2 num"><T en={`From ${d.n.toLocaleString("en-IN")} cases decided since ${since}. Cases still waiting for a decision are not in these figures.`} hi={`${since} से तय हुए ${d.n.toLocaleString("en-IN")} केसों से। जो केस अभी लंबित हैं, वे इन आँकड़ों में नहीं हैं।`} /></p>
      <div className="grid lg:grid-cols-2 gap-5 mt-6">
        <MyCase d={d} />
        {!!d.years && d.years.length > 1 && <Years rows={d.years} />}
      </div>
      {!!d.types?.length && (
        <div className="mt-6">
          <h3 className="serif text-lg font-semibold"><T en="By case type" hi="केस के प्रकार के अनुसार" /></h3>
          <p className="text-sm text-muted mt-1"><T en="The type is the first part of the case number, such as WPC in WPC/1234/2024." hi="प्रकार केस नंबर का पहला हिस्सा है, जैसे WPC/1234/2024 में WPC।" /></p>
          <div className="card scroll-x mt-3">
            <table className="data"><thead><tr><th><T en="Type" hi="प्रकार" /></th><th className="r"><T en="Cases" hi="केस" /></th><th className="r"><T en="Half ended within" hi="आधे ख़त्म हुए" /></th><th className="r"><T en="9 in 10 within" hi="10 में से 9" /></th></tr></thead>
              <tbody>{d.types.map(([code, n, m, p]) => <tr key={code}><td className="font-medium">{code}</td><td className="r num">{n.toLocaleString("en-IN")}</td><td className="r num">{s(m)}</td><td className="r num">{s(p)}</td></tr>)}</tbody></table>
          </div>
        </div>
      )}
      {noShow >= 0.5 && (
        <p className="text-ink-2 mt-6 max-w-[70ch] leading-relaxed">
          <T en={<><b>{noShow.toFixed(noShow < 10 ? 1 : 0)}%</b> of these cases were closed because no one appeared or the case was not pursued. If this happens to yours, a lawyer can ask the court to reopen it, and there is a time limit. <Link className="link" href="/delay/#closed">What to do</Link>.</>}
             hi={<>इनमें से <b>{noShow.toFixed(noShow < 10 ? 1 : 0)}%</b> केस इसलिए बंद हुए कि कोई पेश नहीं हुआ या केस आगे नहीं बढ़ाया गया। आपके साथ ऐसा हो तो वकील केस फिर खोलने की अर्ज़ी दे सकता है, और इसकी समय सीमा होती है। <Link className="link" href="/delay/#closed">क्या करें</Link>।</>} />
        </p>
      )}
      <div className="flex flex-wrap gap-3 mt-6">
        <Link href="/delay/" className="btn btn-primary"><T en="Is my case being delayed?" hi="क्या मेरे केस में देरी हो रही है?" /></Link>
        {standings && <Link href={`/standings/?court=${slug}${kind === "all" ? "" : `&p=${kind}`}`} className="btn"><T en="Advocates' standings here" hi="यहाँ वकीलों की स्थिति" /></Link>}
      </div>
    </section>
  );
}

function MyCase({ d }: { d: KindTime }) {
  const hi = useLang() === "hi";
  const [v, setV] = useState("");
  const [now] = useState(() => Date.now());
  const days = v ? Math.floor((now - new Date(`${v}T00:00:00`).getTime()) / 864e5) : null;
  const ok = days !== null && days >= 0 && days < 36525;
  const share = ok ? Math.round(endedBy(d.q, days)) : 0;
  return (
    <div className="card p-5">
      <label className="serif text-lg font-semibold block" htmlFor="ct-date"><T en="Where does my case stand?" hi="मेरा केस कहाँ है?" /></label>
      <p className="text-sm text-muted mt-1"><T en="Enter the date your case was registered. It is on eCourts and on the first page of the case file. It stays in this browser." hi="केस दर्ज होने की तारीख़ डालें। यह eCourts पर और फ़ाइल के पहले पन्ने पर होती है। यह इसी ब्राउज़र में रहती है।" /></p>
      <input id="ct-date" type="date" value={v} onChange={(e) => setV(e.target.value)} className="h-11 px-3 mt-3 w-full max-w-56" />
      <div className="mt-4 min-h-24" aria-live="polite">
        {v && !ok && <p className="text-sm text-neg"><T en="Enter a date in the past." hi="बीती हुई तारीख़ डालें।" /></p>}
        {ok && (
          <>
            <div className="relative h-2 bg-panel-2" aria-hidden="true"><span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${share}%` }} /></div>
            <p className="mt-3 text-ink leading-relaxed">
              <T en={<>Your case is <b>{span(days)}</b> old. Of similar cases that have been decided, <b>{share}%</b> had ended by this point.</>} hi={<>आपका केस <b>{span(days, hi)}</b> पुराना है। मिलते-जुलते तय केसों में से <b>{share}%</b> इतने समय तक ख़त्म हो चुके थे।</>} />{" "}
              {share < 50 ? <T en="That is within the usual time." hi="यह सामान्य समय के भीतर है।" /> : share < 80 ? <T en="That is longer than most, but not rare." hi="यह ज़्यादातर से लंबा है, पर असामान्य नहीं।" /> : <T en="That is long for this court. It is worth asking what each hearing was for." hi="इस अदालत के लिए यह लंबा है। हर सुनवाई में क्या हुआ, यह पूछना उचित है।" />}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** Middle time by year of decision: one bar per year, labelled in words. */
function Years({ rows }: { rows: [number, number, number][] }) {
  const hi = useLang() === "hi";
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="card p-5">
      <h3 className="serif text-lg font-semibold"><T en="Half the cases decided in each year had taken" hi="हर वर्ष तय हुए आधे केसों में लगा समय" /></h3>
      <ul className="mt-3 grid gap-1.5 text-sm">
        {rows.map(([y, m]) => (
          <li key={y} className="grid grid-cols-[2.75rem_1fr_5.5rem] items-center gap-3">
            <span className="num text-muted">{y}</span>
            <span className="h-2.5 bg-panel-2" aria-hidden="true"><span className="block h-full bg-[var(--respondent)]" style={{ width: `${(100 * m) / max}%` }} /></span>
            <span className="num text-right">{span(m, hi)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AllCourts({ ix, kind, current }: { ix: PaceIndex; kind: string; current: string }) {
  const hi = useLang() === "hi";
  const { set } = usePick();
  const rows = ix.courts.filter((c) => c.time[kind]).map((c) => ({ c, d: c.time[kind] })).sort((a, b) => a.d.q[10] - b.d.q[10]);
  const [en, hiK] = KIND_LABEL[kind];
  return (
    <section className="mt-12" aria-labelledby="ac-h">
      <h2 id="ac-h" className="serif text-2xl font-semibold"><T en="Every High Court" hi="हर हाई कोर्ट" /></h2>
      <p className="text-sm text-muted mt-1 max-w-[72ch]"><T en={<>{en}. Courts hear different mixes of cases and record registration dates in their own way, so a shorter time does not by itself mean a faster court.</>} hi={<>{hiK}। अदालतों में केसों का मिश्रण और दर्ज करने का तरीक़ा अलग है, इसलिए कम समय का अर्थ अपने-आप तेज़ अदालत नहीं है।</>} /></p>
      <div className="card scroll-x mt-4">
        <table className="data">
          <thead><tr><th><T en="High Court" hi="हाई कोर्ट" /></th><th className="r"><T en="Half ended within" hi="आधे ख़त्म हुए" /></th><th className="r"><T en="4 in 5 within" hi="5 में से 4" /></th><th className="r"><T en="Cases" hi="केस" /></th></tr></thead>
          <tbody>{rows.map(({ c, d }) => (
            <tr key={c.slug}>
              <td><button type="button" className={`text-left hover:underline ${c.slug === current ? "font-semibold" : "text-accent"}`} aria-current={c.slug === current || undefined} onClick={() => { set("/case-time/", { court: c.slug }); window.scrollTo({ top: 0 }); }}>{courtShort(c.name)}</button></td>
              <td className="r num">{span(d.q[10], hi)}</td><td className="r num">{span(d.q[16], hi)}</td><td className="r num">{d.n.toLocaleString("en-IN")}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </section>
  );
}
