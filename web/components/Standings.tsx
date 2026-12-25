"use client";
import Link from "next/link";
import { useState } from "react";
import PacePicker, { usePick } from "@/components/PacePicker";
import { KIND_LABEL, usePace, usePaceIndex, type StandRow, type Standings as Data } from "@/lib/pace";
import { courtShort } from "@/lib/fmt";
import { T, useT } from "@/lib/i18n";

const PAGE = 50;
const has = (c: { standings: Record<string, number> }, k: string) => !!c.standings[k];
/** A record counts as above or below usual only when it is clearly so. */
export const resultWord = (rel: number) => (rel >= 2 ? 1 : rel <= -2 ? -1 : 0);
export const timeWord = (t: number) => (t >= 53 ? 1 : t <= 47 ? -1 : 0);
const signed = (v: number) => (Math.abs(v) < 0.05 ? "0" : v > 0 ? `+${v.toFixed(1)}` : `−${Math.abs(v).toFixed(1)}`);

export default function Standings() {
  const ix = usePaceIndex();
  const { court, kind } = usePick();
  const c = ix?.courts.find((x) => x.slug === court);
  const file = c && has(c, kind) ? `standings-${c.slug}-${kind}.json` : null;
  const d = usePace<Data>(file);
  if (ix === undefined) return <p className="text-muted py-8">Loading…</p>;
  if (ix === null) return <Unavailable />;
  return (
    <div>
      <PacePicker ix={ix} path="/standings/" has={has} />
      {!c && <p className="text-ink-2 mt-6"><T en="Choose a High Court to see its standings. Every court is measured only against itself." hi="स्थिति देखने के लिए हाई कोर्ट चुनें। हर अदालत की तुलना केवल उसी अदालत से होती है।" /></p>}
      {c && !file && <p className="text-ink-2 mt-6"><T en="Too few advocates in this court have enough cases of this kind. Choose another kind of case." hi="इस अदालत में इस तरह के पर्याप्त केस वाले वकील बहुत कम हैं। दूसरा प्रकार चुनें।" /></p>}
      {file && d === undefined && <p className="text-muted py-8">Loading…</p>}
      {file && d === null && <Unavailable />}
      {file && d && c && <List key={file} d={d} court={courtShort(c.name)} since={ix.since} />}
    </div>
  );
}

export function Unavailable() {
  return <p className="text-ink-2 py-8"><T en="These figures could not be loaded. Reload the page in a minute." hi="ये आँकड़े लोड नहीं हो सके। एक मिनट में पेज फिर खोलें।" /></p>;
}

function List({ d, court, since }: { d: Data; court: string; since: number }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [both, setBoth] = useState(false);
  const [n, setN] = useState(PAGE);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = d.rows.map((r, i) => ({ r, pos: i + 1 }))
    .filter(({ r }) => (!both || (resultWord(r[7]) > 0 && timeWord(r[9]) > 0)) && words.every((w) => r[1].toLowerCase().includes(w)));
  const [en, hi] = KIND_LABEL[d.kind];
  return (
    <section className="mt-8" aria-labelledby="st-h">
      <h2 id="st-h" className="serif text-2xl font-semibold">{court}: <T en={en} hi={hi} /></h2>
      <p className="text-sm text-muted mt-1 max-w-[72ch]">
        <T en={<>{d.rows.length.toLocaleString("en-IN")} advocates{d.eligible > d.rows.length ? <> with the most cases, of {d.eligible.toLocaleString("en-IN")} who qualify</> : null}, seen in this court since {since}.</>}
           hi={<>{d.rows.length.toLocaleString("en-IN")} वकील{d.eligible > d.rows.length ? <> (सबसे ज़्यादा केस वाले, कुल {d.eligible.toLocaleString("en-IN")} योग्य में से)</> : null}, जो {since} से इस अदालत में दर्ज हैं।</>} />
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 mt-4">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }} placeholder={t("Find a name in this list", "इस सूची में नाम खोजें")} aria-label={t("Find a name in this list", "इस सूची में नाम खोजें")} className="h-10 px-3 text-sm w-full sm:w-72" />
        <label className="inline-flex items-center gap-2 text-sm min-h-10"><input type="checkbox" checked={both} onChange={(e) => { setBoth(e.target.checked); setN(PAGE); }} className="size-4" /><T en="Only above the court's usual on both" hi="केवल जो दोनों में सामान्य से ऊपर हैं" /></label>
      </div>
      {rows.length === 0 ? <p className="text-ink-2 mt-6"><T en="No one in this list matches. Clear the name or the filter." hi="इस सूची में कोई मेल नहीं। नाम या फ़िल्टर हटाएँ।" /></p> : (
        <ol className="card mt-4 divide-y divide-[var(--line-2)]">
          <li className="hidden md:grid grid-cols-[3rem_1fr_13rem_13rem] gap-4 px-4 py-2 text-[13px] text-muted" aria-hidden="true">
            <span><T en="Place" hi="स्थान" /></span><span><T en="Advocate" hi="वकील" /></span><span><T en="Results" hi="परिणाम" /></span><span><T en="Time cases took" hi="केसों में लगा समय" /></span>
          </li>
          {rows.slice(0, n).map(({ r, pos }) => <Row key={r[0]} r={r} pos={pos} />)}
        </ol>
      )}
      {rows.length > n && <button className="btn mt-4" onClick={() => setN(n + 100)}><T en={`Show more (${(rows.length - n).toLocaleString("en-IN")} left)`} hi={`और दिखाएँ (${(rows.length - n).toLocaleString("en-IN")} शेष)`} /></button>}
    </section>
  );
}

function Row({ r, pos }: { r: StandRow; pos: number }) {
  const [slug, name, n, , , scored, win, rel, timed, time, first, last] = r;
  return (
    <li className="grid grid-cols-[2.5rem_1fr] md:grid-cols-[3rem_1fr_13rem_13rem] gap-x-4 gap-y-2 px-4 py-3">
      <span className="num text-muted pt-0.5">{pos}</span>
      <div>
        <Link className="link font-medium break-words" href={`/high-courts/counsel/?id=${slug}`}>{name}</Link>
        <div className="text-[13px] text-muted num"><T en={`${n.toLocaleString("en-IN")} cases, ${first}–${last}`} hi={`${n.toLocaleString("en-IN")} केस, ${first}–${last}`} /></div>
      </div>
      <div className="col-start-2 md:col-start-auto"><ResultCell rel={rel} win={win} scored={scored} /></div>
      <div className="col-start-2 md:col-start-auto"><TimeCell time={time} timed={timed} /></div>
    </li>
  );
}

const tone = (w: number) => (w > 0 ? "text-pos" : w < 0 ? "text-neg" : "text-ink");

export function ResultCell({ rel, win, scored }: { rel: number; win: number; scored: number }) {
  const w = resultWord(rel);
  return (
    <div className="text-sm">
      <div className={`font-medium ${tone(w)}`}>
        {w > 0 ? <T en="Above usual" hi="सामान्य से ऊपर" /> : w < 0 ? <T en="Below usual" hi="सामान्य से नीचे" /> : <T en="About usual" hi="लगभग सामान्य" />} <span className="num">({signed(rel)})</span>
      </div>
      <div className="text-[13px] text-muted num"><T en={`${win}% favourable of ${scored.toLocaleString("en-IN")}`} hi={`${scored.toLocaleString("en-IN")} में से ${win}% अनुकूल`} /></div>
    </div>
  );
}

/** Where the advocate's cases fall among similar cases: the centre line is the court's usual time. */
export function TimeCell({ time, timed }: { time: number; timed: number }) {
  const w = timeWord(time);
  return (
    <div className="text-sm">
      <div className={`font-medium ${tone(w)}`}>{w > 0 ? <T en="Quicker than usual" hi="सामान्य से जल्दी" /> : w < 0 ? <T en="Longer than usual" hi="सामान्य से ज़्यादा समय" /> : <T en="About usual" hi="लगभग सामान्य" />}</div>
      <div className="relative h-1.5 bg-panel-2 my-1.5 max-w-44" aria-hidden="true">
        <span className="absolute inset-y-0" style={{ left: `${Math.min(50, time)}%`, width: `${Math.abs(time - 50)}%`, background: w > 0 ? "var(--pos)" : w < 0 ? "var(--neg)" : "var(--respondent)" }} />
        <span className="absolute -inset-y-0.5 w-px bg-[var(--ink-2)] left-1/2" />
      </div>
      <div className="text-[13px] text-muted num"><T en={`${Math.round(time)}% of similar cases took longer (${timed.toLocaleString("en-IN")} timed)`} hi={`${Math.round(time)}% मिलते-जुलते केसों में ज़्यादा समय लगा (${timed.toLocaleString("en-IN")} केस)`} /></div>
    </div>
  );
}

/** An advocate's row in their court's standings (all kinds of case), when they are listed there. */
export function useStanding(slug: string, courtCode: string | undefined) {
  const ix = usePaceIndex();
  const c = ix?.courts.find((x) => x.code === courtCode);
  const d = usePace<Data>(c && has(c, "all") ? `standings-${c.slug}-all.json` : null);
  const r = d?.rows.find((x) => x[0] === slug);
  return c && r ? { c, r } : null;
}

/** On an advocate's page: how they compare with the court's usual, if they are listed. */
export function StandingPanel({ slug, courtCode }: { slug: string; courtCode: string }) {
  const s = useStanding(slug, courtCode);
  if (!s) return null;
  const { c, r } = s;
  return (
    <section className="card p-5 mt-8" aria-labelledby="sp-h">
      <h2 id="sp-h" className="serif text-xl font-semibold"><T en="Against this court's usual" hi="इस अदालत के सामान्य स्तर की तुलना में" /></h2>
      <div className="grid sm:grid-cols-2 gap-5 mt-3">
        <div><div className="text-[13px] text-muted mb-1"><T en="Results, for the same case types and side" hi="परिणाम, उसी तरह के केस और पक्ष के लिए" /></div><ResultCell rel={r[7]} win={r[6]} scored={r[5]} /></div>
        <div><div className="text-[13px] text-muted mb-1"><T en="Time, against the same case types decided in the same year" hi="समय, उसी वर्ष तय हुए उसी तरह के केसों की तुलना में" /></div><TimeCell time={r[9]} timed={r[8]} /></div>
      </div>
      <p className="text-[13px] text-ink-2 mt-4 max-w-[75ch] leading-relaxed">
        <T en={<>How long a case takes depends on the court, the other side and the case itself, so this does not show who caused a delay. <Link className="link" href={`/standings/?court=${c.slug}`}>See the court&rsquo;s standings</Link> or <Link className="link" href="/methodology/#standings">how this is worked out</Link>.</>}
           hi={<>केस में कितना समय लगता है, यह अदालत, दूसरे पक्ष और केस पर भी निर्भर है, इसलिए इससे यह पता नहीं चलता कि देरी किसकी वजह से हुई। <Link className="link" href={`/standings/?court=${c.slug}`}>अदालत की पूरी सूची देखें</Link> या <Link className="link" href="/methodology/#standings">गणना का तरीक़ा</Link>।</>} />
      </p>
    </section>
  );
}
