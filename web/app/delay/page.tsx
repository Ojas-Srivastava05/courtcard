import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/PageHead";
import DelayGuide from "@/components/DelayGuide";

export const metadata: Metadata = {
  title: "Is my case being delayed?",
  description: "How to see who asked for each adjournment, keep a private hearing diary, what the law says about adjournments, and what you can do.",
};

export default function Page() {
  return (
    <div>
      <PageHead
        en="Is my case being delayed?"
        hi="क्या मेरे केस में देरी हो रही है?"
        subEn="How to find out what is really happening in your own case, in any court, and what you can do about it."
        subHi="किसी भी अदालत में अपने केस की असली स्थिति कैसे जानें, और आप क्या कर सकते हैं।"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <DelayGuide />
        </Suspense>
      </div>
    </div>
  );
}
