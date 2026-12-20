"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { asset } from "@/lib/links";
import { fmtDate, pct, pts, ptsClass } from "@/lib/fmt";
import { BaselineBar, Metric } from "@/components/ui";
import Avatar from "@/components/Avatar";
import type { Rec } from "@/lib/data";

type HcRec = Rec & { type?: string };
type HcCase = { d: string; no: string; type: string; t: string; side: string; r: string; disp: string; bench: string; cnr: string };
type HcProfileData = {
  slug: string; name: string; court: string; court_slug: string; variants: string[]; record: HcRec;
  first_year: string | null; last_year: string | null; by_side: Record<string, HcRec>; by_type: HcRec[];
  benches: [string, number][]; cases: HcCase[]; cases_total: number;
};
const R: Record<string, [string, string]> = { W: ["Favourable", "text-pos"], L: ["Unfavourable", "text-neg"], P: ["Partly", "text-mid"], "-": ["Not scored", "text-muted"] };

export default function HcProfile() {
  const id = useSearchParams().get("id");
  const [p, setP] = useState<HcProfileData | null | "missing">(null);
  useEffect(() => {
    if (!id || !/^[a-z0-9-]+$/.test(id)) { setP("missing"); return; }
    fetch(asset(`/data/hc/adv/${id}.json`)).then((r) => (r.ok ? r.json() : "missing")).then((d) => {
      setP(d);
      if (d !== "missing") document.title = `${d.name} (${d.court}) | Courtcard`;
    });
  }, [id]);
  if (p === null) return <div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (p === "missing") return <div className="max-w-6xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">Advocate not found</h1></div>;
  const r = p.record;
  return (
    <div className="max-w-6xl mx-auto px-5 py-10">
      <Link href="/high-courts/" className="text-sm link">← High Courts</Link>
      <div className="eyebrow mt-4">{p.court}</div>
      <h1 className="serif text-4xl font-semibold mt-1 flex items-center gap-4"><Avatar name={p.name} size={72} />{p.name}</h1>
      <p className="text-sm text-muted mt-2">
        {p.first_year}–{p.last_year} · benches: {p.benches.map(([b, n]) => `${b} (${n})`).join(", ")}
        {p.variants.length > 1 && <> · also recorded as {p.variants.slice(1).join(", ")}</>}
      </p>
      <p className="text-xs text-muted mt-2">Names come from the e-Courts registry as typed by each court. A common name may cover more than one advocate.</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
        <Metric label="Appearances" value={r.apps} />
        <Metric label="Scored outcomes" value={r.dec} sub="Allowed, dismissed or partly allowed" />
        <Metric label="Success rate" value={pct(r.win)} sub={`Baseline ${pct(r.exp)}`} />
        <Metric label="Δ baseline" value={pts(r.wae_shrunk)} cls={ptsClass(r.wae_shrunk)} sub="Adjusted percentage points" />
      </div>
      <div className="card p-5 mt-6"><BaselineBar rec={r} /></div>

      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <div className="card p-5">
          <h2 className="serif text-xl font-semibold mb-3">By side</h2>
          <table className="data"><thead><tr><th>Side</th><th className="r">Appearances</th><th className="r">Scored</th><th className="r">Success</th><th className="r">Baseline</th></tr></thead>
            <tbody>{(["pet", "res"] as const).map((s) => { const x = p.by_side[s]; return (
              <tr key={s}><td>{s === "pet" ? "Petitioner / appellant" : "Respondent"}</td><td className="r num">{x.apps}</td><td className="r num">{x.dec}</td><td className="r num">{pct(x.win)}</td><td className="r num text-muted">{pct(x.exp)}</td></tr>); })}</tbody></table>
        </div>
        <div className="card p-5">
          <h2 className="serif text-xl font-semibold mb-3">By case type</h2>
          <table className="data"><thead><tr><th>Type</th><th className="r">Appearances</th><th className="r">Scored</th><th className="r">Success</th><th className="r">Baseline</th></tr></thead>
            <tbody>{p.by_type.map((x) => (
              <tr key={x.type}><td>{x.type}</td><td className="r num">{x.apps}</td><td className="r num">{x.dec}</td><td className="r num">{pct(x.win)}</td><td className="r num text-muted">{pct(x.exp)}</td></tr>))}</tbody></table>
        </div>
      </div>

      <h2 className="serif text-2xl font-semibold mt-10 mb-1">Cases</h2>
      <p className="text-sm text-muted mb-4">Latest {p.cases.length} of {p.cases_total}. The CNR can be looked up on the e-Courts services portal.</p>
      <div className="overflow-x-auto">
        <table className="data">
          <thead><tr><th>Decided</th><th>Case</th><th>Side</th><th>Disposal</th><th>Result</th></tr></thead>
          <tbody>{p.cases.map((c) => (
            <tr key={c.cnr + c.side}>
              <td className="num whitespace-nowrap">{c.d ? fmtDate(c.d) : "–"}</td>
              <td className="min-w-72"><div className="font-medium">{c.t}</div><div className="text-xs text-muted mt-1">{c.no} · {c.bench} · CNR {c.cnr}</div></td>
              <td className="text-sm">{c.side === "pet" ? "Petitioner" : "Respondent"}</td>
              <td className="text-sm text-muted">{c.disp || "–"}</td>
              <td className={`text-sm font-medium ${R[c.r]?.[1] ?? ""}`}>{R[c.r]?.[0] ?? c.r}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
