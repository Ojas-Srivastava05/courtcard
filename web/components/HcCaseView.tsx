"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { rpc, HC_OUTCOME, fetchOrderPdf, type HcCase } from "@/lib/db";
import { fmtDate } from "@/lib/fmt";
import Avatar from "@/components/Avatar";
import { courtShort } from "@/lib/fmt";
import Term from "@/components/Term";
import { T } from "@/lib/i18n";
import { span, timeForTitle, usePaceIndex } from "@/lib/pace";

export default function HcCaseView() {
  const cnr = (useSearchParams().get("cnr") ?? "").toUpperCase();
  const [c, setC] = useState<HcCase | undefined | "error">(undefined);
  useEffect(() => {
    if (!/^[A-Z0-9]{10,20}$/.test(cnr)) { setC(null); return; }
    rpc<HcCase>("hc_case", { p_cnr: cnr }).then((d) => { setC(d); if (d) document.title = `${d.case.title || cnr} | Courtcard`; }).catch(() => setC("error"));
  }, [cnr]);
  if (c === undefined) return <div className="max-w-5xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (c === "error") return <div className="max-w-5xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">The case database did not answer</h1><p className="text-ink-2 mt-3">It is a free service and is sometimes busy. Reload the page in a minute.</p></div>;
  if (!c) return (
    <div className="max-w-5xl mx-auto px-5 py-16">
      <h1 className="serif text-3xl font-semibold">We have no case with this CNR</h1>
      <p className="text-ink-2 mt-3 max-w-[60ch]">Check the 16 characters of the CNR, or look the case up by its case number. Our records come from orders published in the open dataset, so a recent or district court case may not be here yet.</p>
      <Link className="btn btn-primary mt-5" href="/track/">Track a case</Link>
    </div>
  );
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-5 py-9">
      <nav className="text-xs text-muted mb-6"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/high-courts/" className="hover:text-ink">High Courts</Link> / {c.case.cnr}</nav>
      <CaseBody c={c} />
    </div>
  );
}

/** Everything about one High Court case: title, plain summary, latest order PDF, counsel. Used here and on /track/. */
export function CaseBody({ c, actions, titleTag: H = "h1" }: { c: NonNullable<HcCase>; actions?: React.ReactNode; titleTag?: "h1" | "h2" }) {
  const k = c.case;
  const col = (side: string, title: string) => {
    const rows = c.counsel.filter((x) => x.side === side);
    if (!rows.length && side === "u") return null;
    return (
      <div className="card p-5">
        <div className="eyebrow mb-4">{title}</div>
        {rows.length === 0 ? <p className="text-sm text-muted">No counsel recorded.</p> : (
          <ul className="space-y-3">
            {rows.map((x) => (
              <li key={x.slug ?? x.name} className="flex items-center gap-3">
                <Avatar name={x.name} size={34} />
                <div>{x.slug ? <Link className="link font-medium" href={`/high-courts/counsel/?id=${x.slug}`}>{x.name}</Link> : <span className="font-medium">{x.name}</span>}
                  {x.apps !== null && <div className="text-xs text-muted">{x.apps} case{x.apps === 1 ? "" : "s"} in this court</div>}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  return (
    <div>
      <div className="eyebrow">High Court of {courtShort(c.court.name)}</div>
      <H className="serif text-2xl sm:text-3xl md:text-4xl font-semibold mt-1 break-words">{k.title || k.cnr}</H>
      <div className="flex flex-wrap gap-2 mt-4">
        <span className="badge"><Term k="cnr" /> {k.cnr}</span>
        {k.disposal && <span className="badge badge-accent">{k.disposal}</span>}
        {k.outcome && HC_OUTCOME[k.outcome] !== k.disposal && <span className="badge">{HC_OUTCOME[k.outcome]}</span>}
        <span className="badge">{k.orders} order{k.orders === 1 ? "" : "s"} seen</span>
      </div>
      <p className="text-sm text-muted mt-4">
        {k.first_order && k.decided && k.first_order !== k.decided ? <>Orders from {fmtDate(k.first_order)} to {fmtDate(k.decided)}</> : k.decided ? <>Order of {fmtDate(k.decided)}</> : null}
        {k.judge && <> · Bench: {k.judge}</>}
      </p>
      {actions}
      <PlainSummary c={c} />
      {c.pdf && <OrderPdf pdf={c.pdf} cnr={k.cnr} date={k.decided} />}
      <h2 className="serif text-2xl font-semibold mt-10 mb-4">Counsel</h2>
      <div className="grid md:grid-cols-2 gap-5">
        {col("p", "For the petitioners / appellants")}
        {col("r", "For the respondents")}
      </div>
      <div className="mt-5">{col("u", "Side not stated in the order")}</div>
      <p className="text-xs text-muted mt-8">
        {c.pdf ? "The order is served unaltered from the Indian High Court Judgments open dataset (CC-BY-4.0). " : "Earlier orders of this case can be found on the e-Courts services portal by its CNR number. "}
        Counsel are read automatically from the order; spotted a mistake?{" "}
        <a className="link" href="https://github.com/Ojas-Srivastava05/courtcard/issues/new?template=correction.yml" target="_blank" rel="noopener noreferrer">File a correction</a>.
      </p>
    </div>
  );
}

/** What the record says, in plain words. */
function PlainSummary({ c }: { c: NonNullable<HcCase> }) {
  const k = c.case;
  const when = k.decided ? fmtDate(k.decided) : null;
  const usual = timeForTitle(usePaceIndex(), k.court, k.title);
  const outcome = k.outcome === "p"
    ? <T en={<>The latest order we hold records the case as <Term k="allowed">allowed</Term>: the side that filed it got what it asked for, at least in part of that order.</>} hi={<>हमारे पास मौजूद नवीनतम आदेश में केस <Term k="allowed">स्वीकार</Term> दर्ज है: दायर करने वाले पक्ष को कम से कम आंशिक रूप से वह मिला जो उसने माँगा था।</>} />
    : k.outcome === "r"
    ? <T en={<>The latest order we hold records the case as <Term k="dismissed">dismissed</Term>: the side that filed it did not get what it asked for.</>} hi={<>हमारे पास मौजूद नवीनतम आदेश में केस <Term k="dismissed">ख़ारिज</Term> दर्ज है: दायर करने वाले पक्ष को वह नहीं मिला जो उसने माँगा था।</>} />
    : k.outcome === "h"
    ? <T en="The latest order we hold records the case as partly allowed: the side that filed it got some of what it asked for." hi="हमारे पास मौजूद नवीनतम आदेश में केस आंशिक रूप से स्वीकार दर्ज है: दायर करने वाले पक्ष को माँगी गई चीज़ों में से कुछ मिला।" />
    : k.disposal
    ? <T en={<>The latest order we hold says &ldquo;{k.disposal}&rdquo;. That is not a clear win or loss for either side; read the order for what the court directed.</>} hi={<>हमारे पास मौजूद नवीनतम आदेश में &ldquo;{k.disposal}&rdquo; लिखा है। यह किसी पक्ष की स्पष्ट जीत या हार नहीं है; अदालत ने क्या निर्देश दिया, यह आदेश में पढ़ें।</>} />
    : <T en="The latest order we hold does not record a final result. The case may still be pending, or the order may be an interim one (notice issued, adjourned, interim relief)." hi="हमारे पास मौजूद नवीनतम आदेश में कोई अंतिम परिणाम दर्ज नहीं है। केस अभी लंबित हो सकता है, या आदेश अंतरिम हो सकता है (नोटिस, स्थगन, अंतरिम राहत)।" />;
  return (
    <section className="mt-6 bg-[var(--accent-wash)] border border-[color-mix(in_srgb,var(--accent)_20%,transparent)] rounded-[3px] px-4 sm:px-5 py-4">
      <h2 className="font-semibold text-accent-2"><T en="In plain words" hi="आसान शब्दों में" /></h2>
      <ul className="mt-2 space-y-1.5 text-[15px] text-ink leading-relaxed list-disc pl-5">
        <li>
          <T en={<>We have {k.orders} <Term k="order">order{k.orders === 1 ? "" : "s"}</Term> of this case{when ? <>, the latest dated {when}</> : null}.</>}
             hi={<>इस केस के हमारे पास {k.orders} <Term k="order">आदेश</Term> हैं{when ? <>, नवीनतम {when} का</> : null}।</>} />
        </li>
        <li>{outcome}</li>
        <li>
          <T en={<>{c.counsel.length} advocate{c.counsel.length === 1 ? " is" : "s are"} named in the orders.</>} hi={<>आदेशों में {c.counsel.length} वकील दर्ज हैं।</>} />
        </li>
        {usual && (
          <li>
            <T en={<>Half the cases of this type decided by this court in recent years ended within {span(usual.median)} of being registered, and nine in ten within {span(usual.p90)}. <Link className="link" href={`/case-time/?court=${usual.slug}&p=${usual.kind}`}>Check how long yours has taken</Link>.</>}
               hi={<>हाल के वर्षों में इस अदालत के इस प्रकार के आधे केस दर्ज होने के {span(usual.median, true)} के भीतर ख़त्म हुए, और दस में से नौ {span(usual.p90, true)} के भीतर। <Link className="link" href={`/case-time/?court=${usual.slug}&p=${usual.kind}`}>देखें आपके केस में कितना समय लगा</Link>।</>} />
          </li>
        )}
        <li className="text-ink-2">
          <T en={<>Next hearing dates and today&rsquo;s status are not shown here. Check them on <a className="link" href="https://hcservices.ecourts.gov.in/" target="_blank" rel="noopener noreferrer">eCourts High Court services</a> with the CNR.</>}
             hi={<>अगली सुनवाई की तारीख़ और आज की स्थिति यहाँ नहीं दिखती। इन्हें CNR से <a className="link" href="https://hcservices.ecourts.gov.in/" target="_blank" rel="noopener noreferrer">eCourts हाई कोर्ट सेवा</a> पर देखें।</>} />
        </li>
      </ul>
    </section>
  );
}

function OrderPdf({ pdf, cnr, date }: { pdf: { archive: string; off: number; len: number }; cnr: string; date: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [msg, setMsg] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const open = () => {
    setState("loading");
    fetchOrderPdf(pdf).then((b) => { setUrl(URL.createObjectURL(b)); setState("idle"); }).catch((e) => { setMsg(String(e.message ?? e)); setState("error"); });
  };
  const kb = Math.round(pdf.len / 1024);
  return (
    <section className="mt-8 card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b rule">
        <div>
          <div className="font-medium">{date ? `Order of ${fmtDate(date)}` : "Latest order"}</div>
          <div className="text-xs text-muted num">PDF, {kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`}</div>
        </div>
        <div className="flex gap-2">
          {!url && <button className="btn btn-primary" onClick={open} disabled={state === "loading"}>{state === "loading" ? "Opening…" : "Read the order"}</button>}
          {url && <a className="btn" href={url} download={`${cnr}${date ? "_" + date : ""}.pdf`}>Download PDF</a>}
          {url && <a className="btn" href={url} target="_blank" rel="noopener">Open in new tab</a>}
        </div>
      </div>
      {state === "error" && <p className="text-sm text-neg px-4 py-3">The order could not be opened ({msg}). It will be available again after tonight&rsquo;s update.</p>}
      {url && <iframe src={url} title={`Order in ${cnr}`} className="w-full h-[75vh] block bg-panel-2" />}
    </section>
  );
}
