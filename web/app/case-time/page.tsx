import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/PageHead";
import CaseTime from "@/components/CaseTime";

export const metadata: Metadata = {
  title: "How long do High Court cases take?",
  description: "The usual time from registration to decision for each High Court and kind of case, and where your own case stands.",
};

export default function Page() {
  return (
    <div>
      <PageHead
        en="How long do cases like mine take?"
        hi="मेरे जैसे केस में कितना समय लगता है?"
        subEn="Choose a High Court and a kind of case to see how long decided cases took, then enter your own date to see where your case stands."
        subHi="हाई कोर्ट और केस का प्रकार चुनें और देखें कि तय हुए केसों में कितना समय लगा। फिर अपनी तारीख़ डालकर देखें कि आपका केस कहाँ है।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <CaseTime />
        </Suspense>
      </div>
    </div>
  );
}
