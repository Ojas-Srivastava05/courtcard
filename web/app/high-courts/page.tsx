import type { Metadata } from "next";
import hc from "@/data/hc_summary.json";
import HighCourts from "@/components/HighCourts";
import HcDb from "@/components/HcDb";
import dbRaw from "@/data/hcdb_summary.json";

type HcDbSummary = { cases: number; advocates: number; listed: number; min_listed: number; courts: { code: string; name: string; slug: string; cases: number; advocates: number; from: number | null; to: number | null }[] };
const db = dbRaw as unknown as HcDbSummary;   // may be empty when the database was unreachable at build time

export const metadata: Metadata = { title: "High Courts", description: "Advocate appearances and outcomes in Indian High Courts, from the e-Courts registry." };

export default function Page() {
  const fmt = (n: number) => n.toLocaleString("en-IN");
  const loaded = db.courts.filter((c) => c.cases > 0).length;
  const registry = Object.values(hc.courts).filter((c) => c.advocates > 0);
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-9">
      <h1 className="serif text-3xl sm:text-4xl font-semibold">High Court advocates</h1>
      {db.cases > 0 && <><p className="text-ink-2 mt-3 max-w-[68ch]">
        {fmt(db.cases)} cases from {loaded} High Courts, read from the judgments and orders themselves, with{" "}
        {fmt(db.listed)} advocate profiles (one for each spelling of a name in each court, with {db.min_listed} or more cases). New orders are added as the open dataset publishes them; every order of a case is merged into one
        record by its CNR number, and each case links to its latest order.
        {loaded < 25 && <> The remaining {25 - loaded} of India&rsquo;s 25 High Courts are being loaded and will appear here as their orders are read.</>}
      </p>
      <div className="mt-8"><HcDb courts={db.courts} /></div></>}
      <h2 className="serif text-2xl font-semibold mt-16 pt-10 border-t rule">Registry details: {registry.map((c) => c.name.replace(/^High Court of /, "").replace(/ High Court$/, "")).join(", ")}</h2>
      <p className="text-ink-2 mt-3 max-w-[68ch]">
        A separate, smaller source. Besides the orders above, the open dataset publishes each court registry&rsquo;s own case details, which name the
        advocate for each side as entered by the court. So far it publishes these only for the {registry.length} courts below; the other High Courts
        appear in the search above, which reads the orders themselves. Courts are added here automatically if the dataset adds them.
        Most registry disposals (&ldquo;disposed of&rdquo;, withdrawn, transferred) do not say who prevailed and are not scored.
      </p>
      <div className="card scroll-x my-7 max-w-2xl">
      <table className="data">
        <thead><tr><th>Court</th><th className="r">Registry cases</th><th className="r">Advocate profiles</th><th className="r">Benches</th></tr></thead>
        <tbody>
          {registry.map((c) => (
            <tr key={c.name}><td>{c.name}</td><td className="r num">{fmt(c.cases)}</td><td className="r num">{fmt(c.advocates)}</td><td className="r num">{c.benches.length}</td></tr>
          ))}
        </tbody>
      </table>
      </div>
      <HighCourts courts={hc.courts} minRanked={hc.min_ranked} />
      <p className="text-xs text-muted mt-8">Updated {hc.generated}. Source: Indian High Court Judgments dataset (CC-BY-4.0): judgment and order PDFs, and e-Courts case details.</p>
    </div>
  );
}
