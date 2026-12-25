"use client";
/** "Find advocates who handle cases like mine": pick a kind of problem and a court,
 *  see who appears most often in that kind of case. Neutral counts, never a recommendation. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PROBLEMS, problemById, hcFilter, titleMatches, type Problem } from "@/lib/problems";
import { forSide, rest } from "@/lib/db";
import { hcKind } from "@/lib/hcdata";
import { T, useT } from "@/lib/i18n";
import { pts, ptsClass } from "@/lib/fmt";
import { profileHref } from "@/lib/links";
import Avatar from "@/components/Avatar";
import Term from "@/components/Term";
import NotAdvice from "@/components/NotAdvice";
import { usePaceIndex } from "@/lib/pace";
import LegalAid from "@/components/LegalAid";

export type ScRow = { slug: string; name: string; apps: number; n: number; w: number; l: number; p: number; rel: number | null; first: number; last: number; senior: boolean; govt: boolean; photo?: string | null };
export type CourtOpt = { code: string; name: string; cases: number };

const SAMPLE = 600;

export default function FindAdvocates({ courts, sc, scSince }: { courts: CourtOpt[]; sc: Record<string, ScRow[]>; scSince: number }) {
  const sp = useSearchParams();
  const router = useRouter();
  const t = useT();
  const problem = problemById(sp.get("p"));
  const court = sp.get("c") ?? "";

  const go = (p: string | null, c: string) => {
    const q = new URLSearchParams();
    if (p) q.set("p", p);
    if (c) q.set("c", c);
    router.replace(`/find/${q.size ? `?${q}` : ""}`, { scroll: false });
  };

  return (
    <div className="grid gap-8">
      <section aria-labelledby="step-1">
        <h2 id="step-1" className="serif text-xl font-semibold"><T en="1. What is the case about?" hi="1. केस किस बारे में है?" /></h2>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" role="group" aria-label={t("Kind of problem", "समस्या का प्रकार")}>
          {PROBLEMS.map((p) => (
            <button key={p.id} type="button" className="chip flex-col items-start! py-2!" aria-pressed={problem?.id === p.id} onClick={() => go(p.id, court)}>
              <span className="font-medium"><T en={p.en} hi={p.hi} /></span>
              <span className={`text-xs mt-0.5 ${problem?.id === p.id ? "text-white/85" : "text-muted"}`}><T en={p.enSub} hi={p.hiSub} /></span>
            </button>
          ))}
        </div>
      </section>

      {problem && !problem.info && (
        <section aria-labelledby="step-2">
          <h2 id="step-2" className="serif text-xl font-semibold"><T en="2. Which court?" hi="2. कौन-सी अदालत?" /></h2>
          <p className="text-sm text-muted mt-1">
            <T en="Most cases start in a district court, go on appeal to the High Court of the state, and only a few reach the Supreme Court. We hold High Court and Supreme Court records, not district courts."
               hi="ज़्यादातर केस ज़िला अदालत में शुरू होते हैं, फिर राज्य के हाई कोर्ट में अपील होती है, और कुछ ही सुप्रीम कोर्ट पहुँचते हैं। हमारे पास हाई कोर्ट और सुप्रीम कोर्ट के रिकॉर्ड हैं, ज़िला अदालतों के नहीं।" />
          </p>
          <label className="block mt-3 max-w-md">
            <span className="sr-only"><T en="Court" hi="अदालत" /></span>
            <select className="w-full h-11 px-3 text-[15px]" value={court} onChange={(e) => go(problem.id, e.target.value)}>
              <option value="">{t("Choose a court", "अदालत चुनें")}</option>
              {problem.sc && <option value="sc">{t("Supreme Court of India", "भारत का सर्वोच्च न्यायालय")}</option>}
              <optgroup label={t("High Courts", "उच्च न्यायालय")}>
                {courts.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </optgroup>
            </select>
          </label>
        </section>
      )}

      {problem?.info && <InfoOnly p={problem} />}
      {problem && !problem.info && court === "sc" && problem.sc && <ScResults p={problem} rows={sc[problem.sc] ?? []} since={scSince} />}
      {problem && !problem.info && court && court !== "sc" && <HcResults p={problem} court={courts.find((c) => c.code === court)} onPick={(id) => go(id, court)} />}

      <LegalAid />
    </div>
  );
}

function InfoOnly({ p }: { p: Problem }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="serif text-xl font-semibold"><T en="Where these cases are heard" hi="ये केस कहाँ सुने जाते हैं" /></h2>
      <p className="text-ink-2 mt-2 leading-relaxed max-w-[68ch]"><T en={p.info!.en} hi={p.info!.hi} /></p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {p.info!.links.map(([href, label]) => <li key={href}><a className="link" href={href} target="_blank" rel="noopener noreferrer">{label}</a></li>)}
      </ul>
      {p.id === "cheque" && (
        <p className="text-sm mt-4"><Link className="link" href="/find/?p=criminal"><T en="See advocates in High Court criminal cases" hi="हाई कोर्ट के आपराधिक केसों के वकील देखें" /></Link></p>
      )}
    </section>
  );
}

function ScResults({ p, rows, since }: { p: Problem; rows: ScRow[]; since: number }) {
  return (
    <section aria-labelledby="res-h" className="grid gap-4">
      <div>
        <h2 id="res-h" className="serif text-2xl font-semibold"><T en="Advocates with the most reported judgments of this kind" hi="इस तरह के सबसे ज़्यादा रिपोर्टेड फ़ैसलों वाले वकील" /></h2>
        <p className="text-sm text-ink-2 mt-1 max-w-[70ch]">
          <T en={<>Supreme Court, subject area &ldquo;{p.sc}&rdquo;. Advocates named in at least one judgment since {since}, ordered by the number of <Term k="scored">scored</Term> judgments in this area. Reported judgments are a small share of all Supreme Court cases.</>}
             hi={<>सुप्रीम कोर्ट, विषय &ldquo;{p.sc}&rdquo;। {since} के बाद कम से कम एक फ़ैसले में दर्ज वकील, इस विषय में <Term k="scored">गिने गए</Term> फ़ैसलों की संख्या के क्रम में। रिपोर्टेड फ़ैसले सुप्रीम कोर्ट के कुल केसों का छोटा हिस्सा हैं।</>} />
        </p>
      </div>
      <NotAdvice />
      {rows.length === 0 ? <p className="text-muted"><T en="No advocate has enough judgments in this area yet." hi="इस विषय में अभी किसी वकील के पर्याप्त फ़ैसले नहीं हैं।" /></p> : (
        <ol className="card divide-y divide-[var(--line-2)]">
          {rows.map((r) => (
            <li key={r.slug} className="px-4 py-3 flex gap-3 items-start">
              <Avatar name={r.name} photo={r.photo} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <Link href={profileHref(r.slug, r.apps)} className="link font-medium">{r.name}</Link>
                  {r.senior && <span className="badge badge-accent"><Term k="senior">Senior Advocate</Term></span>}
                  {r.govt && <span className="badge"><T en="Mostly for government" hi="ज़्यादातर सरकार की ओर से" /></span>}
                </div>
                <div className="text-[13px] text-muted mt-1 num">
                  <T en={`${r.n} judgments in this area, ${r.apps} in all, ${r.first}–${r.last}`} hi={`इस विषय में ${r.n} फ़ैसले, कुल ${r.apps}, ${r.first}–${r.last}`} />
                </div>
                <div className="text-[13px] mt-0.5 num">
                  <span className="text-pos">{r.w} <T en="favourable" hi="अनुकूल" /></span>, <span className="text-neg">{r.l} <T en="unfavourable" hi="प्रतिकूल" /></span>, <span className="text-mid">{r.p} <T en="partly" hi="आंशिक" /></span>
                  {r.rel !== null && <>; <Term k="relative"><T en="relative to baseline" hi="बेसलाइन की तुलना में" /></Term> <span className={`font-medium ${ptsClass(r.rel)}`}>{pts(r.rel)}</span></>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

type Tally = { id: number; n: number; p: number; r: number; fav: number; unf: number; part: number };
type Adv = { id: number; name: string; slug: string; apps: number; first_year: number; last_year: number };

/** The same court and kind of case on the standings and case-time pages. */
function PaceLinks({ code, kind }: { code: string; kind: string }) {
  const c = usePaceIndex()?.courts.find((x) => x.code === code);
  const q = `?court=${c?.slug}&p=${kind}`;
  if (!c || (!c.standings[kind] && !c.time[kind])) return null;
  return (
    <p className="text-sm flex flex-wrap gap-x-5 gap-y-1.5">
      {c.standings[kind] && <Link className="link" href={`/standings/${q}`}><T en="See these advocates by results and time" hi="परिणाम और समय के अनुसार वकील देखें" /></Link>}
      {c.time[kind] && <Link className="link" href={`/case-time/${q}`}><T en="How long these cases take here" hi="यहाँ ऐसे केसों में कितना समय लगता है" /></Link>}
    </p>
  );
}

function HcResults({ p, court, onPick }: { p: Problem; court?: CourtOpt; onPick: (id: string) => void }) {
  const [state, setState] = useState<{ cases: number; since?: number; rows: (Tally & { a?: Adv })[] } | "loading" | "error">("loading");
  const [side, setSide] = useState<"any" | "p" | "r">("any");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!court) return;
    let stop = false;
    setState("loading");
    (async () => {
      // every case on record, counted when the dataset is built; the database's sample is the fallback
      const full = await hcKind(court.code, p.id).catch(() => null);
      if (full) {
        const rows = full.rows.map((x, i) => ({ ...x, id: i, a: { ...x, id: i } }));
        if (!stop) setState({ cases: full.cases, since: full.since, rows });
        return;
      }
      type Row = { title: string; adv_ids: number[]; sides: string; outcome: string | null };
      const raw = await rest<Row[]>(`hc_cases?select=title,adv_ids,sides,outcome&court=eq.${court.code}&or=${encodeURIComponent(hcFilter(p))}&limit=${SAMPLE}`);
      const cases = raw.filter((c) => titleMatches(p, c.title));
      const tally = new Map<number, Tally>();
      for (const c of cases) {
        c.adv_ids.forEach((id, i) => {
          const s = c.sides[i] ?? "u";
          const x = tally.get(id) ?? { id, n: 0, p: 0, r: 0, fav: 0, unf: 0, part: 0 };
          x.n++;
          if (s === "p") x.p++; else if (s === "r") x.r++;
          const o = forSide(c.outcome, s);
          if (o === "fav") x.fav++; else if (o === "unf") x.unf++; else if (o === "part") x.part++;
          tally.set(id, x);
        });
      }
      const all = [...tally.values()].sort((a, b) => b.n - a.n);
      const top = [...new Set([...all.slice(0, 20), ...all.filter((x) => x.p > x.r).slice(0, 20), ...all.filter((x) => x.r > x.p).slice(0, 20)])];
      let advs: Adv[] = [];
      if (top.length) advs = await rest<Adv[]>(`hc_advocates?select=id,name,slug,apps,first_year,last_year&id=in.(${top.map((x) => x.id).join(",")})`);
      const byId = new Map(advs.map((a) => [a.id, a]));
      if (!stop) setState({ cases: cases.length, rows: top.map((x) => ({ ...x, a: byId.get(x.id) })).filter((x) => x.a) });
    })().catch(() => { if (!stop) setState("error"); });
    return () => { stop = true; };
  }, [p, court, tries]);

  if (!court) return null;
  if (state === "loading") return <p className="text-muted" aria-live="polite"><T en={`Counting ${p.en.toLowerCase()} cases in ${court.name}…`} hi="केस गिने जा रहे हैं…" /></p>;
  if (state === "error") return (
    <div className="card p-5" role="alert">
      <p className="font-medium"><T en="The High Court database did not answer in time." hi="हाई कोर्ट डेटाबेस ने समय पर जवाब नहीं दिया।" /></p>
      <p className="text-sm text-muted mt-1"><T en="It is a free service and is sometimes busy. Try again in a moment." hi="यह एक मुफ़्त सेवा है और कभी-कभी व्यस्त रहती है। थोड़ी देर में फिर कोशिश करें।" /></p>
      <button className="btn mt-3" onClick={() => setTries((n) => n + 1)}><T en="Try again" hi="फिर कोशिश करें" /></button>
    </div>
  );
  const rows = state.rows.filter((x) => side === "any" || (side === "p" ? x.p > x.r : x.r > x.p)).sort((a, b) => b.n - a.n).slice(0, 15);
  return (
    <section aria-labelledby="res-h" className="grid gap-4">
      <div>
        <h2 id="res-h" className="serif text-2xl font-semibold"><T en={`Advocates named most often in ${court.name} High Court`} hi={`${court.name} हाई कोर्ट में सबसे ज़्यादा बार दर्ज वकील`} /></h2>
        {state.cases > 0 && <p className="text-sm text-ink-2 mt-1 max-w-[70ch]">
          <T en={<>Counted from {state.since ? `all ${state.cases.toLocaleString("en-IN")}` : state.cases === SAMPLE ? `a sample of ${SAMPLE}` : state.cases} cases of this kind in our records for this court, recognised by the <Term k="caseNumber">case type</Term> in the case number.{state.since && ` Only advocates seen since ${state.since} are listed.`}</>}
             hi={<>इस अदालत के हमारे रिकॉर्ड में {state.since ? `सभी ${state.cases.toLocaleString("en-IN")}` : state.cases === SAMPLE ? `${SAMPLE} के नमूने` : state.cases} केसों से गिना गया, जिन्हें <Term k="caseNumber">केस नंबर</Term> में लिखे केस-प्रकार से पहचाना गया।{state.since && ` केवल ${state.since} के बाद दर्ज वकील दिखाए गए हैं।`}</>} />
        </p>}
      </div>
      {state.cases === 0 ? (
        <div className="card p-5">
          <p className="font-medium"><T en="No cases of this kind found for this court." hi="इस अदालत में इस तरह का कोई केस नहीं मिला।" /></p>
          <p className="text-sm text-muted mt-1">
            <T en="Each High Court uses its own case-type codes, and some file these cases under a general criminal or writ code that we cannot separate. Try a broader kind of case, or another court."
               hi="हर हाई कोर्ट अपने केस-प्रकार कोड इस्तेमाल करता है, और कुछ इन केसों को सामान्य आपराधिक या रिट कोड में दर्ज करते हैं जिन्हें हम अलग नहीं कर सकते। कोई व्यापक प्रकार या दूसरी अदालत चुनें।" />
          </p>
          {p.id === "bail" && <button className="btn mt-3" onClick={() => onPick("criminal")}><T en="Show criminal cases instead" hi="इसके बजाय आपराधिक केस दिखाएँ" /></button>}
          {(p.id === "service" || p.id === "tax") && <button className="btn mt-3" onClick={() => onPick("govt")}><T en="Show challenges to government decisions instead" hi="इसके बजाय सरकारी फ़ैसलों को चुनौती वाले केस दिखाएँ" /></button>}
        </div>
      ) : (
        <>
          <PaceLinks code={court.code} kind={p.id} />
          <NotAdvice />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Side">
            {([["any", "Either side", "कोई भी पक्ष"], ["p", "Mostly for the side that filed", "ज़्यादातर दायर करने वाले पक्ष की ओर से"], ["r", "Mostly for the other side", "ज़्यादातर दूसरे पक्ष की ओर से"]] as const).map(([k, en, hi]) => (
              <button key={k} type="button" className="chip" aria-pressed={side === k} onClick={() => setSide(k)}><T en={en} hi={hi} /></button>
            ))}
          </div>
          <p className="text-[13px] text-muted -mt-2">
            <T en={<>Lawyers for the State appear in a large share of criminal and writ cases, so they often top the &ldquo;other side&rdquo; list. See <Term k="petitioner">petitioner</Term>.</>}
               hi={<>आपराधिक और रिट केसों में राज्य के वकील बड़ी संख्या में पेश होते हैं, इसलिए वे अक्सर &ldquo;दूसरे पक्ष&rdquo; की सूची में ऊपर रहते हैं। देखें <Term k="petitioner">याचिकाकर्ता</Term>।</>} />
          </p>
          <ol className="card divide-y divide-[var(--line-2)]">
            {rows.map((x) => (
              <li key={x.id} className="px-4 py-3 flex gap-3 items-start">
                <Avatar name={x.a!.name} size={40} />
                <div className="min-w-0 flex-1">
                  <Link href={`/high-courts/counsel/?id=${x.a!.slug}`} className="link font-medium">{x.a!.name}</Link>
                  <div className="text-[13px] text-muted mt-1 num">
                    <T en={`${x.n} of these cases (${x.p} for the side that filed, ${x.r} for the other side); ${x.a!.apps.toLocaleString("en-IN")} cases in this court in all`}
                       hi={`इनमें से ${x.n} केस (${x.p} दायर करने वाले पक्ष की ओर से, ${x.r} दूसरे पक्ष की ओर से); इस अदालत में कुल ${x.a!.apps.toLocaleString("en-IN")} केस`} />
                  </div>
                  {x.fav + x.unf + x.part > 0 && (
                    <div className="text-[13px] mt-0.5 num">
                      <span className="text-pos">{x.fav} <T en="favourable" hi="अनुकूल" /></span>, <span className="text-neg">{x.unf} <T en="unfavourable" hi="प्रतिकूल" /></span>, <span className="text-mid">{x.part} <T en="partly" hi="आंशिक" /></span>
                      <span className="text-muted"> <T en="among these cases with a clear result" hi="इनमें से स्पष्ट परिणाम वाले केसों में" /></span>
                    </div>
                  )}
                </div>
              </li>
            ))}
            {rows.length === 0 && <li className="px-4 py-3 text-sm text-muted"><T en="No advocate mostly on this side in these cases." hi="इन केसों में इस पक्ष से मुख्य रूप से कोई वकील नहीं।" /></li>}
          </ol>
          <p className="text-[13px] text-muted">
            <T en="Names are read automatically from court orders, as each registry typed them. A common name can cover more than one advocate."
               hi="नाम अदालत के आदेशों से अपने-आप पढ़े जाते हैं, जैसे रजिस्ट्री ने लिखे। एक आम नाम एक से ज़्यादा वकीलों का हो सकता है।" />
          </p>
        </>
      )}
    </section>
  );
}
