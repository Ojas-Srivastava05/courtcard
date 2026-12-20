import type { Metadata } from "next";
import hc from "@/data/hc_summary.json";
import HighCourts from "@/components/HighCourts";
import HcDb from "@/components/HcDb";
import dbRaw from "@/data/hcdb_summary.json";

type HcDbSummary = { cases: number; advocates: number; courts: { code: string; name: string; slug: string; cases: number; advocates: number; from: number | null; to: number | null }[] };
const db = dbRaw as unknown as HcDbSummary;   // may be empty when the database was unreachable at build time

export const metadata: Metadata = { title: "High Courts", description: "Advocate appearances and outcomes in Indian High Courts, from the e-Courts registry." };

export default function Page() {
  const fmt = (n: number) => n.toLocaleString("en-IN");
  return (
    <div className="max-w-6xl mx-auto px-5 py-10">
      <div className="eyebrow">High Courts</div>
      <h1 className="serif text-4xl font-semibold mt-1">High Court advocates</h1>
      {db.cases > 0 && <><p className="text-ink-2 mt-3 max-w-3xl">
        {fmt(db.cases)} cases from {db.courts.filter((c) => c.cases > 0).length} High Courts, read from the judgments and orders themselves, with{" "}
        {fmt(db.advocates)} advocates named as counsel. New orders are added every night, newest years first; every order of a case is merged into one
        record by its CNR number.
      </p>
      <div className="mt-8"><HcDb courts={db.courts} /></div></>}
      <h2 className="serif text-2xl font-semibold mt-16">Registry records</h2>
      <p className="text-ink-2 mt-3 max-w-3xl">
        A second source: {fmt(hc.cases)} decided cases from the e-Courts registry of {Object.values(hc.courts).filter((c) => c.advocates > 0).length} High Courts, with the advocate for each side as
        entered by the court. {fmt(hc.profiles)} advocates with at least {hc.min_profile} appearances have a profile. Courts are added automatically as
        the open dataset publishes them. Most registry disposals (&ldquo;disposed of&rdquo;, withdrawn, transferred) do not say who prevailed and are
        not scored; only allowed, dismissed and partly allowed matters count towards success rates.
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 my-8">
        {Object.entries(hc.courts).filter(([, c]) => c.advocates > 0).map(([k, c]) => (
          <div key={k} className="card px-5 py-4">
            <div className="eyebrow">{c.name}</div>
            <div className="serif num text-2xl font-semibold mt-1">{fmt(c.cases)}</div>
            <div className="text-xs text-muted mt-1">cases · {fmt(c.advocates)} profiles · {c.benches.length} bench{c.benches.length === 1 ? "" : "es"}</div>
          </div>
        ))}
      </div>
      <HighCourts courts={hc.courts} minRanked={hc.min_ranked} />
      <p className="text-xs text-muted mt-8">Updated {hc.generated}. Source: Indian High Court Judgments dataset (CC-BY-4.0): judgment and order PDFs, and e-Courts case details.</p>
    </div>
  );
}
