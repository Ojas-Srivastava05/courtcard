import type { Metadata } from "next";
import GuideChat from "@/components/GuideChat";

export const metadata: Metadata = {
  title: "Guide: which court, what next, who practises there",
  description: "Describe a legal problem in English or Hindi. The guide suggests the usual court or forum, the general next step, and advocates with recorded experience there. Not legal advice and not a recommendation.",
};

export default function GuidePage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-5 pt-8 sm:pt-12 pb-6 flex flex-col h-[calc(100dvh-7.5rem)] lg:h-[calc(100dvh-5rem)] min-h-[32rem]">
      <div className="eyebrow text-accent">Guide · beta</div>
      <h1 className="serif text-3xl sm:text-4xl font-semibold mt-2 mb-2">Which court, what next, who practises there</h1>
      <p className="text-sm text-muted mb-5">
        General information to help you get started, not legal advice and not a recommendation of any advocate. For free legal help, call the
        NALSA helpline <b className="text-ink-2">15100</b> or visit your District Legal Services Authority.
      </p>
      <div className="flex-1 min-h-0 card p-4 sm:p-5"><GuideChat /></div>
    </div>
  );
}
