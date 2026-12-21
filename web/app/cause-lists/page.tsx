import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/PageHead";
import CauseLists from "@/components/CauseLists";

export const metadata: Metadata = {
  title: "Cause lists",
  description: "Today's and tomorrow's published cause lists from High Courts that put those lists on the open web, with the advocates printed for each side.",
};

export default function Page() {
  return (
    <div>
      <PageHead
        en="Cause lists"
        hi="वाद सूचियाँ"
        subEn="The day's hearing board from High Courts that publish it openly: which bench is sitting, which cases are listed, and which advocates are printed. Always check the court's own list before you rely on it."
        subHi="उन हाई कोर्ट की दिन की सुनवाई सूची जो इसे खुले में प्रकाशित करते हैं: कौन सी पीठ बैठ रही है, कौन से केस सूचीबद्ध हैं, और कौन से वकील छपे हैं। भरोसा करने से पहले हमेशा अदालत की अपनी सूची देखें।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <CauseLists />
        </Suspense>
      </div>
    </div>
  );
}
