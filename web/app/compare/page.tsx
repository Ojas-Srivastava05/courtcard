import type { Metadata } from "next";
import { Suspense } from "react";
import Compare from "@/components/Compare";
import { PageHead } from "@/components/PageHead";
import { courtShort } from "@/lib/fmt";
import hcdb from "@/data/hcdb_summary.json";

export const metadata: Metadata = {
  title: "Compare advocates",
  description: "Two advocates side by side, from the Supreme Court or any High Court, with each number explained in plain words.",
};

export default function ComparePage() {
  const courts = Object.fromEntries(hcdb.courts.map((c) => [c.code, courtShort(c.name)]));
  return (
    <div>
      <PageHead
        en="Compare advocates"
        hi="वकीलों की तुलना करें"
        subEn="Put two advocates side by side, from the Supreme Court or any High Court. Each figure has a short explanation, and the cases where they faced each other are listed below."
        subHi="सुप्रीम कोर्ट या किसी भी हाई कोर्ट के दो वकीलों को आमने-सामने रखें। हर आँकड़े के साथ छोटा-सा विवरण है, और जिन केसों में वे आमने-सामने थे, उनकी सूची नीचे है।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5">
        <Suspense fallback={<div className="text-muted mt-8">Loading…</div>}>
          <Compare courts={courts} />
        </Suspense>
      </div>
    </div>
  );
}
