"use client";
import { asset, pdfUrl } from "@/lib/links";
import Link from "next/link";

import { useEffect, useMemo, useState } from "react";
import type { CaseRow } from "@/lib/data";
import { fmtDate, OUTCOME_LABEL, pct, RESULT_LABEL, SIDE_LABEL } from "@/lib/fmt";

/** Server renders the most recent judgments; the full list loads from /data/adv/<slug>.json on demand. */
export default function CaseLog({ slug, initial, total }: { slug: string; initial: CaseRow[]; total: number }) {
  const [area, setArea] = useState("");
  const [result, setResult] = useState("");
  const [side, setSide] = useState("");
  const [limit, setLimit] = useState(25);
  const [all, setAll] = useState<CaseRow[] | null>(total <= initial.length ? initial : null);
  const wantAll = limit > initial.length || !!(area || result || side);
  useEffect(() => {
    if (!wantAll || all) return;
    fetch(asset(`/data/adv/${slug}.json`)).then((r) => r.json()).then((d) => setAll(d.cases));
  }, [wantAll, all, slug]);
  const cases = all ?? initial;
  const areas = useMemo(() => [...new Set(cases.map((c) => c.area))].sort(), [cases]);
  const rows = cases.filter((c) => (!area || c.area === area) && (!result || c.r === result) && (!side || c.side === side));

  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-4 text-sm items-center">
        <select value={area} onChange={(e) => setArea(e.target.value)} className="h-9 px-2" aria-label="Subject area">
          <option value="">All subject areas</option>
          {areas.map((a) => <option key={a}>{a}</option>)}
        </select>
        <select value={side} onChange={(e) => setSide(e.target.value)} className="h-9 px-2" aria-label="Side">
          <option value="">Either side</option>
          <option value="pet">For appellant / petitioner</option>
          <option value="res">For respondent</option>
          <option value="unk">Side not stated</option>
        </select>
        <select value={result} onChange={(e) => setResult(e.target.value)} className="h-9 px-2" aria-label="Outcome">
          <option value="">All outcomes</option>
          <option value="W">Favourable</option>
          <option value="L">Unfavourable</option>
          <option value="D">Partly favourable</option>
          <option value="-">Not scored</option>
        </select>
        <span className="text-muted ml-auto">{all ? rows.length : total} judgments{wantAll && !all ? " · loading…" : ""}</span>
      </div>
      <div className="card overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th><th>Case</th><th>Appeared for</th><th>Role</th><th>Disposal</th><th>Outcome for client</th><th className="r">Baseline</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((c) => (
              <tr key={c.id + c.side}>
                <td className="whitespace-nowrap text-muted num">{fmtDate(c.d)}</td>
                <td className="min-w-80">
                  <Link href={`/judgment/?id=${c.id}`} className="link font-medium">{c.t}</Link>{" "}
                  <a href={pdfUrl(c.id)} target="_blank" rel="noopener noreferrer" className="text-xs text-muted hover:text-ink whitespace-nowrap">PDF ↗</a>
                  <div className="text-xs text-muted mt-1">
                    {[c.cite, c.nc, c.judge && `${c.judge}, J.`, c.area].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td className="whitespace-nowrap text-ink-2">
                  {SIDE_LABEL[c.side]}
                  {c.inferred && <div className="text-[11px] text-muted" title="Side not printed in the list of appearances; inferred from the judgment text">inferred from text</div>}
                </td>
                <td className="whitespace-nowrap text-ink-2">
                  {c.role}
                  {c.argued && <div><span className="badge badge-accent mt-1" title="Named in the judgment as making submissions">Argued</span></div>}
                </td>
                <td className="whitespace-nowrap text-ink-2" title={c.disp}>{OUTCOME_LABEL[c.o] ?? c.o}</td>
                <td><span className={`res res-${c.r}`}>{RESULT_LABEL[c.r]}</span></td>
                <td className="r num text-muted">{c.exp === null ? "–" : pct(c.exp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(all ? rows.length : total) > limit && (
        <button onClick={() => setLimit((l) => l + 100)} className="btn mt-4">
          Show more ({(all ? rows.length : total) - limit} remaining)
        </button>
      )}
    </div>
  );
}
