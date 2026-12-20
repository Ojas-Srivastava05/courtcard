"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import Link from "next/link";
import { profileHref, asset } from "@/lib/links";

type Row = [string, string, number, string?];

let cache: Row[] | null = null;

export default function Search({ placeholder = "Find an advocate…", autoFocus = false, onPick, id, big = false }: {
  placeholder?: string; autoFocus?: boolean; onPick?: (slug: string, name: string) => void; id?: string; big?: boolean;
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(cache);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (rows || !open) return;
    fetch(asset("/data/search.json")).then((r) => r.json()).then((d: Row[]) => { cache = d; setRows(d); });
  }, [open, rows]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const hits = useMemo(() => {
    if (!rows || q.trim().length < 2) return [];
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows
      .filter(([, n]) => { const l = n.toLowerCase(); return terms.every((t) => l.includes(t)); })
      .slice(0, 8);
  }, [rows, q]);

  const pick = (r: Row) => {
    setOpen(false);
    setQ(onPick ? r[1] : "");
    if (onPick) onPick(r[0], r[1]);
    else router.push(profileHref(r[0], r[2]));
  };

  return (
    <div ref={box} className="relative">
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter" && hits[hi]) pick(hits[hi]);
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder={placeholder}
        id={id}
        aria-label={id ? undefined : "Search advocates"}
        role="combobox"
        aria-controls={listId}
        aria-expanded={open && hits.length > 0}
        aria-autocomplete="list"
        type="search"
        className={`w-full px-3 ${big ? "h-11 text-[15px]" : "h-9 text-sm"}`}
      />
      {open && hits.length > 0 && (
        <ul id={listId} className="absolute z-30 mt-1 w-full card shadow-xl py-1 max-h-80 overflow-auto">
          {hits.map((r, i) => (
            <li key={r[0]}>
              <button
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(r)}
                className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-3 ${i === hi ? "bg-panel-2 text-accent" : ""}`}
              >
                <span className="inline-flex items-center gap-2.5"><Avatar name={r[1]} photo={r[3]} size={24} />{r[1]}</span>
                <span className="text-muted num">{r[2]} appearances</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && rows && q.trim().length >= 2 && hits.length === 0 && (
        <div className="absolute z-30 mt-1 w-full card px-3 py-2 text-sm text-muted">No Supreme Court advocate with two or more reported judgments matches. For High Court advocates, use the <Link className="link" href="/high-courts/">High Courts</Link> search.</div>
      )}
    </div>
  );
}
