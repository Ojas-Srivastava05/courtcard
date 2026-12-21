"use client";
import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { T } from "@/lib/i18n";

/** Short pointers for someone new to courts, linking to the plain-language help page. */
export default function HomeHelp() {
  return (
    <div className="p-4 sm:p-5 border rule rounded-[3px] bg-bg">
      <h2 className="serif text-lg font-semibold"><T en="New to court records?" hi="अदालती रिकॉर्ड पहली बार देख रहे हैं?" /></h2>
      <ul className="text-sm mt-2 space-y-1.5">
        <li><Link className="link" href="/help/#cnr"><T en="What is a CNR, and where do I find it?" hi="CNR क्या है, और यह कहाँ मिलेगा?" /></Link></li>
        <li><Link className="link" href="/help/#baseline"><T en="What does “relative to baseline” mean?" hi="“बेसलाइन की तुलना में” का क्या मतलब है?" /></Link></li>
        <li><Link className="link" href="/help/#covers"><T en="What these records cover, and what they do not" hi="इन रिकॉर्ड में क्या है, और क्या नहीं" /></Link></li>
        <li><Link className="link" href="/cause-lists/"><T en="Which cases are listed today in a covered High Court?" hi="कवर किए गए हाई कोर्ट में आज कौन से केस सूचीबद्ध हैं?" /></Link></li>
        {FEATURES.guide && <li><Link className="link" href="/guide/"><T en="Not sure which court or what to do next?" hi="पक्का नहीं कि कौन सी अदालत या आगे क्या करना है?" /></Link></li>}
        <li><Link className="link" href="/help/#choose"><T en="Using this record when choosing a lawyer" hi="वकील चुनते समय इस रिकॉर्ड का उपयोग" /></Link></li>
      </ul>
    </div>
  );
}
