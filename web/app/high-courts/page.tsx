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
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-9">
      <h1 className="serif text-3xl sm:text-4xl font-semibold">High Court advocates</h1>
      {db.cases > 0 && <><p className="text-ink-2 mt-3 max-w-[68ch]">
        {fmt(db.cases)} cases from {db.courts.filter((c) => c.cases > 0).length} High Courts, read from the judgments and orders themselves, with{" "}
        {fmt(db.advocates)} advocates named as counsel. New orders are added every night, newest years first; every order of a case is merged into one
        record by its CNR number, and each case links to its latest order.
      </p>
      <div className="mt-8"><HcDb courts={db.courts} /></div></>}
      <h2 className="serif text-2xl font-semibold mt-16 pt-10 border-t rule">Registry records</h2>
      <p className="text-ink-2 mt-3 max-w-[68ch]">
        A second source: {fmt(hc.cases)} decided cases from the e-Courts registry of {Object.values(hc.courts).filter((c) => c.advocates > 0).length} High Courts, with the advocate for each side as
        entered by the court. {fmt(hc.profiles)} advocates with at least {hc.min_profile} appearances have a profile. Courts are added automatically as
        the open dataset publishes them. Most registry disposals (&ldquo;disposed of&rdquo;, withdrawn, transferred) do not say who prevailed and are
        not scored; only allowed, dismissed and partly allowed matters count towards success rates.
      </p>
      <table className="data card my-7 max-w-2xl">
        <thead><tr><th>Court</th><th className="r">Cases</th><th className="r">Profiles</th><th className="r">Benches</th></tr></thead>
        <tbody>
          {Object.entries(hc.courts).filter(([, c]) => c.advocates > 0).map(([k, c]) => (
            <tr key={k}><td>{c.name}</td><td className="r num">{fmt(c.cases)}</td><td className="r num">{fmt(c.advocates)}</td><td className="r num">{c.benches.length}</td></tr>
          ))}
        </tbody>
      </table>
      <HighCourts courts={hc.courts} minRanked={hc.min_ranked} />
      <p className="text-xs text-muted mt-8">Updated {hc.generated}. Source: Indian High Court Judgments dataset (CC-BY-4.0): judgment and order PDFs, and e-Courts case details.</p>
    </div>
  );
}
