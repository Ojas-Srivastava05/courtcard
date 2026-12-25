"use client";
/** Two advocates side by side, from the Supreme Court record, the High Court record, or one of each.
 *  URL: /compare/?a=sc:<slug>&b=hc:<slug> (a bare slug means Supreme Court, as in older links). */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Person, Profile } from "@/lib/data";
import { rpc, forSide, type HcProfile } from "@/lib/db";
import Search from "@/components/Search";
import { ResultCell, TimeCell, useStanding } from "@/components/Standings";
import Avatar from "@/components/Avatar";
import Term from "@/components/Term";
import { profileHref, asset, pdfUrl } from "@/lib/links";
import { fmtDate, pct, pts, ptsClass, courtShort } from "@/lib/fmt";
import { T, useT } from "@/lib/i18n";

type Kind = "sc" | "hc";
type R = "W" | "L" | "D" | "-";
type Who = {
  kind: Kind; slug: string; name: string; court: string; courtCode?: string; href: string; photo?: Person["photo"];
  apps: number; scored: number; w: number; l: number; p: number; win: number | null; exp: number | null; rel: number | null;
  first: number; last: number; area?: string; pet: number; res: number; sample: number;
  cases: { id: string; side: "p" | "r" | "u"; r: R; d: string | null; t: string; cite?: string }[];
};

const parse = (v: string | null): [Kind, string] | null => {
  if (!v) return null;
  const m = /^(sc|hc):(.+)$/.exec(v);
  return m ? [m[1] as Kind, m[2]] : [ "sc", v ];
};

function fromSc(p: Profile): Who {
  const r = p.record;
  const side = (k: string) => (p.by_side[k]?.apps ?? 0);
  return {
    kind: "sc", slug: p.slug, name: p.name, court: "Supreme Court", href: profileHref(p.slug, r.apps), photo: p.person?.photo,
    apps: r.apps, scored: r.dec, w: r.w, l: r.l, p: r.p, win: r.win, exp: r.exp, rel: r.wae_shrunk,
    first: p.first_year, last: p.last_year, area: Object.keys(p.by_area)[0],
    pet: side("Appellant / Petitioner") || side("Appellant / petitioner"), res: side("Respondent"), sample: r.apps,
    cases: p.cases.map((c) => ({ id: c.id, side: c.side === "pet" ? "p" : c.side === "res" ? "r" : "u", r: c.r, d: c.d, t: c.t, cite: c.cite })),
  };
}

function fromHc(d: HcProfile): Who {
  const a = d.advocate!;
  const scored = a.w + a.l + a.p;
  const R_OF = { fav: "W", unf: "L", part: "D" } as const;
  return {
    kind: "hc", slug: a.slug, name: a.name, courtCode: a.court, court: d.court ? `${courtShort(d.court.name)} High Court` : "High Court", href: `/high-courts/counsel/?id=${a.slug}`,
    apps: a.apps, scored, w: a.w, l: a.l, p: a.p, win: scored >= 5 ? (a.w + a.p / 2) / scored : null, exp: null, rel: null,
    first: a.first_year, last: a.last_year, pet: d.cases.filter((c) => c.side === "p").length, res: d.cases.filter((c) => c.side === "r").length, sample: d.cases.length,
    cases: d.cases.map((c) => { const o = forSide(c.o, c.side); return { id: c.cnr, side: c.side as "p" | "r" | "u", r: o ? R_OF[o] : "-", d: c.d, t: c.t }; }),
  };
}

function useWho(v: [Kind, string] | null) {
  const [w, setW] = useState<Who | null | "missing" | "error">(null);
  const key = v ? `${v[0]}:${v[1]}` : "";
  useEffect(() => {
    if (!key) { setW(null); return; }
    const [kind, slug] = [key.slice(0, 2) as Kind, key.slice(3)];
    if (!/^[a-z0-9-]+$/.test(slug)) { setW("missing"); return; }
    let live = true;
    setW(null);
    const job = kind === "sc"
      ? fetch(asset(`/data/adv/${slug}.json`)).then((r) => (r.ok ? r.json() : null)).then((d: Profile | null) => (d ? fromSc(d) : "missing" as const))
      : rpc<HcProfile>("hc_profile", { p_slug: slug, p_limit: 300 }).then((d) => (d.advocate ? fromHc(d) : "missing" as const));
    job.then((x) => live && setW(x)).catch(() => live && setW("error"));
    return () => { live = false; };
  }, [key]);
  return w;
}

export default function Compare({ courts }: { courts: Record<string, string> }) {
  const sp = useSearchParams();
  const router = useRouter();
  const va = parse(sp.get("a")), vb = parse(sp.get("b"));
  const A = useWho(va), B = useWho(vb);

  const set = (k: "a" | "b", kind: Kind, slug: string) => {
    const q = new URLSearchParams(sp.toString());
    q.set(k, `${kind}:${slug}`);
    router.replace(`/compare/?${q.toString()}`, { scroll: false });
  };
  const ready = A && B && typeof A === "object" && typeof B === "object";

  return (
    <div className="mt-6 grid gap-8">
      <div className="grid md:grid-cols-2 gap-4">
        <Picker courts={courts} which="a" initial={va?.[0] ?? "sc"} who={A} onPick={(kind, s) => set("a", kind, s)} />
        <Picker courts={courts} which="b" initial={vb?.[0] ?? va?.[0] ?? "sc"} who={B} onPick={(kind, s) => set("b", kind, s)} />
      </div>
      {!va && !vb && <Empty />}
      {ready && <Table A={A} B={B} />}
      {ready && <Opposed A={A} B={B} />}
    </div>
  );
}

function Empty() {
  return (
    <div className="text-sm text-ink-2 max-w-[66ch] leading-relaxed">
      <p><T en="Choose the court for each advocate, then type a name. You can compare two Supreme Court advocates, two High Court advocates, or one of each." hi="हर वकील के लिए अदालत चुनें, फिर नाम लिखें। आप सुप्रीम कोर्ट के दो, हाई कोर्ट के दो, या दोनों से एक-एक वकील की तुलना कर सकते हैं।" /></p>
      <p className="mt-2"><T en="Each number comes with a short explanation. Records describe past cases; they are not a rating of anyone's ability." hi="हर आँकड़े के साथ छोटा-सा विवरण है। रिकॉर्ड पिछले केसों के बारे में है; यह किसी की योग्यता का मूल्यांकन नहीं है।" /></p>
    </div>
  );
}

function Picker({ which, initial, who, onPick, courts }: { which: "a" | "b"; initial: Kind; courts: Record<string, string>; who: Who | null | "missing" | "error"; onPick: (k: Kind, s: string) => void }) {
  const [kind, setKind] = useState<Kind>(initial);
  const t = useT();
  return (
    <div className="card p-4 sm:p-5">
      <div className="font-medium text-sm"><T en={which === "a" ? "First advocate" : "Second advocate"} hi={which === "a" ? "पहले वकील" : "दूसरे वकील"} /></div>
      <div className="flex gap-2 mt-2" role="group" aria-label={t("Court", "अदालत")}>
        <button type="button" className="chip" aria-pressed={kind === "sc"} onClick={() => setKind("sc")}><T en="Supreme Court" hi="सुप्रीम कोर्ट" /></button>
        <button type="button" className="chip" aria-pressed={kind === "hc"} onClick={() => setKind("hc")}><T en="High Courts" hi="हाई कोर्ट" /></button>
      </div>
      <div className="mt-3">
        {kind === "sc"
          ? <Search placeholder={t("Supreme Court advocate's name", "सुप्रीम कोर्ट के वकील का नाम")} onPick={(s) => onPick("sc", s)} />
          : <HcPick courts={courts} onPick={(s) => onPick("hc", s)} />}
      </div>
      {who === "missing" && <p className="text-sm text-neg mt-3"><T en="That advocate is not in our records. Search by name again." hi="यह वकील हमारे रिकॉर्ड में नहीं है। फिर से नाम से खोजें।" /></p>}
      {who === "error" && <p className="text-sm text-neg mt-3"><T en="The record could not be loaded. Try again in a moment." hi="रिकॉर्ड लोड नहीं हो सका। थोड़ी देर में फिर कोशिश करें।" /></p>}
      {who && typeof who === "object" && (
        <div className="mt-4 flex items-center gap-3">
          <Avatar name={who.name} photo={who.photo} size={44} />
          <div className="min-w-0">
            <Link href={who.href} className="serif text-xl font-semibold link break-words">{who.name}</Link>
            <div className="text-[13px] text-muted">{who.court}</div>
          </div>
        </div>
      )}
    </div>
  );
}

type HcHit = { slug: string; name: string; court: string; apps: number };
function HcPick({ onPick, courts }: { onPick: (slug: string) => void; courts: Record<string, string> }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<HcHit[] | null>(null);
  useEffect(() => {
    if (q.trim().length < 3) { setHits(null); return; }
    let stop = false;
    const tm = setTimeout(() => {
      rpc<HcHit[]>("hc_search", { p_q: q.trim(), p_court: null, p_limit: 12 }).then((d) => { if (!stop) setHits(d); }).catch(() => { if (!stop) setHits([]); });
    }, 300);
    return () => { stop = true; clearTimeout(tm); };
  }, [q]);
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={t("High Court advocate's name", "हाई कोर्ट के वकील का नाम")} aria-label={t("Search High Court advocates", "हाई कोर्ट के वकील खोजें")} className="w-full h-9 px-3 text-sm" />
      {hits && (
        <ul className="mt-2 border rule rounded-[3px] divide-y divide-[var(--line-2)] max-h-64 overflow-auto bg-panel">
          {hits.length === 0 && <li className="px-3 py-2 text-sm text-muted"><T en="No High Court advocate matches. Try a surname only." hi="कोई मेल नहीं मिला। केवल उपनाम आज़माएँ।" /></li>}
          {hits.map((h) => (
            <li key={h.slug}>
              <button type="button" onClick={() => { onPick(h.slug); setQ(""); setHits(null); }} className="w-full text-left px-3 py-2 text-sm hover:bg-panel-2 flex justify-between gap-3">
                <span className="min-w-0"><span className="font-medium">{h.name}</span> <span className="text-muted">{courts[h.court] ?? ""}</span></span>
                <span className="text-muted num shrink-0">{h.apps.toLocaleString("en-IN")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ label, a, b, note, cls }: { label: React.ReactNode; a: React.ReactNode; b: React.ReactNode; note?: React.ReactNode; cls?: [string, string] }) {
  return (
    <div className="py-4 border-b rule last:border-b-0">
      <div className="text-sm font-medium text-ink">{label}</div>
      <div className="grid grid-cols-2 gap-4 mt-1.5">
        <div className={`serif num text-xl font-semibold break-words ${cls?.[0] ?? ""}`}>{a}</div>
        <div className={`serif num text-xl font-semibold break-words ${cls?.[1] ?? ""}`}>{b}</div>
      </div>
      {note && <p className="text-[13px] text-muted mt-1.5 leading-relaxed max-w-[70ch]">{note}</p>}
    </div>
  );
}

function Table({ A, B }: { A: Who; B: Who }) {
  const mixed = A.kind !== B.kind;
  const sa = useStanding(A.slug, A.courtCode), sb = useStanding(B.slug, B.courtCode);
  const cell = (s: typeof sa, what: "result" | "time") => !s ? <span className="text-base font-normal text-muted font-sans"><T en="Not listed" hi="सूची में नहीं" /></span>
    : <span className="font-sans font-normal">{what === "result" ? <ResultCell rel={s.r[7]} win={s.r[6]} scored={s.r[5]} /> : <TimeCell time={s.r[9]} timed={s.r[8]} />}</span>;
  const res = (x: Who) => <span className="text-base"><span className="text-pos">{x.w}</span> / <span className="text-neg">{x.l}</span> / <span className="text-mid">{x.p}</span></span>;
  const na = <span className="text-base font-normal text-muted"><T en="Not calculated" hi="गणना नहीं" /></span>;
  return (
    <section aria-labelledby="cmp-h">
      <h2 id="cmp-h" className="sr-only"><T en="Side-by-side record" hi="आमने-सामने रिकॉर्ड" /></h2>
      {mixed && (
        <p className="text-sm bg-panel-2 border rule rounded-[3px] px-4 py-3 mb-4 text-ink-2">
          <T en="One record is from the Supreme Court and one from a High Court. The courts hear different kinds of cases and our records cover different periods, so read the two columns as separate records, not as a contest."
             hi="एक रिकॉर्ड सुप्रीम कोर्ट का है और एक हाई कोर्ट का। दोनों अदालतें अलग तरह के केस सुनती हैं और हमारे रिकॉर्ड अलग अवधियों के हैं, इसलिए दोनों कॉलम को अलग रिकॉर्ड की तरह पढ़ें, मुक़ाबले की तरह नहीं।" />
        </p>
      )}
      <div className="card px-4 sm:px-5">
        <div className="grid grid-cols-2 gap-4 py-3 border-b-2 border-ink sticky top-24 xl:top-14 bg-panel z-10 -mx-4 sm:-mx-5 px-4 sm:px-5">
          {[A, B].map((x) => <div key={x.kind + x.slug} className="min-w-0"><div className="font-semibold leading-snug break-words">{x.name}</div><div className="text-xs text-muted">{x.court}</div></div>)}
        </div>
        <Row label={<T en={<>Cases (<Term k="appearance">appearances</Term>)</>} hi={<>केस (<Term k="appearance">उपस्थिति</Term>)</>} />}
          a={A.apps.toLocaleString("en-IN")} b={B.apps.toLocaleString("en-IN")}
          note={<T en="How many cases in our records name this advocate as counsel. A bigger number means a fuller record, not a better lawyer." hi="हमारे रिकॉर्ड में कितने केसों में यह वकील दर्ज हैं। बड़ी संख्या का अर्थ है ज़्यादा भरा रिकॉर्ड, बेहतर वकील नहीं।" />} />
        <Row label={<T en="Years in our records" hi="हमारे रिकॉर्ड में वर्ष" />} a={A.first === A.last ? A.first : `${A.first}–${A.last}`} b={B.first === B.last ? B.first : `${B.first}–${B.last}`}
          note={<T en="First and latest year in which the advocate is named. Older High Court years are thinner in some courts." hi="पहला और नवीनतम वर्ष जिसमें वकील दर्ज हैं। कुछ हाई कोर्ट में पुराने वर्षों के रिकॉर्ड कम हैं।" />} />
        <Row label={<T en={<>Cases with a clear result (<Term k="scored">scored</Term>)</>} hi={<>स्पष्ट परिणाम वाले केस (<Term k="scored">गिने गए</Term>)</>} />}
          a={A.scored.toLocaleString("en-IN")} b={B.scored.toLocaleString("en-IN")}
          note={<T en="Only cases that ended allowed, dismissed or partly allowed, with the advocate's side known. Many cases end without a clear winner and are not scored." hi="केवल वे केस जो स्वीकार, ख़ारिज या आंशिक रूप से स्वीकार हुए, और जिनमें वकील का पक्ष पता है। कई केस बिना स्पष्ट विजेता के ख़त्म होते हैं और नहीं गिने जाते।" />} />
        <Row label={<T en="Favourable / unfavourable / partly" hi="अनुकूल / प्रतिकूल / आंशिक" />} a={res(A)} b={res(B)}
          note={<T en="Results for the advocate's client among the scored cases. All advocates for the same party share that party's result." hi="गिने गए केसों में वकील के मुवक्किल के परिणाम। एक पक्ष के सभी वकीलों का परिणाम वही गिना जाता है।" />} />
        <Row label={<Term k="success"><T en="Success rate" hi="सफलता दर" /></Term>} a={pct(A.win)} b={pct(B.win)}
          note={<T en="Favourable results as a share of scored cases (partly counts as half). Shown from 5 scored cases." hi="गिने गए केसों में अनुकूल परिणामों का हिस्सा (आंशिक आधा)। 5 गिने गए केसों से दिखाया जाता है।" />} />
        <Row label={<Term k="baseline"><T en="Baseline" hi="बेसलाइन" /></Term>} a={A.exp === null ? na : pct(A.exp)} b={B.exp === null ? na : pct(B.exp)}
          note={<T en="The usual success rate for lawyers on the same sides in the same court. Compare each advocate's success rate with their own baseline, not with the other advocate's raw rate. For High Courts, see the comparison with the court's usual below, where available." hi="उसी अदालत में उन्हीं पक्षों के वकीलों की सामान्य सफलता दर। हर वकील की सफलता दर की तुलना उसकी अपनी बेसलाइन से करें, दूसरे वकील की कच्ची दर से नहीं। हाई कोर्ट के रिकॉर्ड के लिए अभी गणना नहीं हुई।" />} />
        <Row label={<Term k="relative"><T en="Relative to baseline" hi="बेसलाइन की तुलना में" /></Term>}
          a={A.rel === null ? na : pts(A.rel)} b={B.rel === null ? na : pts(B.rel)} cls={[ptsClass(A.rel), ptsClass(B.rel)]}
          note={<T en="Percentage points above (+) or below (−) the baseline, adjusted so that a few cases cannot give an extreme figure. Close to 0 means about the usual result for that side." hi="बेसलाइन से ऊपर (+) या नीचे (−) प्रतिशत अंक, इस तरह समायोजित कि कुछ केस अतिशय आँकड़ा न दें। 0 के पास का अर्थ है उस पक्ष का लगभग सामान्य परिणाम।" />} />
        {(sa || sb) && <>
          <Row label={<T en="Results against the High Court's usual" hi="हाई कोर्ट के सामान्य स्तर की तुलना में परिणाम" />} a={cell(sa, "result")} b={cell(sb, "result")}
            note={<T en="Compared with other cases of the same type and side in the advocate's own High Court. A case closed because nobody pursued it counts as unfavourable for the side that filed it." hi="वकील के अपने हाई कोर्ट में उसी प्रकार और पक्ष के केसों से तुलना। पैरवी न होने से बंद केस दायर करने वाले पक्ष के लिए प्रतिकूल गिना जाता है।" />} />
          <Row label={<T en="Time cases took" hi="केसों में लगा समय" />} a={cell(sa, "time")} b={cell(sb, "time")}
            note={<T en={<>Against cases of the same type decided in the same year in the same court. It does not show who caused a delay. <Link className="link" href="/standings/">Court standings</Link>.</>} hi={<>उसी अदालत में उसी वर्ष तय हुए उसी प्रकार के केसों से तुलना। इससे यह पता नहीं चलता कि देरी किसकी वजह से हुई। <Link className="link" href="/standings/">वकीलों की स्थिति</Link>।</>} />} />
        </>}
        <Row label={<T en={<>For the side that filed / for the other side</>} hi="दायर करने वाले पक्ष / दूसरे पक्ष की ओर से" />}
          a={<span className="text-base">{A.pet} / {A.res}</span>} b={<span className="text-base">{B.pet} / {B.res}</span>}
          note={<T en={<>Which side the advocate usually appears for (see <Term k="petitioner">petitioner</Term>). Lawyers for the government mostly defend, which lowers a raw success rate. High Court figures count the latest {Math.max(A.kind === "hc" ? A.sample : 0, B.kind === "hc" ? B.sample : 0) || 300} cases.</>}
                       hi={<>वकील आम तौर पर किस पक्ष से पेश होते हैं (देखें <Term k="petitioner">याचिकाकर्ता</Term>)। सरकारी वकील ज़्यादातर बचाव करते हैं, जिससे कच्ची सफलता दर कम दिखती है। हाई कोर्ट के आँकड़े नवीनतम केसों से गिने गए हैं।</>} />} />
        {(A.area || B.area) && <Row label={<T en="Main subject (Supreme Court)" hi="मुख्य विषय (सुप्रीम कोर्ट)" />} a={<span className="text-base">{A.area ?? "–"}</span>} b={<span className="text-base">{B.area ?? "–"}</span>} />}
      </div>
    </section>
  );
}

function Opposed({ A, B }: { A: Who; B: Who }) {
  if (A.kind !== B.kind || A.slug === B.slug) return null;
  const bm = new Map(B.cases.map((c) => [c.id, c]));
  const rows = A.cases.flatMap((a) => { const b = bm.get(a.id); return b && a.side !== b.side && a.side !== "u" && b.side !== "u" ? [{ a, b }] : []; });
  const label = (r: R) => ({ W: "Favourable", L: "Unfavourable", D: "Partly", "-": "No clear result" }[r]);
  return (
    <section aria-labelledby="opp-h">
      <h2 id="opp-h" className="serif text-2xl font-semibold"><T en="Cases where they were on opposite sides" hi="केस जिनमें दोनों विरोधी पक्षों में थे" /></h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted mt-2"><T en="None in our records." hi="हमारे रिकॉर्ड में कोई नहीं।" />{A.kind === "hc" && <> <T en="(High Court records are checked over each advocate's latest 300 cases.)" hi="(हाई कोर्ट में हर वकील के नवीनतम 300 केस जाँचे गए।)" /></>}</p>
      ) : (
        <ul className="card divide-y divide-[var(--line-2)] mt-4">
          {rows.map(({ a, b }) => (
            <li key={a.id} className="px-4 py-3">
              {A.kind === "sc"
                ? <a className="link font-medium break-words" href={pdfUrl(a.id)} target="_blank" rel="noopener noreferrer">{a.t}</a>
                : <Link className="link font-medium break-words" href={`/track/?cnr=${a.id}`}>{a.t}</Link>}
              <div className="text-[13px] text-muted num">{a.d ? fmtDate(a.d) : ""}{a.cite ? `, ${a.cite}` : ""}</div>
              <div className="grid grid-cols-2 gap-4 mt-1.5 text-[13px]">
                <span><span className="text-muted">{A.name}:</span> <span className={`res res-${a.r}`}>{label(a.r)}</span></span>
                <span><span className="text-muted">{B.name}:</span> <span className={`res res-${b.r}`}>{label(b.r)}</span></span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
