/** Advocates with at least this many appearances get a prebuilt page at /advocates/<slug>/.
 *  The long tail is rendered in the browser at /advocate/?id=<slug> from the same JSON,
 *  which keeps the static export to a few thousand pages. */
export const STATIC_MIN = 10;

export const profileHref = (slug: string, apps: number) =>
  apps >= STATIC_MIN ? `/advocates/${slug}/` : `/advocate/?id=${slug}`;
