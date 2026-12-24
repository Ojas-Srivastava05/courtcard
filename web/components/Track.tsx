"use client";
/** Track a High Court case: find it by CNR or by case number, read the latest order, save it in this browser
 *  and see when a newer order arrives in our records. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { rpc, rest, type HcCase } from "@/lib/db";
import { hcByNumber } from "@/lib/hcdata";
import { fmtDate, courtShort } from "@/lib/fmt";
import { useSaved, saveCase, removeCase, markSeen, type Saved } from "@/lib/saved";
import { T, useT } from "@/lib/i18n";
import { CaseBody } from "@/components/HcCaseView";
import Term from "@/components/Term";

export type CourtOpt = { code: string; name: string };
type Hit = { cnr: string; title: string; decided: string | null; orders: number; outcome: string | null; court: string };

const normCnr = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export default function Track({ courts }: { courts: CourtOpt[] }) {
  const cnr = normCnr(useSearchParams().get("cnr") ?? "");
  return cnr ? <CaseScreen cnr={cnr} /> : <Lookup courts={courts} />;
}

function CaseScreen({ cnr }: { cnr: string }) {
  const [c, setC] = useState<HcCase | undefined | "error">(undefined);
  const [tries, setTries] = useState(0);
  const saved = useSaved();
  const isSaved = saved.some((x) => x.cnr === cnr);

  useEffect(() => {
    setC(undefined);
    if (!/^[A-Z0-9]{10,20}$/.test(cnr)) { setC(null); return; }
    rpc<HcCase>("hc_case", { p_cnr: cnr }).then((d) => {
      setC(d);
      if (d) {
        document.title = `${d.case.title || cnr} | Track a case | Courtcard`;
        markSeen(cnr, d.case.decided, d.case.orders);   // opening a saved case counts as having seen its latest order
      }
    }).catch(() => setC("error"));
  }, [cnr, tries]);

  const back = <Link href="/track/" className="text-sm link"><T en="Track another case" hi="दूसरा केस ट्रैक करें" /></Link>;
  if (c === undefined) return <p className="text-muted" aria-live="polite"><T en="Looking up the case…" hi="केस खोजा जा रहा है…" /></p>;
  if (c === "error") return (
    <div className="card p-5" role="alert">
      <p className="font-medium"><T en="The case database did not answer in time." hi="केस डेटाबेस ने समय पर जवाब नहीं दिया।" /></p>
      <p className="text-sm text-muted mt-1"><T en="It is a free service and is sometimes busy. Try again in a moment." hi="यह एक मुफ़्त सेवा है और कभी-कभी व्यस्त रहती है। थोड़ी देर में फिर कोशिश करें।" /></p>
      <div className="flex gap-3 items-center mt-3"><button className="btn" onClick={() => setTries((n) => n + 1)}><T en="Try again" hi="फिर कोशिश करें" /></button>{back}</div>
    </div>
  );
  if (!c) return (
    <div className="card p-5" role="alert">
      <h2 className="serif text-xl font-semibold"><T en={`No case with CNR ${cnr} in our records`} hi={`हमारे रिकॉर्ड में CNR ${cnr} वाला कोई केस नहीं`} /></h2>
      <ul className="text-sm text-ink-2 mt-2 space-y-1 list-disc pl-5">
        <li><T en="Check the CNR: it has 16 letters and digits, for example DLHC010012342024." hi="CNR जाँचें: इसमें 16 अक्षर और अंक होते हैं, जैसे DLHC010012342024।" /></li>
        <li><T en="We hold High Court cases only, and only those with an order in the open dataset. New orders reach the dataset after some weeks." hi="हमारे पास केवल हाई कोर्ट के केस हैं, और वही जिनका आदेश ओपन डेटासेट में है। नए आदेश कुछ हफ़्तों बाद डेटासेट में आते हैं।" /></li>
        <li><T en={<>For a district court case, or today&rsquo;s status, use <a className="link" href="https://services.ecourts.gov.in/" target="_blank" rel="noopener noreferrer">eCourts services</a>.</>} hi={<>ज़िला अदालत के केस या आज की स्थिति के लिए <a className="link" href="https://services.ecourts.gov.in/" target="_blank" rel="noopener noreferrer">eCourts सेवा</a> देखें।</>} /></li>
      </ul>
      <div className="mt-3">{back}</div>
    </div>
  );

  const k = c.case;
  const toggle = () => isSaved ? removeCase(cnr) : saveCase({ cnr, title: k.title || cnr, court: courtShort(c.court.name), decided: k.decided, orders: k.orders, savedAt: new Date().toLocaleDateString("en-CA") });
  return (
    <div>
      <div className="mb-5">{back}</div>
      <CaseBody c={c} titleTag="h2" actions={
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className={`btn ${isSaved ? "" : "btn-primary"}`} onClick={toggle} aria-pressed={isSaved}>
            {isSaved ? <T en="Saved in this browser (remove)" hi="इस ब्राउज़र में सहेजा गया (हटाएँ)" /> : <T en="Save this case" hi="यह केस सहेजें" />}
          </button>
          <span className="text-[13px] text-muted max-w-[46ch]">
            <T en="Saved cases stay on this device only. Come back to this page to see if a newer order has arrived." hi="सहेजे गए केस केवल इसी डिवाइस पर रहते हैं। नया आदेश आया है या नहीं, यह देखने के लिए इस पेज पर लौटें।" />
          </span>
        </div>
      } />
    </div>
  );
}

function Lookup({ courts }: { courts: CourtOpt[] }) {
  const router = useRouter();
  const t = useT();
  const [mode, setMode] = useState<"cnr" | "no">("cnr");
  const [cnr, setCnr] = useState("");
  const [court, setCourt] = useState("");
  const [type, setType] = useState("");
  const [no, setNo] = useState("");
  const [year, setYear] = useState("");
  const [err, setErr] = useState("");
  const [hits, setHits] = useState<Hit[] | "loading" | "error" | null>(null);
  const name = Object.fromEntries(courts.map((c) => [c.code, c.name]));

  const goCnr = (e: React.FormEvent) => {
    e.preventDefault();
    const v = normCnr(cnr);
    if (v.length !== 16) { setErr(t(`A CNR has 16 letters and digits; you entered ${v.length}.`, `CNR में 16 अक्षर और अंक होते हैं; आपने ${v.length} दर्ज किए।`)); return; }
    setErr("");
    router.push(`/track/?cnr=${v}`);
  };
  const goNo = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = no.replace(/\D/g, ""), y = year.replace(/\D/g, "");
    if (!court || !n || y.length !== 4) { setErr(t("Choose the court and enter the case number and a four-digit year.", "अदालत चुनें, और केस नंबर तथा चार अंकों का वर्ष दर्ज करें।")); return; }
    setErr("");
    setHits("loading");
    try {
      const want = type.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const keep = (rows: Hit[]) => (want ? rows.filter((r) => r.title.toUpperCase().replace(/[^A-Z0-9/]/g, "").startsWith(want)) : rows);
      const full = await hcByNumber(court, n, y).catch(() => [] as Hit[]);
      if (keep(full).length) { setHits(keep(full)); return; }
      // A case filed in year y has no order before y: the date bound keeps the scan inside the free database's time limit.
      const q = `hc_cases?select=cnr,title,decided,orders,outcome,court&court=eq.${court}&decided=gte.${y}-01-01&title=ilike.${encodeURIComponent(`*/${n}/${y} *`)}&limit=40`;
      const rows = await rest<Hit[]>(q).catch(() => new Promise<Hit[]>((ok, no) => setTimeout(() => rest<Hit[]>(q).then(ok, no), 800)));
      setHits(keep(rows));
    } catch { setHits("error"); }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_20rem] gap-8 items-start">
      <div className="grid gap-8 min-w-0">
        <section className="card p-5 sm:p-6" aria-labelledby="find-h">
          <h2 id="find-h" className="serif text-xl font-semibold"><T en="Find your case" hi="अपना केस खोजें" /></h2>
          <div className="flex flex-wrap gap-2 mt-3" role="group" aria-label={t("How to find the case", "केस कैसे खोजें")}>
            <button type="button" className="chip" aria-pressed={mode === "cnr"} onClick={() => { setMode("cnr"); setErr(""); }}><T en="I have the CNR" hi="मेरे पास CNR है" /></button>
            <button type="button" className="chip" aria-pressed={mode === "no"} onClick={() => { setMode("no"); setErr(""); }}><T en="I have the case number" hi="मेरे पास केस नंबर है" /></button>
          </div>

          {mode === "cnr" ? (
            <form onSubmit={goCnr} className="mt-5" noValidate>
              <label htmlFor="cnr" className="text-sm font-medium"><Term k="cnr" /> <span className="font-normal text-muted"><T en="(16 letters and digits)" hi="(16 अक्षर और अंक)" /></span></label>
              <div className="flex flex-col sm:flex-row gap-2 mt-1.5">
                <input id="cnr" value={cnr} onChange={(e) => setCnr(e.target.value)} placeholder="For example DLHC010012342024" autoComplete="off" spellCheck={false}
                  className="h-11 px-3 text-[15px] uppercase placeholder:normal-case tracking-wide sm:flex-1 min-w-0" aria-describedby="track-err" />
                <button className="btn btn-primary h-11 justify-center"><T en="Show the case" hi="केस दिखाएँ" /></button>
              </div>
            </form>
          ) : (
            <form onSubmit={goNo} className="mt-5 grid gap-3" noValidate>
              <label className="grid gap-1.5 text-sm font-medium">
                <T en="High Court" hi="हाई कोर्ट" />
                <select value={court} onChange={(e) => setCourt(e.target.value)} className="h-11 px-3 text-[15px] font-normal">
                  <option value="">{t("Choose a court", "अदालत चुनें")}</option>
                  {courts.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-[1fr_1fr_5.5rem] gap-2">
                <label className="grid gap-1.5 text-sm font-medium min-w-0">
                  <span><T en="Type" hi="प्रकार" /> <span className="font-normal text-muted"><T en="(optional)" hi="(वैकल्पिक)" /></span></span>
                  <input value={type} onChange={(e) => setType(e.target.value)} placeholder="WP(C)" className="h-11 px-3 text-[15px] font-normal" autoComplete="off" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium min-w-0">
                  <T en="Number" hi="नंबर" />
                  <input value={no} onChange={(e) => setNo(e.target.value)} inputMode="numeric" placeholder="1234" className="h-11 px-3 text-[15px] font-normal" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium min-w-0">
                  <T en="Year" hi="वर्ष" />
                  <input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" maxLength={4} placeholder="2025" className="h-11 px-3 text-[15px] font-normal" />
                </label>
              </div>
              <p className="text-[13px] text-muted"><T en={<>Written on court papers as type/number/year, for example WP(C)/1234/2025. See <Term k="caseNumber">case number</Term>.</>} hi={<>अदालती काग़ज़ों पर प्रकार/नंबर/वर्ष के रूप में लिखा होता है, जैसे WP(C)/1234/2025। देखें <Term k="caseNumber">केस नंबर</Term>।</>} /></p>
              <button className="btn btn-primary h-11 justify-center sm:justify-self-start"><T en="Search" hi="खोजें" /></button>
            </form>
          )}
          <p id="track-err" className="text-sm text-neg mt-2 min-h-[1.25rem]" aria-live="polite">{err}</p>

          {mode === "no" && hits === "loading" && <p className="text-muted text-sm" aria-live="polite"><T en="Searching…" hi="खोज जारी…" /></p>}
          {mode === "no" && hits === "error" && <p className="text-sm text-neg" role="alert"><T en="The case database did not answer in time. Searching by case number is slow for older years; try again, or search by CNR, which is always fast." hi="केस डेटाबेस ने समय पर जवाब नहीं दिया। पुराने वर्षों के लिए केस नंबर से खोज धीमी है; फिर कोशिश करें, या CNR से खोजें, जो हमेशा तेज़ है।" /></p>}
          {mode === "no" && Array.isArray(hits) && (hits.length === 0 ? (
            <p className="text-sm text-ink-2"><T en="No case with that number and year in our records for this court. Check the number, leave the type empty, or search by CNR." hi="इस अदालत के हमारे रिकॉर्ड में इस नंबर और वर्ष का कोई केस नहीं। नंबर जाँचें, प्रकार ख़ाली छोड़ें, या CNR से खोजें।" /></p>
          ) : (
            <ul className="divide-y divide-[var(--line-2)] border-t rule mt-1">
              {hits.map((h) => (
                <li key={h.cnr}>
                  <Link href={`/track/?cnr=${h.cnr}`} className="block py-3 hover:bg-panel-2 -mx-2 px-2 rounded-[3px]">
                    <span className="font-medium text-accent break-words">{h.title}</span>
                    <span className="block text-[13px] text-muted num">{name[h.court] ?? ""}, CNR {h.cnr}{h.decided ? `, latest order ${fmtDate(h.decided)}` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </section>

        <SavedList />
      </div>

      <Coverage />
    </div>
  );
}

function SavedList() {
  const saved = useSaved();
  const [live, setLive] = useState<Record<string, { decided: string | null; orders: number }> | "error" | null>(null);
  const key = saved.map((s) => s.cnr).sort().join(",");

  useEffect(() => {
    if (!key) return;
    let stop = false;
    // hc_case reads the full dataset, then the database for cases that are new tonight
    Promise.all(key.split(",").map((cnr) => rpc<HcCase>("hc_case", { p_cnr: cnr })))
      .then((d) => { if (!stop) setLive(Object.fromEntries(d.filter((x) => x).map((x) => [x!.case.cnr, { decided: x!.case.decided, orders: x!.case.orders }]))); })
      .catch(() => { if (!stop) setLive("error"); });
    return () => { stop = true; };
  }, [key]);

  return (
    <section aria-labelledby="saved-h">
      <h2 id="saved-h" className="serif text-xl font-semibold"><T en="Your saved cases" hi="आपके सहेजे गए केस" /></h2>
      {saved.length === 0 ? (
        <p className="text-sm text-muted mt-2"><T en="None yet. Open a case and choose “Save this case” to keep it here. Saved cases stay in this browser only." hi="अभी कोई नहीं। कोई केस खोलें और “यह केस सहेजें” चुनें। सहेजे गए केस केवल इसी ब्राउज़र में रहते हैं।" /></p>
      ) : (
        <>
          {live === "error" && <p className="text-sm text-muted mt-2"><T en="Could not check for new orders just now." hi="अभी नए आदेशों की जाँच नहीं हो सकी।" /></p>}
          <ul className="card divide-y divide-[var(--line-2)] mt-3">
            {saved.map((s) => <SavedRow key={s.cnr} s={s} now={live && live !== "error" ? live[s.cnr] : undefined} />)}
          </ul>
        </>
      )}
    </section>
  );
}

function SavedRow({ s, now }: { s: Saved; now?: { decided: string | null; orders: number } }) {
  const t = useT();
  const fresh = !!now && ((now.decided ?? "") > (s.decided ?? "") || now.orders > s.orders);
  return (
    <li className="px-4 py-3 flex gap-3 items-start">
      <div className="min-w-0 flex-1">
        <Link href={`/track/?cnr=${s.cnr}`} className="link font-medium break-words">{s.title}</Link>
        <div className="text-[13px] text-muted mt-0.5 num">{s.court}, CNR {s.cnr}</div>
        <div className="text-[13px] mt-1">
          {fresh ? (
            <span className="badge badge-accent"><T en={`New order${now!.decided ? ` of ${fmtDate(now!.decided)}` : ""}`} hi={`नया आदेश${now!.decided ? ` (${fmtDate(now!.decided)})` : ""}`} /></span>
          ) : (
            <span className="text-muted"><T en={s.decided ? `Latest order ${fmtDate(s.decided)}; nothing newer yet` : "No newer order yet"} hi={s.decided ? `नवीनतम आदेश ${fmtDate(s.decided)}; अभी कोई नया नहीं` : "अभी कोई नया आदेश नहीं"} /></span>
          )}
        </div>
      </div>
      <button type="button" className="text-[13px] text-muted hover:text-neg underline underline-offset-2 shrink-0 py-1" onClick={() => removeCase(s.cnr)} aria-label={t(`Remove ${s.title} from saved cases`, `${s.title} को सहेजे गए केसों से हटाएँ`)}>
        <T en="Remove" hi="हटाएँ" />
      </button>
    </li>
  );
}

function Coverage() {
  return (
    <aside className="grid gap-4 text-sm lg:sticky lg:top-20" aria-labelledby="cov-h">
      <div className="card p-5">
        <h2 id="cov-h" className="font-semibold"><T en="What this shows" hi="यहाँ क्या दिखता है" /></h2>
        <ul className="mt-2 space-y-1.5 list-disc pl-5 text-ink-2 leading-relaxed">
          <li><T en="High Court cases with at least one order in the public Indian High Court Judgments dataset." hi="हाई कोर्ट के वे केस जिनका कम से कम एक आदेश सार्वजनिक Indian High Court Judgments डेटासेट में है।" /></li>
          <li><T en="The number of orders we have seen, the latest order as a PDF, and the advocates named." hi="हमें मिले आदेशों की संख्या, नवीनतम आदेश PDF में, और दर्ज वकील।" /></li>
          <li><T en="The result, when the order says allowed, dismissed or partly allowed." hi="परिणाम, जब आदेश में स्वीकार, ख़ारिज या आंशिक रूप से स्वीकार लिखा हो।" /></li>
        </ul>
        <h2 className="font-semibold mt-4"><T en="What it does not show" hi="यहाँ क्या नहीं दिखता" /></h2>
        <ul className="mt-2 space-y-1.5 list-disc pl-5 text-ink-2 leading-relaxed">
          <li><T en="Today's status, the next hearing date or the cause list. The live record is on eCourts." hi="आज की स्थिति, अगली सुनवाई की तारीख़ या वाद सूची। लाइव रिकॉर्ड eCourts पर है।" /></li>
          <li><T en="Orders from the last few weeks: the dataset is updated after the courts publish them." hi="पिछले कुछ हफ़्तों के आदेश: अदालतों के प्रकाशित करने के बाद डेटासेट अपडेट होता है।" /></li>
          <li><T en="District court cases, tribunals and pending Supreme Court cases." hi="ज़िला अदालतों, अधिकरणों और सुप्रीम कोर्ट में लंबित केस।" /></li>
        </ul>
        <ul className="mt-4 space-y-1.5">
          <li><a className="link" href="https://hcservices.ecourts.gov.in/" target="_blank" rel="noopener noreferrer"><T en="eCourts: High Court case status" hi="eCourts: हाई कोर्ट केस की स्थिति" /></a></li>
          <li><a className="link" href="https://services.ecourts.gov.in/" target="_blank" rel="noopener noreferrer"><T en="eCourts: district court case status" hi="eCourts: ज़िला अदालत केस की स्थिति" /></a></li>
          <li><a className="link" href="https://www.sci.gov.in/" target="_blank" rel="noopener noreferrer"><T en="Supreme Court of India: case status" hi="भारत का सर्वोच्च न्यायालय: केस की स्थिति" /></a></li>
        </ul>
      </div>
      <p className="text-[13px] text-muted px-1">
        <T en={<>Supreme Court: we hold reported judgments, not pending cases. <Link className="link" href="/judgments/">Search Supreme Court judgments</Link>.</>} hi={<>सुप्रीम कोर्ट: हमारे पास रिपोर्टेड फ़ैसले हैं, लंबित केस नहीं। <Link className="link" href="/judgments/">सुप्रीम कोर्ट के फ़ैसले खोजें</Link>।</>} />
      </p>
    </aside>
  );
}
