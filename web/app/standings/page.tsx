import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/PageHead";
import Standings from "@/components/Standings";
import StandingsNotes from "@/components/StandingsNotes";

export const metadata: Metadata = {
  title: "Court standings: results and time together",
  description: "Advocates in each High Court, placed by their results and by how long their cases took, both measured against that court's own usual figures. Not a recommendation.",
};

export default function Page() {
  return (
    <div>
      <PageHead
        en="Court standings"
        hi="अदालत में वकीलों की स्थिति"
        subEn="Winning is only half of it. In each High Court, advocates are placed by two things together: how their cases ended, and how long those cases took. Both are measured against what is usual in that same court for the same type of case."
        subHi="जीतना ही सब कुछ नहीं है। हर हाई कोर्ट में वकीलों का स्थान दो बातों से मिलकर तय होता है: केस कैसे ख़त्म हुए, और उनमें कितना समय लगा। दोनों की तुलना उसी अदालत में उसी तरह के केसों के सामान्य स्तर से होती है।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Standings />
        </Suspense>
        <StandingsNotes />
      </div>
    </div>
  );
}
