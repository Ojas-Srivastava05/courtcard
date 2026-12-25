"use client";
/** Case times and court standings, computed weekly by pipeline/hc_pace.py from the public High Court record. */
import { useEffect, useState } from "react";
import { asset } from "@/lib/links";

export type KindTime = {
  n: number;                              // decided cases counted
  q: number[];                            // days, from registration to final order, at 0%, 5%, ... 100% of cases
  no_show?: number;                       // closed because nobody appeared or the case was not pursued
  years?: [number, number, number][];     // year decided, middle time in days, cases
  types?: [string, number, number, number][];   // type code, cases, middle time, time by which 90% ended
};
export type PaceCourt = { code: string; name: string; slug: string; standings: Record<string, number>; time: Record<string, KindTime> };
export type PaceIndex = { record: string; since: number; min_time: number; min_result: number; timed_cases: number; courts: PaceCourt[] };

/** slug, name, cases, for petitioner, for respondent, scored, favourable %, result vs usual (points), timed cases, share of similar cases that took longer, first year, last year */
export type StandRow = [string, string, number, number, number, number, number, number, number, number, number, number];
export type Standings = { court: string; kind: string; eligible: number; rows: StandRow[] };

const cache = new Map<string, Promise<unknown>>();
function load<T>(file: string): Promise<T> {
  let p = cache.get(file);
  if (!p) {
    p = fetch(asset(`/data/pace/${file}`)).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.json(); });
    p.catch(() => cache.delete(file));
    cache.set(file, p);
  }
  return p as Promise<T>;
}

/** undefined while loading, null when it could not be loaded. */
export function usePace<T>(file: string | null): T | null | undefined {
  const [s, setS] = useState<{ file: string | null; v: T | null | undefined }>({ file: null, v: undefined });
  useEffect(() => {
    if (!file) return;
    let live = true;
    load<T>(file).then((v) => live && setS({ file, v })).catch(() => live && setS({ file, v: null }));
    return () => { live = false; };
  }, [file]);
  return s.file === file ? s.v : undefined;
}
export const usePaceIndex = () => usePace<PaceIndex>("index.json");

export const KIND_LABEL: Record<string, [string, string]> = {
  all: ["All kinds of case", "सभी तरह के केस"],
  bail: ["Bail or anticipatory bail", "ज़मानत या अग्रिम ज़मानत"],
  criminal: ["Criminal case or FIR", "आपराधिक केस या एफ़आईआर"],
  property: ["Property, land or tenancy", "संपत्ति, ज़मीन या किरायेदारी"],
  family: ["Divorce, custody or maintenance", "तलाक़, कस्टडी या भरण-पोषण"],
  service: ["Government job, pension or transfer", "सरकारी नौकरी, पेंशन या तबादला"],
  govt: ["Challenge to a government decision", "सरकारी फ़ैसले को चुनौती"],
  accident: ["Road accident compensation", "सड़क दुर्घटना मुआवज़ा"],
  business: ["Business, contract or arbitration", "व्यापार, अनुबंध या मध्यस्थता"],
  tax: ["Tax dispute", "कर (टैक्स) विवाद"],
};

/** 12 -> "12 days", 400 -> "13 months", 1200 -> "3.3 years" */
export function span(days: number, hi = false): string {
  const d = Math.max(0, Math.round(days));
  if (d < 60) return hi ? `${d} दिन` : `${d} day${d === 1 ? "" : "s"}`;
  if (d < 730) return hi ? `${Math.round(d / 30.44)} महीने` : `${Math.round(d / 30.44)} months`;
  return hi ? `${(d / 365.25).toFixed(1)} साल` : `${(d / 365.25).toFixed(1)} years`;
}

/** Share (0-100) of decided cases that had already ended after this many days. */
export function endedBy(q: number[], days: number): number {
  if (days < q[0]) return 0;
  if (days >= q[20]) return 100;
  let i = 0;
  while (i < 19 && q[i + 1] <= days) i++;
  return 5 * (i + (days - q[i]) / Math.max(1, q[i + 1] - q[i]));
}

/** "W.P.(C)/617/2026 of A Vs B" -> "WPC" (same rule as pipeline/hc_pace.py type_code). */
export function typeCode(title: string): string {
  const m = /^\s*(\S.*?)\s*\/\s*\d{1,7}\s*\/\s*(?:19|20)\d{2}\b/.exec(title.split(" of ")[0]);
  return m ? m[1].toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
}

/** The usual time for one case's own type in its court, when that type has enough decided cases. */
export function timeForTitle(ix: PaceIndex | null | undefined, court: string, title: string) {
  const code = typeCode(title);
  const c = ix?.courts.find((x) => x.code === court);
  if (!c || !code) return null;
  for (const [kind, t] of Object.entries(c.time)) {
    const row = t.types?.find((x) => x[0] === code);
    if (row) return { kind, slug: c.slug, n: row[1], median: row[2], p90: row[3] };
  }
  return null;
}
