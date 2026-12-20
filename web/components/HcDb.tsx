"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { rpc } from "@/lib/db";
import { pct } from "@/lib/fmt";
import Avatar from "@/components/Avatar";

type Row = { slug: string; name: string; court: string; apps: number; w: number; l: number; p: number; first_year: number; last_year: number };
type Court = { code: string; name: string; slug: string; cases: number; advocates: number; from: number | null; to: number | null };

/** "High Court for State of Telangana" / "PATNA HIGH COURT" -> "Telangana" / "Patna" */
export function courtShort(n: string) {
  let s = n.trim().replace(/^(the\s+)?high\s+court\s+(of|for)\s+(the\s+)?(state\s+of\s+)?/i, "").replace(/\s+high\s+court\b.*$/i, "").split(" at ")[0].trim();
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, "and");
  return s;
}

export default function HcDb({ courts }: { courts: Court[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState(false);
  const [court, setCourt] = useState("");
  const [q, setQ] = useState("");
  const name = Object.fromEntries(courts.map((c) => [c.code, courtShort(c.name)]));
  const live = courts.filter((c) => c.cases > 0).sort((a, b) => name[a.code].localeCompare(name[b.code]));

  // Search runs in the database (a few kilobytes per query) instead of downloading every name.
  useEffect(() => {
    let stop = false;
    const t = setTimeout(() => {
      rpc<Row[]>("hc_search", { p_q: q.trim(), p_court: court || null, p_limit: 50 })
        .then((d) => { if (!stop) { setRows(d); setErr(false); } })
        .catch(() => { if (!stop) setErr(true); });
    }, q ? 250 : 0);
    return () => { stop = true; clearTimeout(t); };
  }, [q, court]);

  return (
    <div className="grid lg:grid-cols-[15rem_1fr] gap-8 items-start">
      <nav aria-label="High Courts" className="card text-sm lg:sticky lg:top-20">
        <div className="px-4 py-2.5 border-b rule text-muted text-[13px]">Filter by court</div>
        <ul className="max-h-[22rem] lg:max-h-[70vh] overflow-y-auto py-1">
          <li><CourtBtn on={!court} onClick={() => setCourt("")} label="All High Courts" n={live.reduce((s, c) => s + c.cases, 0)} /></li>
          {live.map((c) => (
            <li key={c.code}><CourtBtn on={court === c.code} onClick={() => setCourt(court === c.code ? "" : c.code)} label={name[c.code]} n={c.cases}
              title={`${c.cases.toLocaleString("en-IN")} cases, ${c.advocates.toLocaleString("en-IN")} advocates, ${c.from === c.to ? c.from : `${c.from}–${c.to}`}`} /></li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={court ? `Search advocates in ${name[court]}` : "Search an advocate in any High Court"}
          className="border rule px-3 h-10 text-sm w-full sm:w-96 bg-panel" aria-label="Search High Court advocates" />
        <p className="text-sm text-muted mt-3 mb-3" aria-live="polite">
          {err ? "The case database did not respond. Try again in a moment." : !rows ? "Loading…" : q ? `${rows.length === 50 ? "First 50" : rows.length} matches, most cases first` : `Most cases${court ? ` in ${name[court]}` : ""}`}
        </p>
        {rows && rows.length > 0 && (
          <div className="card scroll-x">
            <table className="data">
              <thead><tr><th>Advocate</th>{!court && <th>Court</th>}<th className="r">Cases</th><th className="r" title="Favourable / unfavourable / partly">Outcomes</th><th className="r">Success</th><th className="r">Years</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const s = r.w + r.l + r.p;
                  return (
                    <tr key={r.slug}>
                      <td><span className="inline-flex items-center gap-2.5"><Avatar name={r.name} size={28} /><Link className="link font-medium" href={`/high-courts/counsel/?id=${r.slug}`}>{r.name}</Link></span></td>
                      {!court && <td className="text-muted whitespace-nowrap">{name[r.court]}</td>}
                      <td className="r num">{r.apps.toLocaleString("en-IN")}</td>
                      <td className="r num whitespace-nowrap"><span className="text-pos">{r.w}</span> / <span className="text-neg">{r.l}</span> / <span className="text-mid">{r.p}</span></td>
                      <td className="r num">{s >= 5 ? pct((r.w + r.p / 2) / s) : "–"}</td>
                      <td className="r num text-muted whitespace-nowrap">{r.first_year === r.last_year ? r.first_year : `${r.first_year}–${r.last_year}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows && rows.length === 0 && <p className="text-sm text-muted">No advocate with that name{court ? ` in ${name[court]}` : ""}. Try a surname only.</p>}
      </div>
    </div>
  );
}

function CourtBtn({ on, onClick, label, n, title }: { on: boolean; onClick: () => void; label: string; n: number; title?: string }) {
  return (
    <button onClick={onClick} title={title} aria-pressed={on}
      className={`w-full flex justify-between gap-3 px-4 py-1.5 text-left hover:bg-panel-2 ${on ? "text-accent font-medium bg-[var(--accent-wash)]" : "text-ink-2"}`}>
      <span className="truncate">{label}</span><span className="num text-muted text-[13px]">{n.toLocaleString("en-IN")}</span>
    </button>
  );
}
