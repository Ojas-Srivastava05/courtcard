"use client";
import { T } from "@/lib/i18n";
import Term from "@/components/Term";

/** Free legal aid, shown wherever someone may be looking for a lawyer. Links go to official bodies only. */
export default function LegalAid({ compact = false }: { compact?: boolean }) {
  return (
    <aside className={`card border-l-4! border-l-[var(--accent)]! ${compact ? "p-4" : "p-5 sm:p-6"}`} aria-labelledby="legal-aid-h">
      <h2 id="legal-aid-h" className="serif text-lg font-semibold">
        <T en="You may be entitled to a free lawyer" hi="आपको मुफ़्त वकील मिल सकता है" />
      </h2>
      <p className="text-sm text-ink-2 mt-2 leading-relaxed">
        <T
          en={<>Women, children, members of Scheduled Castes and Tribes, people in custody, people with disabilities and people below an income limit can get <Term k="legalAid">free legal aid</Term>. Ask at the District Legal Services Authority (DLSA) office in your district court, or call the national legal aid helpline.</>}
          hi={<>महिलाएँ, बच्चे, अनुसूचित जाति/जनजाति के सदस्य, हिरासत में लोग, दिव्यांगजन और तय आय से कम आय वाले लोग <Term k="legalAid">मुफ़्त क़ानूनी सहायता</Term> पा सकते हैं। अपनी ज़िला अदालत में ज़िला विधिक सेवा प्राधिकरण (DLSA) के कार्यालय में पूछें, या राष्ट्रीय क़ानूनी सहायता हेल्पलाइन पर फ़ोन करें।</>}
        />
      </p>
      <ul className="text-sm mt-3 space-y-1.5">
        <li><a className="link font-medium" href="tel:15100">15100</a> <span className="text-muted"><T en="NALSA legal aid helpline (toll-free)" hi="नालसा क़ानूनी सहायता हेल्पलाइन (निःशुल्क)" /></span></li>
        <li><a className="link" href="https://nalsa.gov.in/" target="_blank" rel="noopener noreferrer"><T en="National Legal Services Authority (NALSA)" hi="राष्ट्रीय विधिक सेवा प्राधिकरण (नालसा)" /></a></li>
        {!compact && <li><a className="link" href="https://sclsc.gov.in/" target="_blank" rel="noopener noreferrer"><T en="Supreme Court Legal Services Committee" hi="सुप्रीम कोर्ट विधिक सेवा समिति" /></a></li>}
        {!compact && <li><a className="link" href="https://www.tele-law.in/" target="_blank" rel="noopener noreferrer"><T en="Tele-Law: free advice by phone or video" hi="टेली-लॉ: फ़ोन या वीडियो पर मुफ़्त सलाह" /></a></li>}
      </ul>
    </aside>
  );
}
