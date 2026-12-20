"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { asset, pdfUrl } from "@/lib/links";
import { fmtDate, OUTCOME_LABEL } from "@/lib/fmt";
import Avatar from "@/components/Avatar";

type Counsel = [string | null, string, "pet" | "res" | "unk", number, string, number];
type J = { d: string; t: string; pet: string; res: string; cite: string; nc: string; judge: string; disp: string; o: string; area: string; juris: string; c: Counsel[] };

export default function JudgmentView() {
  const id = useSearchParams().get("id") ?? "";
  const [j, setJ] = useState<J | null | "missing">(null);
  useEffect(() => {
    if (!/^\d{4}_[\w-]+$/.test(id)) { setJ("missing"); return; }
    fetch(asset(`/data/j/${id.slice(0, 4)}.json`)).then((r) => (r.ok ? r.json() : {})).then((all: Record<string, J>) => {
      const x = all[id];
      setJ(x ?? "missing");
      if (x) document.title = `${x.t} | Courtcard`;
    });
  }, [id]);
  if (j === null) return <div className="max-w-5xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (j === "missing") return <div className="max-w-5xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">Judgment not found</h1><Link className="link" href="/judgments/">Search judgments</Link></div>;

  const side = (s: string) => j.c.filter((c) => c[2] === s);
  const Col = ({ title, party, rows }: { title: string; party: string; rows: Counsel[] }) => (
    <div className="card p-5">
      <div className="eyebrow">{title}</div>
      <p className="text-sm text-ink-2 mt-1 mb-4">{party || "–"}</p>
      {rows.length === 0 ? <p className="text-sm text-muted">No counsel recorded.</p> : (
        <ul className="space-y-3">
          {rows.map((c, i) => (
            <li key={i} className="flex items-center gap-3">
              <Avatar name={c[1]} size={34} />
              <div>
                {c[0] ? <Link className="link font-medium" href={`/advocate/?id=${c[0]}`}>{c[1]}</Link> : <span className="font-medium">{c[1]}</span>}
                <div className="text-xs text-muted">
                  {[c[4], c[3] ? "Senior Advocate" : "", c[5] ? "named as arguing" : ""].filter(Boolean).join(" · ") || "Advocate"}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-5 py-10">
      <nav className="text-xs text-muted mb-6"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/judgments/" className="hover:text-ink">Judgments</Link></nav>
      <div className="eyebrow">{fmtDate(j.d)} · {j.juris} · {j.area}</div>
      <h1 className="serif text-3xl md:text-4xl font-semibold mt-2">{j.t}</h1>
      <div className="flex flex-wrap gap-2 mt-4">
        <span className="badge badge-accent">{OUTCOME_LABEL[j.o] ?? j.o}</span>
        {j.disp && j.disp !== (OUTCOME_LABEL[j.o] ?? j.o) && <span className="badge">{j.disp}</span>}
        {j.cite && <span className="badge">{j.cite}</span>}
        {j.nc && j.nc !== j.cite && <span className="badge">{j.nc}</span>}
      </div>
      {j.judge && <p className="text-sm text-muted mt-4">Bench: {j.judge}</p>}
      <a className="btn mt-5 inline-block" href={pdfUrl(id)} target="_blank" rel="noopener noreferrer">Read the judgment (PDF)</a>

      <h2 className="serif text-2xl font-semibold mt-10 mb-4">Counsel</h2>
      <div className="grid md:grid-cols-2 gap-5">
        <Col title="For the appellants / petitioners" party={j.pet} rows={side("pet")} />
        <Col title="For the respondents" party={j.res} rows={side("res")} />
      </div>
      {side("unk").length > 0 && <div className="mt-5"><Col title="Side not stated in the report" party="" rows={side("unk")} /></div>}
      <p className="text-xs text-muted mt-8">
        Counsel are read automatically from the published report. Spotted a mistake?{" "}
        <a className="link" href="https://github.com/Ojas-Srivastava05/courtcard/issues/new?template=correction.yml" target="_blank" rel="noopener noreferrer">File a correction</a>.
      </p>
    </div>
  );
}
