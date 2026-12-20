"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { asset } from "@/lib/links";
import { pct } from "@/lib/fmt";
import Avatar from "@/components/Avatar";

// [slug, name, court, apps, w, l, p, first_year, last_year]
type Row = [string, string, string, number, number, number, number, number, number];
type Court = { code: string; name: string; slug: string; cases: number; advocates: number; from: number | null; to: number | null };

/** "High Court for State of Telangana" / "PATNA HIGH COURT" -> "Telangana" / "Patna" */
export function courtShort(n: string) {
  let s = n.trim().replace(/^(the\s+)?high\s+court\s+(of|for)\s+(the\s+)?(state\s+of\s+)?/i, "").replace(/\s+high\s+court\b.*$/i, "").split(" at ")[0].trim();
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, "and");
  return s;
}

export default function HcDb({ courts }: { courts: Court[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [court, setCourt] = useState("all");
  const [q, setQ] = useState("");
  useEffect(() => { fetch(asset("/data/hcdb/index.json")).then((r) => (r.ok ? r.json() : [])).then(setRows).catch(() => setRows([])); }, []);
  const name = Object.fromEntries(courts.map((c) => [c.code, courtShort(c.name)]));
  const shown = useMemo(() => {
    if (!rows) return [];
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => (court === "all" || r[2] === court) && terms.every((t) => r[1].toLowerCase().includes(t))).slice(0, 100);
  }, [rows, court, q]);
  const live = courts.filter((c) => c.cases > 0);
  return (
    <div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {live.map((c) => (
          <button key={c.code} onClick={() => setCourt(court === c.code ? "all" : c.code)}
            className={`card px-4 py-3 text-left transition hover:border-accent ${court === c.code ? "border-accent!" : ""}`}>
            <div className="eyebrow">{name[c.code]}</div>
            <div className="serif num text-xl font-semibold mt-0.5">{c.cases.toLocaleString("en-IN")}</div>
            <div className="text-xs text-muted">cases · {c.advocates.toLocaleString("en-IN")} advocates · {c.from === c.to ? c.from : `${c.from}–${c.to}`}</div>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search an advocate in any High Court"
          className="border rule rounded-md px-3 py-2 text-sm w-80 bg-panel" aria-label="Search High Court advocates" />
        {court !== "all" && <button className="badge badge-accent cursor-pointer" onClick={() => setCourt("all")}>{name[court]} ✕</button>}
      </div>
      {!rows ? <p className="text-muted text-sm">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Advocate</th><th>High Court</th><th className="r">Cases</th><th className="r">Outcomes</th><th className="r">Success</th><th className="r">Years</th></tr></thead>
            <tbody>
              {shown.map((r) => {
                const s = r[4] + r[5] + r[6];
                return (
                  <tr key={r[0]}>
                    <td><span className="inline-flex items-center gap-3"><Avatar name={r[1]} size={30} /><Link className="link font-medium" href={`/high-courts/counsel/?id=${r[0]}`}>{r[1]}</Link></span></td>
                    <td className="text-sm text-muted">{name[r[2]]}</td>
                    <td className="r num">{r[3]}</td>
                    <td className="r num whitespace-nowrap"><span className="text-pos">{r[4]}</span> / <span className="text-neg">{r[5]}</span> / <span className="text-mid">{r[6]}</span></td>
                    <td className="r num">{s >= 5 ? pct((r[4] + r[6] / 2) / s) : "–"}</td>
                    <td className="r num text-muted">{r[7] === r[8] ? r[7] : `${r[7]}–${r[8]}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="text-sm text-muted p-4">No advocate found.</p>}
        </div>
      )}
    </div>
  );
}
