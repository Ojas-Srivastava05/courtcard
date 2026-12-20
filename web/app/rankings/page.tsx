import type { Metadata } from "next";
import { Suspense } from "react";
import { getIndex, getSummary } from "@/lib/data";
import Boards from "@/components/Boards";

export const metadata: Metadata = { title: "Rankings" };

export default function RankingsPage() {
  const s = getSummary();
  const rows = getIndex().filter((r) => r.apps >= 5 && !r.partial_name);
  return (
    <div>
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-5 py-10">
          <div className="eyebrow text-accent">Reported judgments · {s.years[0]}–{s.years[1]}</div>
          <h1 className="serif text-4xl font-semibold mt-2">Advocate rankings</h1>
          <p className="text-ink-2 mt-3 max-w-3xl leading-relaxed">
            Ranked by outcomes <b>relative to baseline</b>: the share of favourable outcomes minus the share usually obtained for the same
            side in the same jurisdiction, adjusted toward zero for small samples ({s.shrink_k} notional average outcomes are added to every
            record). Sort by appearances to see the most active counsel.
          </p>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-5">
        <Suspense fallback={<div className="text-muted mt-8">Loading…</div>}>
          <Boards rows={rows} areas={s.areas} minDefault={s.min_ranked} minArea={s.min_area_ranked} />
        </Suspense>
      </div>
    </div>
  );
}
