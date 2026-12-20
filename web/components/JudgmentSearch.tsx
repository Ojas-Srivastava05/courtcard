"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { asset } from "@/lib/links";
import { fmtDate, OUTCOME_LABEL } from "@/lib/fmt";

// [id, date, title, citation, outcome, area]
type Row = [string, string, string, string, string, string];
const PAGE = 50;

export default function JudgmentSearch({ areas, years }: { areas: string[]; years: [number, number] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [outcome, setOutcome] = useState("");
  const [from, setFrom] = useState(years[0]);
  const [to, setTo] = useState(years[1]);
  const [page, setPage] = useState(0);
  useEffect(() => { fetch(asset("/data/cases.json")).then((r) => r.json()).then(setRows); }, []);
  useEffect(() => setPage(0), [q, area, outcome, from, to]);

  const hits = useMemo(() => {
    if (!rows) return [];
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      const y = Number(r[1].slice(0, 4));
      if (y < from || y > to || (area && r[5] !== area) || (outcome && r[4] !== outcome)) return false;
      const hay = (r[2] + " " + r[3]).toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [rows, q, area, outcome, from, to]);

  const yearOpts = [];
  for (let y = years[1]; y >= years[0]; y--) yearOpts.push(y);
  const sel = "border rule rounded-md px-3 py-2 text-sm bg-panel";
  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Party name or citation, e.g. Kesavananda, 2024 INSC"
          className={`${sel} w-full md:w-96`} aria-label="Search judgments" />
        <select className={sel} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Subject area">
          <option value="">All subject areas</option>{areas.map((a) => <option key={a}>{a}</option>)}
        </select>
        <select className={sel} value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Outcome">
          <option value="">Any outcome</option>{Object.entries(OUTCOME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="text-sm text-muted">From</span>
        <select className={sel} value={from} onChange={(e) => setFrom(Number(e.target.value))} aria-label="From year">{yearOpts.map((y) => <option key={y}>{y}</option>)}</select>
        <span className="text-sm text-muted">to</span>
        <select className={sel} value={to} onChange={(e) => setTo(Number(e.target.value))} aria-label="To year">{yearOpts.map((y) => <option key={y}>{y}</option>)}</select>
      </div>
      {!rows ? <p className="text-muted">Loading the judgment index…</p> : (
        <>
          <p className="text-sm text-muted mb-3">{hits.length.toLocaleString("en-IN")} judgments</p>
          <ul className="card divide-y divide-line">
            {hits.slice(page * PAGE, (page + 1) * PAGE).map((r) => (
              <li key={r[0]} className="px-4 py-3">
                <Link className="link font-medium" href={`/judgment/?id=${r[0]}`}>{r[2]}</Link>
                <div className="text-xs text-muted mt-1">{fmtDate(r[1])} · {r[3]} · {r[5]} · {OUTCOME_LABEL[r[4]] ?? r[4]}</div>
              </li>
            ))}
          </ul>
          {hits.length > PAGE && (
            <div className="flex gap-3 items-center mt-4 text-sm">
              <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="text-muted">Page {page + 1} of {Math.ceil(hits.length / PAGE)}</span>
              <button className="btn" disabled={(page + 1) * PAGE >= hits.length} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
