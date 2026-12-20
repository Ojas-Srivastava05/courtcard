import fs from "node:fs";
import path from "node:path";

export type Rec = {
  apps: number; w: number; l: number; p: number; other: number; dec: number;
  win: number | null; exp: number | null; wae: number | null; wae_shrunk: number | null;
  ci: [number, number] | null;
};

export type CaseRow = {
  id: string; d: string; t: string; cite: string; nc: string;
  side: "pet" | "res" | "unk"; role: string; r: "W" | "L" | "D" | "-";
  o: string; disp: string; area: string; juris: string; judge: string;
  exp: number | null; pdf?: string; argued: boolean; inferred: boolean;
};

export type Person = {
  wikidata: string; desc?: string | null; wiki?: string | null;
  photo?: { src: string; page?: string; author?: string; license?: string } | null;
};

export type Profile = {
  person?: Person | null;
  slug: string; name: string; variants: string[]; tags: string[]; record: Rec; govt_share: number;
  first_year: number; last_year: number; form: string[]; streak: string | null;
  by_area: Record<string, Rec>; by_juris: Record<string, Rec>; by_side: Record<string, Rec>;
  by_role: Record<string, Rec>; by_year: Record<string, Rec>; by_argued: Record<string, Rec>;
  opponents: { slug: string; name: string; apps: number; photo?: string | null; w: number; l: number; p: number }[];
  cocounsel: { slug: string; name: string; apps: number; photo?: string | null; n: number }[];
  cases: CaseRow[];
};

export type IndexRow = {
  slug: string; name: string; tags: string[]; apps: number; w: number; l: number; p: number; n: number;
  wae: number | null; wae_shrunk: number | null; win: number | null; ci: [number, number] | null;
  senior: boolean; govt: boolean; partial_name: boolean; first: number; last: number; photo?: string | null;
  arg: { apps: number; n: number; w: number; l: number; p: number; wae_shrunk: number | null };
  areas: Record<string, { n: number; wae_shrunk: number; w: number; l: number; p: number }>;
};

export type Summary = {
  latest?: { id: string; d: string; t: string; cite: string; o: string; area: string; n: number }[];
  generated: string; judgments: number; with_counsel: number; appearances: number;
  advocates_total: number; advocates_profiled: number; years: [number, number];
  by_year: Record<string, number>; outcomes: Record<string, number>; outcome_sources: Record<string, number>;
  side_mean: { pet: number; res: number }; baselines: Record<string, [number, number]>;
  areas: string[]; juris: Record<string, number>; min_ranked: number; min_area_ranked: number; shrink_k: number;
  sides: Record<string, number>; sides_inferred: number; argued: number;
};

const root = process.cwd();
let _index: IndexRow[] | null = null;
let _summary: Summary | null = null;

export function getIndex(): IndexRow[] {
  if (!_index) _index = JSON.parse(fs.readFileSync(path.join(root, "data/index.json"), "utf8"));
  return _index!;
}

export function getSummary(): Summary {
  if (!_summary) _summary = JSON.parse(fs.readFileSync(path.join(root, "data/summary.json"), "utf8"));
  return _summary!;
}

export function getProfile(slug: string): Profile | null {
  const f = path.join(root, "public/data/adv", `${slug}.json`);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, "utf8"));
}

export function ranked(rows: IndexRow[], min: number) {
  return rows.filter((r) => r.n >= min && r.wae_shrunk !== null && !r.partial_name).sort((a, b) => b.wae_shrunk! - a.wae_shrunk!);
}
