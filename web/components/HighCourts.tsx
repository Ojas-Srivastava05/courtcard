"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { asset } from "@/lib/links";
import Avatar from "@/components/Avatar";
import { pct, pts, ptsClass } from "@/lib/fmt";

// [slug, name, court, apps, w, l, p, wae_shrunk, win, last_year]
type Row = [string, string, string, number, number, number, number, number | null, number | null, string | null];
type Court = { name: string; cases: number; advocates: number };

export default function HighCourts({ courts, minRanked }: { courts: Record<string, Court>; minRanked: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [court, setCourt] = useState<string>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"apps" | "rel">("apps");
  useEffect(() => { fetch(asset("/data/hc/index.json")).then((r) => r.json()).then(setRows); }, []);

  const shown = useMemo(() => {
    if (!rows) return [];
    const ql = q.trim().toLowerCase();
    let r = rows.filter((x) => (court === "all" || x[2] === court) && (!ql || x[1].toLowerCase().includes(ql)));
    if (sort === "rel") r = r.filter((x) => x[4] + x[5] + x[6] >= minRanked).sort((a, b) => (b[7] ?? 0) - (a[7] ?? 0));
    return r.slice(0, 100);
  }, [rows, court, q, sort, minRanked]);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {[["all", "All courts"], ...Object.entries(courts).filter(([, c]) => c.advocates > 0).map(([k, c]) => [k, c.name])].map(([k, label]) => (
          <button key={k} onClick={() => setCourt(k)} className={`badge ${court === k ? "badge-accent" : ""} cursor-pointer`}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a High Court advocate"
          className="border rule rounded-md px-3 py-2 text-sm w-72 bg-panel" aria-label="Search High Court advocates" />
        <select value={sort} onChange={(e) => setSort(e.target.value as "apps" | "rel")} className="border rule rounded-md px-3 py-2 text-sm bg-panel" aria-label="Sort">
          <option value="apps">Most appearances</option>
          <option value="rel">Relative to baseline (min {minRanked} scored)</option>
        </select>
      </div>
      {!rows ? <p className="text-muted">Loading…</p> : (
        <div className="overflow-x-auto">
          <table className="data">
            <thead><tr>
              <th className="w-8">#</th><th>Advocate</th><th>Court</th><th className="r">Appearances</th>
              <th className="r">Scored</th><th className="r">Success</th><th className="r">Δ baseline</th><th className="r">Last seen</th>
            </tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r[0]}>
                  <td className="num text-muted">{i + 1}</td>
                  <td><span className="inline-flex items-center gap-3"><Avatar name={r[1]} size={30} /><Link className="link font-medium" href={`/high-courts/advocate/?id=${r[0]}`}>{r[1]}</Link></span></td>
                  <td className="text-sm text-muted">{courts[r[2]]?.name ?? r[2]}</td>
                  <td className="r num">{r[3]}</td>
                  <td className="r num">{r[4] + r[5] + r[6]}</td>
                  <td className="r num">{pct(r[8])}</td>
                  <td className={`r num font-semibold ${ptsClass(r[4] + r[5] + r[6] >= minRanked ? r[7] : null)}`}>{r[4] + r[5] + r[6] >= minRanked ? pts(r[7]) : "–"}</td>
                  <td className="r num text-muted">{r[9] ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="text-muted mt-4">No advocates match.</p>}
        </div>
      )}
    </div>
  );
}
