import type { Metadata } from "next";
import { Suspense } from "react";
import Compare from "@/components/Compare";

export const metadata: Metadata = { title: "Compare advocates" };

export default function ComparePage() {
  return (
    <div>
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-5 py-10">
          <div className="eyebrow text-accent">Side-by-side</div>
          <h1 className="serif text-4xl font-semibold mt-2">Compare advocates</h1>
          <p className="text-ink-2 mt-3 max-w-3xl leading-relaxed">
            Select two advocates to compare their records and list the reported judgments in which they appeared for opposing parties.
          </p>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-5">
        <Suspense fallback={<div className="text-muted mt-8">Loading…</div>}>
          <Compare />
        </Suspense>
      </div>
    </div>
  );
}
