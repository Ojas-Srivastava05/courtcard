import type { Metadata } from "next";
import { Suspense } from "react";
import Track, { type CourtOpt } from "@/components/Track";
import { PageHead } from "@/components/PageHead";
import { courtShort } from "@/lib/fmt";
import hcdb from "@/data/hcdb_summary.json";

export const metadata: Metadata = {
  title: "Track a case",
  description: "Find a High Court case by its CNR or case number, read the latest order, see the advocates and the result in plain words, and save it to check for new orders.",
};

export default function Page() {
  const courts: CourtOpt[] = hcdb.courts
    .filter((c) => c.cases > 0)
    .map((c) => ({ code: c.code, name: courtShort(c.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div>
      <PageHead
        en="Track a case"
        hi="केस ट्रैक करें"
        subEn="Enter a High Court case's CNR or case number to see every order we hold, the latest order, the advocates and the result in plain words. Save it to check later for a new order."
        subHi="हाई कोर्ट केस का CNR या केस नंबर दर्ज करें और देखें हमारे पास कितने आदेश हैं, नवीनतम आदेश, वकील और परिणाम आसान शब्दों में। बाद में नया आदेश देखने के लिए इसे सहेजें।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Track courts={courts} />
        </Suspense>
      </div>
    </div>
  );
}
