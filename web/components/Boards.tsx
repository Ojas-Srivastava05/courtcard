"use client";

import Link from "next/link";
import Avatar from "@/components/Avatar";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { decode, inRange, type RankRow, type YearCells } from "@/lib/rank";
import { asset } from "@/lib/links";
import { pct, pts, ptsClass } from "@/lib/fmt";
import { profileHref } from "@/lib/links";

type Sort = "wae" | "apps" | "wins" | "win";

let cache: RankRow[] | null = null;
let yearCache: YearCells | null = null;

export default function Boards({ initial, initialCount, areas, minDefault, minArea, years, shrinkK }: {
  initial: RankRow[]; initialCount: number; areas: string[]; minDefault: number; minArea: number; years: [number, number]; shrinkK: number;
}) {
  const sp = useSearchParams();
  const [all, setAll] = useState<RankRow[] | null>(cache);
  useEffect(() => {
    if (all) return;
    const go = () => fetch(asset("/data/rank.json")).then((r) => r.json()).then((d) => { cache = decode(d); setAll(cache); });
    const w = window as Window & { requestIdleCallback?: (f: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go); else setTimeout(go, 300);
  }, [all]);
  const rows = all ?? initial;
  const [area, setArea] = useState(sp.get("area") ?? "");
  const [sort, setSort] = useState<Sort>((sp.get("sort") as Sort) ?? "wae");
  const [senior, setSenior] = useState(sp.get("senior") === "1");
  const [hideGovt, setHideGovt] = useState(false);
  const [active, setActive] = useState(false);
  const [arguedOnly, setArguedOnly] = useState(sp.get("argued") === "1");
  const [min, setMin] = useState(minDefault);
  const [limit, setLimit] = useState(100);
  const maxYear = useMemo(() => Math.max(...rows.map((r) => r.last)), [rows]);
  const [range, setRange] = useState<[number, number]>(() => {
    const y = (k: string, d: number) => { const v = Number(sp.get(k)); return v >= years[0] && v <= years[1] ? v : d; };
    const a = y("from", years[0]), b = y("to", years[1]);
    return a <= b ? [a, b] : [b, a];
  });
  const [from, to] = range;
  const ranged = from !== years[0] || to !== years[1];
  const [cells, setCells] = useState<YearCells | null>(yearCache);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ranged || cells || failed) return;
    fetch(asset("/data/rank-years.json")).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: YearCells) => { yearCache = d; setCells(d); }).catch(() => setFailed(true));
  }, [ranged, cells, failed]);
  // keep the address in step, so a chosen range can be shared or bookmarked
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const put = (k: string, v: string) => { if (v) q.set(k, v); else q.delete(k); };
    put("from", ranged ? String(from) : ""); put("to", ranged ? String(to) : "");
    put("sort", sort === "wae" ? "" : sort); put("area", area);
    const s = q.toString();
    if (s !== window.location.search.slice(1)) window.history.replaceState(null, "", window.location.pathname + (s ? `?${s}` : ""));
  }, [ranged, from, to, sort, area]);
  const isDefault = !ranged && !area && sort === "wae" && !senior && !hideGovt && !active && !arguedOnly && min === minDefault;
  const waiting = (!all && !isDefault) || (ranged && !cells && !failed);

  const view = useMemo(() => {
    const out = rows
      .filter((r) => (!senior || r.senior) && (!hideGovt || !r.govt) && (!active || r.last >= maxYear - 1))
      .map((r) => {
        if (ranged) {
          const x = cells && inRange(cells.rows[r.slug], from, to, area ? cells.areas.indexOf(area) : -1, arguedOnly, shrinkK);
          return x ? { ...r, apps: x.apps, _all: r.apps, _n: x.n, _wae: x.wae_shrunk, _w: x.w, _l: x.l, _p: x.p } : null;
        }
        if (arguedOnly) return { ...r, _all: r.apps, _n: r.arg.n, _wae: r.arg.wae_shrunk, _w: r.arg.w, _l: r.arg.l, _p: r.arg.p };
        if (!area) return { ...r, _all: r.apps, _n: r.n, _wae: r.wae_shrunk, _w: r.w, _l: r.l, _p: r.p };
        const a = r.areas[area];
        return a ? { ...r, _all: r.apps, _n: a.n, _wae: a.wae_shrunk, _w: a.w, _l: a.l, _p: a.p } : null;
      })
      .filter((r): r is NonNullable<typeof r> => !!r && (sort === "apps" || r._n >= (area ? Math.min(min, minArea) : min)));
    const key: Record<Sort, (r: (typeof out)[number]) => number> = {
      wae: (r) => r._wae ?? -1,
      apps: (r) => r.apps,
      wins: (r) => r._w,
      win: (r) => (r._n ? (r._w + r._p / 2) / r._n : 0),
    };
    return out.sort((a, b) => key[sort](b) - key[sort](a));
  }, [rows, area, sort, senior, hideGovt, active, arguedOnly, min, minArea, maxYear, ranged, from, to, cells, shrinkK]);

  const yearList = Array.from({ length: years[1] - years[0] + 1 }, (_, i) => years[1] - i);

  return (
    <div className="mt-8">
      <div className="card p-4 flex flex-wrap gap-x-6 gap-y-3 items-end text-sm">
        <label className="grid gap-1"><span className="eyebrow">Subject area</span>
          <select value={area} disabled={arguedOnly} onChange={(e) => setArea(e.target.value)} className="h-9 px-2 w-full sm:w-auto sm:min-w-48 disabled:opacity-50">
            <option value="">All subject areas</option>
            {areas.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label className="grid gap-1"><span className="eyebrow">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 px-2">
            <option value="wae">Relative to baseline</option>
            <option value="apps">Appearances</option>
            <option value="wins">Favourable outcomes</option>
            <option value="win">Unadjusted success rate</option>
          </select>
        </label>
        <label className="grid gap-1"><span className="eyebrow">Min. scored outcomes</span>
          <input type="number" min={1} value={min} onChange={(e) => setMin(Math.max(1, Number(e.target.value)))} className="h-9 px-2 w-24" />
        </label>
        <fieldset className="grid gap-1"><legend className="eyebrow mb-1">Years of judgments</legend>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="From year" value={from} onChange={(e) => { const y = Number(e.target.value); setRange([y, Math.max(y, to)]); }} className="h-9 px-2">
              {yearList.map((y) => <option key={y}>{y}</option>)}
            </select>
            <span className="text-muted">to</span>
            <select aria-label="To year" value={to} onChange={(e) => { const y = Number(e.target.value); setRange([Math.min(y, from), y]); }} className="h-9 px-2">
              {yearList.map((y) => <option key={y}>{y}</option>)}
            </select>
            {([["All years", years[0]], ["Last 5 years", years[1] - 4], ["Last 10 years", years[1] - 9], ["Last 20 years", years[1] - 19]] as const).map(([label, y]) => (
              <button key={label} type="button" className="chip" aria-pressed={from === y && to === years[1]} onClick={() => setRange([y, years[1]])}>{label}</button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Toggle on={senior} set={setSenior} label="Senior Advocates only" />
          <Toggle on={hideGovt} set={setHideGovt} label="Exclude government counsel" />
          <Toggle on={active} set={setActive} label={`Active since ${maxYear - 1}`} />
          <Toggle on={arguedOnly} set={(v) => { setArguedOnly(v); if (v) setArea(""); }} label="Only judgments where named as arguing" />
        </div>
        <span className="ml-auto text-muted self-center num">{waiting ? "Loading…" : `${(all ? view.length : initialCount).toLocaleString("en-IN")} advocates`}</span>
      </div>
      {ranged && !failed && (
        <p className="text-ink-2 text-sm mt-3 max-w-[80ch]">
          Every figure counts only judgments from {from === to ? from : `${from} to ${to}`}. The baseline is the usual result over the whole record. Period shows each advocate&apos;s first and last year on record.
        </p>
      )}
      {ranged && failed && (
        <p className="text-sm mt-3" role="alert">The figures by year did not load. <button type="button" className="link" onClick={() => setFailed(false)}>Try again</button></p>
      )}
      {sort === "win" && (
        <p className="text-mid text-xs mt-3">The unadjusted success rate mainly reflects the side an advocate usually represents. Interpret with care.</p>
      )}
      <div className={`card scroll-x mt-4 transition-opacity ${waiting ? "opacity-50" : ""}`}>
        <table className="data">
          <thead>
            <tr>
              <th className="w-10">#</th><th>Advocate</th><th className="r">Appearances</th><th className="r">Scored</th>
              <th className="r">Fav.</th><th className="r">Unfav.</th><th className="r">Partly</th>
              <th className="r">Success</th><th className="r">Δ baseline</th><th>Period</th>
            </tr>
          </thead>
          <tbody>
            {view.slice(0, limit).map((r, i) => (
              <tr key={r.slug}>
                <td className="num text-muted">{i + 1}</td>
                <td>
                  <span className="inline-flex items-center gap-3 align-middle mr-1"><Avatar name={r.name} photo={r.photo} size={30} />
                  <Link className="link font-medium" href={profileHref(r.slug, r._all)}>{r.name}</Link></span>
                  <span className="inline-flex gap-1.5 ml-2 align-middle">
                    {r.senior && <span className="badge badge-accent">Senior Advocate</span>}
                    {r.govt && <span className="badge">Government counsel</span>}
                    {r.common && <span className="badge badge-warn" title="Common name: may combine several advocates">Common name</span>}
                  </span>
                </td>
                <td className="r num">{r.apps}</td>
                <td className="r num">{r._n}</td>
                <td className="r num text-pos">{r._w}</td>
                <td className="r num text-neg">{r._l}</td>
                <td className="r num text-mid">{r._p}</td>
                <td className="r num">{pct(r._n ? (r._w + r._p / 2) / r._n : null)}</td>
                <td className={`r num font-semibold ${ptsClass(r._wae)}`}>{pts(r._wae)}</td>
                <td className="num text-muted whitespace-nowrap">{r.first === r.last ? r.first : `${r.first}–${r.last}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(all ? view.length : initialCount) > limit && (
        <button onClick={() => setLimit((l) => l + 200)} disabled={!all} className="btn mt-4 disabled:opacity-50">{all ? "Show more" : "Loading the full list…"}</button>
      )}
      {all && !waiting && !failed && view.length === 0 && <p className="text-muted mt-6">No advocates meet these filters. Try a lower minimum or a wider range of years.</p>}
    </div>
  );
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 h-9 cursor-pointer select-none text-ink-2">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="accent-[var(--accent)] w-4 h-4" />
      <span>{label}</span>
    </label>
  );
}
