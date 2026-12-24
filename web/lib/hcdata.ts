/** The full High Court dataset: static, sharded JSON on AWS (docs/hc-data-v1.md), every year and all 25 courts.
 *  Each function returns the same shape as the database function it replaces, and throws when the dataset
 *  cannot be reached, so the caller can fall back. */
import { asset } from "@/lib/links";
import type { HcCase, HcCourt, HcProfile } from "@/lib/db";

// Same origin: served by the AWS copy (and so by the Vercel address). The GitHub Pages backup has no copy and falls back.
const DATA = asset("/hc-data/v1/");
const cache = new Map<string, Promise<unknown>>();

/** One file; null when it does not exist. The 404 page is HTML, so only JSON counts as an answer. */
function get<T>(path: string): Promise<T | null> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(DATA + path).then((r) => {
      if (r.status === 404 || r.status === 403) return null;
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
    if (cache.size > 60) cache.delete(cache.keys().next().value!);
  }
  return p as Promise<T | null>;
}

/** The manifest is written last, so its presence says the dataset is complete. */
async function ready() {
  if (!(await get("manifest.json"))) { cache.delete("manifest.json"); throw new Error("dataset not published"); }
}

export type FullCourt = HcCourt & { cases: number; advocates: number; from: number | null; to: number | null };
export async function hcCourts(): Promise<FullCourt[]> {
  await ready();
  const c = await get<FullCourt[]>("courts.json");
  if (!c) throw new Error("courts");
  return c;
}

/** FNV-1a (32-bit) of the upper-case key, low 14 bits, 4 hex digits. */
export function shard(key: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(key.toUpperCase())) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return (h & 0x3fff).toString(16).padStart(4, "0");
}

type Rec = { court: string; bench: string; d: string | null; first: string | null; n: number; t: string; j: string; disp: string; o: string | null; pdf: [string, number, number] | null; counsel: [string, string, string | null][] };

export async function hcCase(cnr: string): Promise<HcCase> {
  const id = cnr.toUpperCase();
  const [courts, s] = await Promise.all([hcCourts(), get<Record<string, Rec>>(`cnr/${shard(id)}.json`)]);
  if (!s) throw new Error("shard");
  const r = Object.hasOwn(s, id) ? s[id] : null;
  if (!r) throw new Error("not in the dataset");      // tonight's cases may be in the database first
  const court = courts.find((c) => c.code === r.court);
  return {
    case: { cnr: id, court: r.court, bench: r.bench, decided: r.d, first_order: r.first, orders: r.n, title: r.t, judge: r.j, disposal: r.disp, outcome: r.o },
    court: { code: r.court, name: court?.name ?? "", slug: court?.slug ?? "" },
    counsel: r.counsel.map(([name, side, slug]) => ({ slug, name, side, apps: null })),
    pdf: r.pdf && { archive: r.pdf[0], off: r.pdf[1], len: r.pdf[2] },
  };
}

export async function hcProfile(slug: string): Promise<HcProfile> {
  await ready();
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("slug");
  const p = await get<HcProfile>(`adv/${slug}.json`);
  if (!p?.advocate) throw new Error("no profile");
  return { ...p, cases: p.cases.slice(0, 300) };
}

type Hit = [string, string, string, number, number, number, number, number, number];
export type HcRow = { slug: string; name: string; court: string; apps: number; w: number; l: number; p: number; first_year: number; last_year: number };

export async function hcSearch(q: string, court: string | null, limit: number): Promise<HcRow[]> {
  const courts = await hcCourts();
  const words = q.toLowerCase().match(/[a-z]+/g) ?? [];
  const long = words.reduce((a, b) => (b.length > a.length ? b : a), "");
  if (long.length < 2) {
    if (words.length) throw new Error("too short");
    // no query: the advocates with most cases, from the court files
    const pick = court ? courts.filter((c) => c.code === court) : courts;
    const tops = await Promise.all(pick.map((c) => get<{ top: HcRow[] }>(`courts/${c.slug}.json`)));
    if (tops.some((t) => !t)) throw new Error("courts");
    return tops.flatMap((t) => t!.top).sort((a, b) => b.apps - a.apps).slice(0, limit);
  }
  const idx = await get<{ prefixes: Record<string, number> }>("search/index.json");
  if (!idx) throw new Error("search");
  const has = (k: string) => Object.hasOwn(idx.prefixes, k);
  // a crowded two-letter prefix is split into many files: let the database answer until a third letter is typed
  if (long.length === 2 && Object.keys(idx.prefixes).some((k) => k.length === 3 && k.startsWith(long))) throw new Error("too short");
  const keys = [long.slice(0, 3), long.slice(0, 2)].filter(has).slice(0, 1);
  const parts = await Promise.all(keys.map((k) => get<Hit[]>(`search/${k}.json`)));
  const seen = new Set<string>();
  return parts.flatMap((p) => p ?? [])
    .filter((e) => {
      if (seen.has(e[0]) || (court && e[2] !== court)) return false;
      const n = e[1].toLowerCase();
      return words.every((w) => n.includes(w)) && !!seen.add(e[0]);
    })
    .sort((a, b) => b[3] - a[3]).slice(0, limit)
    .map(([slug, name, c, apps, w, l, p, first_year, last_year]) => ({ slug, name, court: c, apps, w, l, p, first_year, last_year }));
}

/** Who appears most in one kind of case in one court, counted over every year on record. */
export type KindRow = { slug: string; name: string; n: number; p: number; r: number; fav: number; unf: number; part: number; apps: number; first_year: number; last_year: number };
export async function hcKind(court: string, kind: string): Promise<{ cases: number; since: number; rows: KindRow[] }> {
  const c = (await hcCourts()).find((x) => x.code === court);
  const f = c && await get<{ active_since: number; kinds: Record<string, { cases: number; rows: [string, string, number, number, number, number, number, number, number, number, number][] }> }>(`kinds/${c.slug}.json`);
  if (!f || !Object.hasOwn(f.kinds, kind)) throw new Error("kinds");
  return {
    cases: f.kinds[kind].cases, since: f.active_since,
    rows: f.kinds[kind].rows.map(([slug, name, n, p, r, fav, unf, part, apps, first_year, last_year]) => ({ slug, name, n, p, r, fav, unf, part, apps, first_year, last_year })),
  };
}

/** Cases of one court with this number and year, any case type. */
export async function hcByNumber(court: string, no: string, year: string) {
  await ready();
  const key = `${court}|${Number(no)}/${year}`;
  const s = await get<Record<string, [string, string, string | null, number, string | null][]>>(`num/${shard(key)}.json`);
  if (!s) throw new Error("shard");
  return (Object.hasOwn(s, key) ? s[key] : []).map(([cnr, title, decided, orders, outcome]) => ({ cnr, title, decided, orders, outcome, court }));
}
