"use client";
import Link from "next/link";
import { T } from "@/lib/i18n";

/** The standing note under any list of advocates shown to the public. */
export default function NotAdvice() {
  return (
    <p className="text-[13px] text-ink-2 leading-relaxed bg-panel-2 border rule rounded-[3px] px-4 py-3">
      <T
        en={<><b>This is not a recommendation.</b> The list shows who appeared most often in these kinds of cases in the records we hold. It says nothing about fees, availability or how well an advocate would handle your case, and nobody pays to be listed. Courtcard is not legal advice. <Link href="/methodology/" className="link">How the records are built</Link>.</>}
        hi={<><b>यह कोई सिफ़ारिश नहीं है।</b> सूची बताती है कि हमारे रिकॉर्ड में ऐसे केसों में कौन सबसे ज़्यादा बार पेश हुआ। इसमें फ़ीस, उपलब्धता या आपके केस को कोई वकील कितनी अच्छी तरह संभालेगा, इसका कोई आकलन नहीं है, और सूची में आने के लिए कोई भुगतान नहीं करता। Courtcard क़ानूनी सलाह नहीं है। <Link href="/methodology/" className="link">रिकॉर्ड कैसे बनते हैं</Link>।</>}
      />
    </p>
  );
}
