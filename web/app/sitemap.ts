import type { MetadataRoute } from "next";
import { getIndex } from "@/lib/data";
import { STATIC_MIN } from "@/lib/links";

export const dynamic = "force-static";
const SITE = "https://ojas-srivastava05.github.io/courtcard";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "find", "track", "help", "case-time", "standings", "delay", "rankings", "judgments", "high-courts", "insights", "compare", "cause-lists", "guide", "open-data", "methodology", "about", "privacy", "terms"]
    .map((p) => ({ url: `${SITE}/${p ? p + "/" : ""}`, changeFrequency: "daily" as const }));
  const adv = getIndex().filter((r) => r.apps >= STATIC_MIN).map((r) => ({ url: `${SITE}/advocates/${r.slug}/`, changeFrequency: "weekly" as const }));
  return [...pages, ...adv];
}
