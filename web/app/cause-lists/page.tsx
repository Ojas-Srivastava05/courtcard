import { Suspense } from "react";
import type { Metadata } from "next";
import CauseLists from "@/components/CauseLists";

export const metadata: Metadata = {
  title: "Latest listings",
  description: "Which cases are listed before which bench today and tomorrow, from the daily cause lists that High Courts publish openly.",
};

export default function Page() {
  return (
    <div>
      <section className="bg-panel border-b rule">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 py-8 sm:py-10">
          <h1 className="serif text-[1.75rem] sm:text-4xl font-semibold leading-tight">Latest listings</h1>
          <p className="text-ink-2 mt-3 max-w-[68ch] leading-relaxed">
            A <strong>cause list</strong> is the list a court publishes of the cases each bench will take up on a given day, with their
            item numbers, the parties and the advocates. This page copies the lists that High Courts publish openly on their own
            websites, so you can see whether a case or an advocate is listed today or tomorrow.
          </p>
          <p className="text-sm text-muted mt-3 max-w-[68ch] leading-relaxed">
            Lists change on the day: courts publish supplementary lists, move matters between benches, and a listed case may not be
            reached. The court&rsquo;s own list is the authority; the source link above each list leads to it. Nothing on this page is legal advice.
          </p>
        </div>
      </section>
      <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>}>
        <CauseLists />
      </Suspense>
    </div>
  );
}
