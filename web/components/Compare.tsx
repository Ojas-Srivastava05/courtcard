"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { CaseRow, Profile, Rec } from "@/lib/data";
import Search from "@/components/Search";
import Avatar from "@/components/Avatar";
import { profileHref, asset, pdfUrl } from "@/lib/links";
import { fmtDate, pct, pts, ptsClass, RESULT_LABEL, SIDE_LABEL } from "@/lib/fmt";

function useProfile(slug: string | null) {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    if (!slug) { setP(null); return; }
    let live = true;
    fetch(asset(`/data/adv/${slug}.json`)).then((r) => (r.ok ? r.json() : null)).then((d) => live && setP(d));
    return () => { live = false; };
  }, [slug]);
  return p;
}

const sideRec = (p: Profile, pet: boolean): Rec | undefined =>
  pet ? p.by_side["Appellant / Petitioner"] ?? p.by_side["Appellant / petitioner"] : p.by_side["Respondent"];

export default function Compare() {
  const sp = useSearchParams();
  const router = useRouter();
  const A = useProfile(sp.get("a"));
  const B = useProfile(sp.get("b"));

  const set = (k: "a" | "b", slug: string) => {
    const q = new URLSearchParams(sp.toString());
    q.set(k, slug);
    router.replace(`/compare/?${q.toString()}`);
  };

  const opposed: { a: CaseRow; b: CaseRow }[] = [];
  if (A && B) {
    const bm = new Map(B.cases.map((c) => [c.id, c]));
    for (const c of A.cases) {
      const o = bm.get(c.id);
      if (o && o.side !== c.side && c.side !== "unk" && o.side !== "unk") opposed.push({ a: c, b: o });
    }
  }
  const aFav = opposed.filter((m) => m.a.r === "W").length;
  const bFav = opposed.filter((m) => m.b.r === "W").length;
  const part = opposed.filter((m) => m.a.r === "D").length;

  return (
    <div className="mt-8">
      <div className="grid md:grid-cols-2 gap-5">
        <Picker label="First advocate" p={A} onPick={(s) => set("a", s)} />
        <Picker label="Second advocate" p={B} onPick={(s) => set("b", s)} />
      </div>

      {A && B && (
        <>
          <div className="card mt-6 overflow-x-auto">
            <table className="data">
              <thead>
                <tr><th className="w-1/3">Measure</th><th className="r">{A.name}</th><th className="r">{B.name}</th></tr>
              </thead>
              <tbody>
                {rows(A, B).map(([label, x, y, cx, cy]) => (
                  <tr key={label}>
                    <td className="text-ink-2">{label}</td>
                    <td className={`r num font-medium ${cx ?? ""}`}>{x}</td>
                    <td className={`r num font-medium ${cy ?? ""}`}>{y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-10">
            <h2 className="serif text-2xl font-semibold">Judgments with the two on opposing sides</h2>
            {opposed.length === 0 ? (
              <p className="text-sm text-muted mt-2">No reported judgment lists them for opposing parties.</p>
            ) : (
              <>
                <p className="text-sm text-ink-2 mt-2">
                  {opposed.length} judgment{opposed.length > 1 ? "s" : ""}: favourable to {A.name}&rsquo;s client in {aFav}, to {B.name}&rsquo;s client in {bFav}
                  {part ? `, partly allowed in ${part}` : ""}.
                </p>
                <div className="card overflow-x-auto mt-4">
                  <table className="data">
                    <thead><tr><th>Date</th><th>Case</th><th>{A.name}</th><th>{B.name}</th></tr></thead>
                    <tbody>
                      {opposed.map(({ a: x, b: y }) => (
                        <tr key={x.id}>
                          <td className="num text-muted whitespace-nowrap">{fmtDate(x.d)}</td>
                          <td className="min-w-72"><a className="link font-medium" href={pdfUrl(x.id)} target="_blank" rel="noopener noreferrer">{x.t}</a><div className="text-xs text-muted mt-1">{x.cite}</div></td>
                          <td><span className={`res res-${x.r}`}>{RESULT_LABEL[x.r]}</span><div className="text-xs text-muted mt-1">{SIDE_LABEL[x.side]} · {x.role}</div></td>
                          <td><span className={`res res-${y.r}`}>{RESULT_LABEL[y.r]}</span><div className="text-xs text-muted mt-1">{SIDE_LABEL[y.side]} · {y.role}</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function rows(A: Profile, B: Profile): [string, string, string, string?, string?][] {
  const ra = A.record, rb = B.record;
  const sr = (r?: Rec) => (r ? `${r.w} / ${r.l} / ${r.p}` : "0 / 0 / 0");
  return [
    ["Appearances", String(ra.apps), String(rb.apps)],
    ["Scored outcomes", String(ra.dec), String(rb.dec)],
    ["Favourable / unfavourable / partly", sr(ra), sr(rb)],
    ["Success rate", pct(ra.win), pct(rb.win)],
    ["Baseline", pct(ra.exp), pct(rb.exp)],
    ["Relative to baseline (adjusted pts)", pts(ra.wae_shrunk), pts(rb.wae_shrunk), ptsClass(ra.wae_shrunk), ptsClass(rb.wae_shrunk)],
    ["For appellants / petitioners", sr(sideRec(A, true)), sr(sideRec(B, true))],
    ["For respondents", sr(sideRec(A, false)), sr(sideRec(B, false))],
    ["Principal subject area", Object.keys(A.by_area)[0] ?? "–", Object.keys(B.by_area)[0] ?? "–"],
    ["Period", `${A.first_year}–${A.last_year}`, `${B.first_year}–${B.last_year}`],
  ];
}

function Picker({ label, p, onPick }: { label: string; p: Profile | null; onPick: (s: string) => void }) {
  return (
    <div className="card p-5">
      <div className="eyebrow mb-2">{label}</div>
      <Search placeholder="Search by name" onPick={(s) => onPick(s)} />
      {p && (
        <div className="mt-4 flex items-baseline justify-between gap-4">
          <span className="inline-flex items-center gap-3"><Avatar name={p.name} photo={p.person?.photo} size={48} />
          <Link href={profileHref(p.slug, p.record.apps)} className="serif text-2xl font-semibold link">{p.name}</Link></span>
          <span className="text-sm text-muted num whitespace-nowrap">{p.record.apps} appearances</span>
        </div>
      )}
    </div>
  );
}
