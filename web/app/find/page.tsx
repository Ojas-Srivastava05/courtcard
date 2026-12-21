import type { Metadata } from "next";
import { Suspense } from "react";
import { getIndex, getSummary } from "@/lib/data";
import { PROBLEMS } from "@/lib/problems";
import FindAdvocates, { type ScRow, type CourtOpt } from "@/components/FindAdvocates";
import { courtShort } from "@/lib/fmt";
import { PageHead } from "@/components/PageHead";
import hcdb from "@/data/hcdb_summary.json";

export const metadata: Metadata = {
  title: "Find advocates who handle cases like yours",
  description: "Pick a kind of problem and a court to see which advocates appear most often in that kind of case. A neutral public record, not a recommendation.",
};

export default function Page() {
  const s = getSummary();
  const since = s.years[1] - 4;
  // Supreme Court: per subject area, advocates active in the last five years with the most scored judgments there.
  const sc: Record<string, ScRow[]> = {};
  const areas = [...new Set(PROBLEMS.map((p) => p.sc).filter(Boolean) as string[])];
  for (const area of areas) {
    sc[area] = getIndex()
      .filter((r) => !r.partial_name && r.last >= since && (r.areas[area]?.n ?? 0) >= 3)
      .sort((a, b) => b.areas[area].n - a.areas[area].n || b.apps - a.apps)
      .slice(0, 15)
      .map((r) => {
        const a = r.areas[area];
        return { slug: r.slug, name: r.name, apps: r.apps, n: a.n, w: a.w, l: a.l, p: a.p, rel: a.n >= 5 ? a.wae_shrunk : null, first: r.first, last: r.last, senior: r.senior, govt: r.govt, photo: r.photo ?? null };
      });
  }
  const courts: CourtOpt[] = hcdb.courts
    .filter((c) => c.cases > 0)
    .map((c) => ({ code: c.code, name: courtShort(c.name), cases: c.cases }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <PageHead
        en="Find advocates who handle cases like yours"
        hi="आपके जैसे केस संभालने वाले वकील खोजें"
        subEn="Choose the kind of problem and the court. You will see which advocates appear most often in that kind of case, with their recorded results. Nobody pays to be listed."
        subHi="समस्या का प्रकार और अदालत चुनें। आप देखेंगे कि ऐसे केसों में कौन-से वकील सबसे ज़्यादा बार पेश हुए, उनके दर्ज परिणामों के साथ। सूची में आने के लिए कोई भुगतान नहीं करता।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <FindAdvocates courts={courts} sc={sc} scSince={since} />
        </Suspense>
      </div>
    </div>
  );
}
