"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { asset } from "@/lib/links";
import { fmtDate, OUTCOME_LABEL } from "@/lib/fmt";

// [id, date, title, citation, outcome, area]
export type JRow = [string, string, string, string, string, string];
type Row = JRow;
let cache: Row[] | null = null;
const PAGE = 50;

export default function JudgmentSearch({ areas, years, initial, total }: { areas: string[]; years: [number, number]; initial: Row[]; total: number }) {
  const [rows, setRows] = useState<Row[] | null>(cache);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [outcome, setOutcome] = useState("");
  const [from, setFrom] = useState(years[0]);
  const [to, setTo] = useState(years[1]);
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (rows) return;
    const go = () => fetch(asset("/data/cases.json")).then((r) => r.json()).then((d: Row[]) => { cache = d; setRows(d); });
    const w = window as Window & { requestIdleCallback?: (f: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go); else setTimeout(go, 300);
  }, [rows]);
  const filtered = !!(q.trim() || area || outcome || from !== years[0] || to !== years[1]);
  useEffect(() => setPage(0), [q, area, outcome, from, to]);

  const hits = useMemo(() => {
    if (!rows) return filtered ? [] : initial;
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
  const sel = "border rule px-3 h-10 text-sm bg-panel";
  const count = rows ? hits.length : filtered ? null : total;
  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Party name or citation, e.g. Kesavananda, 2024 INSC"
          className={`${sel} w-full md:w-96`} aria-label="Search judgments" type="search" />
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
      <p className="text-sm text-muted mb-3 num" aria-live="polite">{count === null ? "Loading the judgment index…" : `${count.toLocaleString("en-IN")} judgments`}</p>
      <ol className="card divide-y divide-[var(--line-2)]">
        {hits.slice(page * PAGE, (page + 1) * PAGE).map((r) => (
          <li key={r[0]} className="px-4 py-3 grid sm:grid-cols-[7.5rem_1fr_auto] gap-x-5 gap-y-1 items-baseline">
            <span className="num text-sm text-muted order-2 sm:order-none">{fmtDate(r[1])}</span>
            <span className="min-w-0">
              <Link className="link font-medium" href={`/judgment/?id=${r[0]}`}>{r[2]}</Link>
              <span className="block text-xs text-muted mt-0.5">{r[3]}{r[5] ? `, ${r[5]}` : ""}</span>
            </span>
            <span className="order-3 sm:order-none"><span className={`badge ${r[4] === "pet_win" ? "badge-accent" : r[4] === "partial" ? "badge-warn" : ""}`}>{OUTCOME_LABEL[r[4]] ?? r[4]}</span></span>
          </li>
        ))}
      </ol>
      {count !== null && count > PAGE && (
        <div className="flex gap-3 items-center mt-4 text-sm">
          <button className="btn disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-muted num">Page {page + 1} of {Math.ceil(count / PAGE).toLocaleString("en-IN")}</span>
          <button className="btn disabled:opacity-40" disabled={!rows || (page + 1) * PAGE >= count} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
