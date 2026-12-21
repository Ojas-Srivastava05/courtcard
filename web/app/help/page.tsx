import type { Metadata } from "next";
import { PageHead } from "@/components/PageHead";
import HelpView from "@/components/HelpView";

export const metadata: Metadata = {
  title: "Help: court records in plain words",
  description: "What a CNR is, how to read an advocate's record, what “relative to baseline” means, and what Courtcard covers.",
};

export default function Page() {
  return (
    <div>
      <PageHead en="Court records in plain words" hi="अदालती रिकॉर्ड आसान शब्दों में"
        subEn="Short answers for people who are not lawyers." subHi="उन लोगों के लिए छोटे जवाब जो वकील नहीं हैं।" />
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-4">
        <HelpView />
      </div>
    </div>
  );
}
