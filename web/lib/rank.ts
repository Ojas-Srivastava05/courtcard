import type { IndexRow } from "@/lib/data";

/** What the rankings table needs per advocate, nothing more. */
export type Stat = { n: number; w: number; l: number; p: number; wae_shrunk: number | null };
export type RankRow = Stat & {
  slug: string; name: string; photo: string | null; senior: boolean; govt: boolean; common: boolean;
  first: number; last: number; apps: number; arg: Stat; areas: Record<string, Stat>;
};

const r3 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 1000) / 1000);
const st = (a: { n: number; w: number; l: number; p: number; wae_shrunk: number | null }) => [a.n, a.w, a.l, a.p, r3(a.wae_shrunk)] as const;

export function toRankRow(r: IndexRow): RankRow {
  return {
    slug: r.slug, name: r.name, photo: (r.photo as string | null) ?? null, senior: !!r.senior, govt: !!r.govt,
    common: r.tags.some((t) => t.startsWith("Common")), first: r.first, last: r.last, apps: r.apps,
      n: r.n, w: r.w, l: r.l, p: r.p, wae_shrunk: r.wae_shrunk, arg: r.arg, areas: r.areas as Record<string, Stat>,
  };
}

/** Compact wire format for /data/rank.json: arrays instead of objects, area names by index. */
export function encode(rows: RankRow[], areas: string[]) {
  return {
    areas,
    rows: rows.map((r) => [r.slug, r.name, r.photo ?? 0, (r.senior ? 1 : 0) | (r.govt ? 2 : 0) | (r.common ? 4 : 0), r.first, r.last, r.apps,
      ...st(r), st(r.arg), Object.entries(r.areas).map(([k, a]) => [areas.indexOf(k), ...st(a)])]),
  };
}

type Wire = ReturnType<typeof encode>;
const unst = (a: readonly (number | null)[]): Stat => ({ n: a[0] as number, w: a[1] as number, l: a[2] as number, p: a[3] as number, wae_shrunk: a[4] });

export function decode(d: Wire): RankRow[] {
  return d.rows.map((x) => {
    const f = x[3] as number;
    const areas: Record<string, Stat> = {};
    for (const a of x[13] as unknown as number[][]) areas[d.areas[a[0]]] = unst(a.slice(1));
    return {
      slug: x[0] as string, name: x[1] as string, photo: (x[2] as string) || null, senior: !!(f & 1), govt: !!(f & 2), common: !!(f & 4),
      first: x[4] as number, last: x[5] as number, apps: x[6] as number, ...unst(x.slice(7, 12) as (number | null)[]),
      arg: unst(x[12] as unknown as (number | null)[]), areas,
    };
  });
}
