"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BASE } from "@/lib/links";

/** Lists are published by .github/workflows/causelists.yml on the branch "causelists" and read from there, so new
 *  lists appear without a site rebuild. The site's own copy (if the nightly build includes one) is the fallback. */
const SOURCES = [
  "https://raw.githubusercontent.com/Ojas-Srivastava05/courtcard/causelists",
  `${BASE}/data/causelists`,
];

type Adv = [string] | [string, string];
type Row = { b: number; n: string; c: string; s?: string; x?: string[]; p?: string; pa?: Adv[]; ra?: Adv[]; cnr?: string };
type List = { court: string; name: string; date: string; fetched: string; source: string; files: string[]; benches: { court: string; judges: string[] }[]; items: Row[] };
type Index = { generated: string; courts: { id: string; name: string; source: string; note: string; dates: { date: string; items: number; fetched: string }[] }[] };

async function getJson<T>(path: string): Promise<T> {
  let last: unknown;
  for (const s of SOURCES) {
    try {
      const r = await fetch(`${s}/${path}`, { cache: "no-cache" });
      if (r.ok) return (await r.json()) as T;
      last = new Error(String(r.status));
    } catch (e) { last = e; }
  }
  throw last;
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Case numbers compare on type letters + number + year, so "W.P.(C) 123/2024" finds "WP(C)/0123/2024". */
function caseKey(s: string) {
  const m = s.toUpperCase().match(/([A-Z][A-Z.()& -]*?)\s*[\/ ]\s*0*(\d+)\s*\/\s*(\d{4})/);
  return m ? `${m[1].replace(/[^A-Z]/g, "")}/${m[2]}/${m[3]}` : null;
}
const ISTtoday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const fmtDay = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function CauseLists() {
  const q = useSearchParams();
  const router = useRouter();
  const [idx, setIdx] = useState<Index | null | "error">(null);
  const [got, setGot] = useState<{ key: string; list: List | "error" } | null>(null);
  const [text, setText] = useState(q.get("q") ?? "");

  useEffect(() => { getJson<Index>("index.json").then(setIdx).catch(() => setIdx("error")); }, []);

  const courts = idx && idx !== "error" ? idx.courts.filter((c) => c.dates.length) : [];
  const court = courts.find((c) => c.id === q.get("court")) ?? courts[0];
  const dates = court ? court.dates.map((d) => d.date) : [];
  const today = ISTtoday();
  const date = dates.includes(q.get("date") ?? "") ? q.get("date")! : (dates.find((d) => d >= today) ?? dates[dates.length - 1]);

  const key = court && date ? `${court.id}/${date}.json` : "";
  useEffect(() => {
    if (!key) return;
    getJson<List>(key).then((l) => setGot({ key, list: l })).catch(() => setGot({ key, list: "error" }));
  }, [key]);
  const list = got && got.key === key ? got.list : null;

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(q.toString());
    if (v) p.set(k, v); else p.delete(k);
    if (k === "court") p.delete("date");
    router.replace(`?${p.toString()}`, { scroll: false });
  };

  const hits = useMemo(() => {
    if (!list || list === "error") return [];
    const t = text.trim();
    if (!t) return list.items;
    const ck = caseKey(t);
    const nt = norm(t);
    return list.items.filter((r) => {
      if (ck && [r.c, ...(r.x ?? [])].some((c) => caseKey(c) === ck)) return true;
      if (nt.length < 3) return false;
      if ([r.c, ...(r.x ?? [])].some((c) => norm(c).includes(nt))) return true;
      return [...(r.pa ?? []), ...(r.ra ?? [])].some((a) => norm(a[0]).includes(nt)) || norm(r.p ?? "").includes(nt);
    });
  }, [list, text]);

  if (idx === null) return <div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (idx === "error" || !court) return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-12">
      <h2 className="serif text-2xl font-semibold">No lists are available right now</h2>
      <p className="text-ink-2 mt-3 max-w-[60ch]">Lists are collected early each morning and in the evening. Please check the court&rsquo;s own website meanwhile.</p>
    </div>
  );

  const byBench = new Map<number, Row[]>();
  for (const r of hits) byBench.set(r.b, [...(byBench.get(r.b) ?? []), r]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-8">
      <form className="card p-4 sm:p-5 grid gap-4 sm:grid-cols-[1.3fr_1fr_2fr] items-end" onSubmit={(e) => { e.preventDefault(); set("q", text.trim()); }}>
        <label className="grid gap-1.5 text-sm">
          <span className="eyebrow">Court</span>
          <select className="px-3 py-2" value={court.id} onChange={(e) => set("court", e.target.value)}>
            {courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="eyebrow">Date</span>
          <select className="px-3 py-2" value={date} onChange={(e) => set("date", e.target.value)}>
            {dates.map((d) => <option key={d} value={d}>{fmtDay(d)}{d === today ? " (today)" : ""}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="eyebrow">Case number, advocate or party</span>
          <span className="flex gap-2">
            <input className="px-3 py-2 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. WP(C)/6379/2026 or a name" inputMode="search" />
            <button className="btn btn-primary" type="submit">Search</button>
          </span>
        </label>
      </form>

      <p className="text-xs text-muted mt-3">
        Source: <a className="link" href={court.source} rel="noopener noreferrer" target="_blank">{court.name}, published cause list</a>
        {list && list !== "error" && <> &middot; copied {list.fetched.replace("T", " ").replace(/\+05:30$/, "")} IST &middot; {list.items.length.toLocaleString("en-IN")} items</>}
        {" "}&middot; {court.note}
      </p>

      {list === null && <div className="text-muted py-12">Loading the list…</div>}
      {list === "error" && <div className="text-ink-2 py-12">This list could not be loaded. Please try again, or open the court&rsquo;s own list above.</div>}
      {list && list !== "error" && (
        hits.length === 0 ? (
          <div className="py-12">
            <p className="text-ink-2">Nothing in this list matches &ldquo;{text}&rdquo;.</p>
            <p className="text-sm text-muted mt-2 max-w-[60ch]">Try another date, or the number in the form the court prints it (type/number/year). Advocates appear as the list prints them, often with initials only.</p>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {[...byBench.entries()].map(([b, rows]) => {
              const bench = list.benches[b];
              return (
                <section key={b}>
                  <h2 className="serif text-lg font-semibold">{bench?.court || "Bench"}</h2>
                  {bench?.judges.length ? <p className="text-sm text-ink-2">{bench.judges.join(" · ")}</p> : null}
                  <div className="card scroll-x mt-3">
                    <table className="data">
                      <thead><tr><th className="w-12">Item</th><th>Case</th><th>Parties</th><th>Petitioner&rsquo;s advocates</th><th>Respondent&rsquo;s advocates</th></tr></thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={`${r.n}-${i}`}>
                            <td className="num text-muted">{r.n}</td>
                            <td className="min-w-[9rem]">
                              {r.cnr ? <Link className="link font-medium" href={`/high-courts/case/?cnr=${r.cnr}`}>{r.c}</Link> : <span className="font-medium">{r.c}</span>}
                              {r.x?.length ? <div className="text-xs text-muted mt-0.5">with {r.x.join(", ")}</div> : null}
                              {r.s && <div className="mt-1"><span className="badge">{r.s}</span></div>}
                            </td>
                            <td className="min-w-[12rem]">{r.p}</td>
                            <td className="min-w-[10rem]"><Advs a={r.pa} /></td>
                            <td className="min-w-[10rem]"><Advs a={r.ra} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>
        )
      )}

      <p className="text-xs text-muted mt-10 max-w-[75ch] leading-relaxed">
        Entries are copied as printed; only the bench, item number, case number, parties and advocates are kept. A name is linked to a
        Courtcard profile only when exactly one advocate of that High Court has the same name, which does not prove it is the same person.
        Lists from the last seven days are kept. Covered so far: {courts.map((c) => c.name).join(", ")}; other courts are not included
        because their lists are behind a captcha or login, or their website terms do not allow reuse (see the coverage notes on GitHub).
      </p>
    </div>
  );
}

function Advs({ a }: { a?: Adv[] }) {
  if (!a?.length) return <span className="text-muted">–</span>;
  return (
    <ul className="space-y-0.5">
      {a.map((x, i) => <li key={i}>{x[1] ? <Link className="link" href={`/high-courts/counsel/?id=${x[1]}`}>{x[0]}</Link> : x[0]}</li>)}
    </ul>
  );
}
