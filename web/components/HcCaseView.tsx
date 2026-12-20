"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { rpc, HC_OUTCOME, fetchOrderPdf, type HcCase } from "@/lib/db";
import { fmtDate } from "@/lib/fmt";
import Avatar from "@/components/Avatar";
import { courtShort } from "@/components/HcDb";

export default function HcCaseView() {
  const cnr = (useSearchParams().get("cnr") ?? "").toUpperCase();
  const [c, setC] = useState<HcCase | undefined | "error">(undefined);
  useEffect(() => {
    if (!/^[A-Z0-9]{10,20}$/.test(cnr)) { setC(null); return; }
    rpc<HcCase>("hc_case", { p_cnr: cnr }).then((d) => { setC(d); if (d) document.title = `${d.case.title || cnr} | Courtcard`; }).catch(() => setC("error"));
  }, [cnr]);
  if (c === undefined) return <div className="max-w-5xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (c === "error") return <div className="max-w-5xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">The case database is not reachable right now</h1></div>;
  if (!c) return <div className="max-w-5xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">Case not found</h1><Link className="link" href="/high-courts/">High Courts</Link></div>;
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
              <li key={x.slug} className="flex items-center gap-3">
                <Avatar name={x.name} size={34} />
                <div><Link className="link font-medium" href={`/high-courts/counsel/?id=${x.slug}`}>{x.name}</Link>
                  <div className="text-xs text-muted">{x.apps} case{x.apps === 1 ? "" : "s"} in this court</div></div>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-5 py-9">
      <nav className="text-xs text-muted mb-6"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/high-courts/" className="hover:text-ink">High Courts</Link> / {k.cnr}</nav>
      <div className="eyebrow">High Court of {courtShort(c.court.name)}</div>
      <h1 className="serif text-2xl sm:text-3xl md:text-4xl font-semibold mt-1 break-words">{k.title || k.cnr}</h1>
      <div className="flex flex-wrap gap-2 mt-4">
        <span className="badge">CNR {k.cnr}</span>
        {k.disposal && <span className="badge badge-accent">{k.disposal}</span>}
        {k.outcome && HC_OUTCOME[k.outcome] !== k.disposal && <span className="badge">{HC_OUTCOME[k.outcome]}</span>}
        <span className="badge">{k.orders} order{k.orders === 1 ? "" : "s"} seen</span>
      </div>
      <p className="text-sm text-muted mt-4">
        {k.first_order && k.decided && k.first_order !== k.decided ? <>Orders from {fmtDate(k.first_order)} to {fmtDate(k.decided)}</> : k.decided ? <>Order of {fmtDate(k.decided)}</> : null}
        {k.judge && <> · Bench: {k.judge}</>}
      </p>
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
