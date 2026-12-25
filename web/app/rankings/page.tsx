import type { Metadata } from "next";
import { Suspense } from "react";
import { getIndex, getSummary } from "@/lib/data";
import { toRankRow } from "@/lib/rank";
import Boards from "@/components/Boards";

export const metadata: Metadata = { title: "Rankings", description: "Advocates before the Supreme Court of India ranked by outcomes relative to a side-adjusted baseline." };

export default function RankingsPage() {
  const s = getSummary();
  const all = getIndex().filter((r) => r.apps >= 5 && !r.partial_name);
  // First paint: the default view (relative to baseline, minimum scored outcomes). The full list loads in the background.
  const eligible = all.filter((r) => r.n >= s.min_ranked);
  const initial = eligible.sort((a, b) => (b.wae_shrunk ?? -1) - (a.wae_shrunk ?? -1)).slice(0, 100).map(toRankRow);
  return (
    <div>
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 py-9">
          <h1 className="serif text-3xl sm:text-4xl font-semibold">Advocate rankings</h1>
          <p className="text-ink-2 mt-3 max-w-[68ch] leading-relaxed">
            Supreme Court judgments {s.years[0]}–{s.years[1]}, ranked by outcomes <b>relative to baseline</b>: the share of favourable
            outcomes minus the share usually obtained for the same side in the same jurisdiction, adjusted toward zero for small samples
            ({s.shrink_k} notional average outcomes are added to every record). Sort by appearances to see the most active counsel, or choose a range of years to count only the judgments from that time.
          </p>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-4 sm:px-5">
        <Suspense fallback={<div className="text-muted mt-8">Loading…</div>}>
          <Boards initial={initial} initialCount={eligible.length} areas={s.areas} minDefault={s.min_ranked} minArea={s.min_area_ranked} years={[s.years[0], s.years[1]]} shrinkK={s.shrink_k} />
        </Suspense>
      </div>
    </div>
  );
}
