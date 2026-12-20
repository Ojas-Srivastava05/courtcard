import staticInfo from "@/data/static.json";

/** Advocates with at least this many appearances get a prebuilt page at /advocates/<slug>/.
 *  The threshold is chosen by the pipeline (pipeline/build.py, PREBUILT) so the static export
 *  stays within host limits; the long tail is rendered in the browser at /advocate/?id=<slug>. */
export const STATIC_MIN: number = staticInfo.static_min;

/** Base path the site is served under ("" on a domain root, "/courtcard" on GitHub Pages). */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** Prefix for fetch() of files in public/ (Next adds the base path to <Link>, not to fetch). */
export const asset = (p: string) => `${BASE}${p}`;

export const profileHref = (slug: string, apps: number) =>
  apps >= STATIC_MIN ? `/advocates/${slug}/` : `/advocate/?id=${slug}`;

/** Judgment PDF in the open dataset; the id starts with the year ("2024_1_1_10"). */
export const pdfUrl = (id: string) =>
  `https://indian-supreme-court-judgments.s3.amazonaws.com/data/pdf/year=${id.slice(0, 4)}/english/${id}_EN.pdf`;
