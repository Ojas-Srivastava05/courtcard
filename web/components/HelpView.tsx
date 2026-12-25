"use client";
import Link from "next/link";
import { GLOSSARY } from "@/lib/glossary";
import { T, useLang } from "@/lib/i18n";
import LegalAid from "@/components/LegalAid";

function Q({ id, en, hi, children }: { id: string; en: string; hi: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 py-6 border-b rule">
      <h2 className="serif text-xl sm:text-2xl font-semibold"><T en={en} hi={hi} /></h2>
      <div className="mt-2 text-ink-2 leading-relaxed space-y-3 max-w-[68ch]">{children}</div>
    </section>
  );
}

export default function HelpView() {
  const lang = useLang();
  return (
    <div className="grid lg:grid-cols-[1fr_18rem] gap-10 items-start">
      <div className="min-w-0">
        <Q id="cnr" en="What is a CNR, and where do I find it?" hi="CNR क्या है, और यह कहाँ मिलेगा?">
          <p><T en={GLOSSARY.cnr.en} hi={GLOSSARY.cnr.hi} /></p>
          <p><T en="Look at the top of any order or notice in your case, at the case papers your advocate has, or search the case by party name on the eCourts website, which shows the CNR."
                hi="अपने केस के किसी आदेश या नोटिस के ऊपर, अपने वकील के पास के केस के काग़ज़ों में देखें, या eCourts वेबसाइट पर पक्षकार के नाम से केस खोजें; वहाँ CNR दिखता है।" /></p>
          <p><Link className="link" href="/track/"><T en="Track a case with its CNR" hi="CNR से केस ट्रैक करें" /></Link></p>
        </Q>
        <Q id="case-number" en="What is the case number?" hi="केस नंबर क्या है?">
          <p><T en={GLOSSARY.caseNumber.en} hi={GLOSSARY.caseNumber.hi} /></p>
          <p><T en="The same number can exist in different courts and different years, so always give the court and the year with it." hi="एक ही नंबर अलग-अलग अदालतों और वर्षों में हो सकता है, इसलिए हमेशा अदालत और वर्ष भी बताएँ।" /></p>
        </Q>
        <Q id="baseline" en="What does “relative to baseline” mean?" hi="“बेसलाइन की तुलना में” का क्या मतलब है?">
          <p><T en={GLOSSARY.baseline.en} hi={GLOSSARY.baseline.hi} /></p>
          <p><T en={GLOSSARY.relative.en} hi={GLOSSARY.relative.hi} /></p>
          <p><T en="An example: if lawyers for appellants usually win 60% of scored Supreme Court judgments and an advocate who mostly appears for appellants wins 65%, they are about +5 relative to the baseline. A government lawyer who mostly defends may win only 45% and still be at the baseline, because defending sides usually win less often."
                hi="एक उदाहरण: अगर अपील करने वालों के वकील आम तौर पर सुप्रीम कोर्ट के 60% गिने गए फ़ैसलों में जीतते हैं और ज़्यादातर अपील करने वालों की ओर से पेश होने वाले किसी वकील की दर 65% है, तो वे बेसलाइन से लगभग +5 हैं। ज़्यादातर बचाव करने वाला सरकारी वकील केवल 45% जीतकर भी बेसलाइन पर हो सकता है, क्योंकि बचाव पक्ष आम तौर पर कम जीतता है।" /></p>
          <p><Link className="link" href="/methodology/"><T en="The full method, with formulas" hi="पूरी पद्धति, सूत्रों के साथ" /></Link></p>
        </Q>
        <Q id="covers" en="What these records cover, and what they do not" hi="इन रिकॉर्ड में क्या है, और क्या नहीं">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><T en="Supreme Court: reported judgments since 1950, with the advocates named for each side. Reported judgments are a small share of all cases the Court decides; admission-stage orders are not included."
                   hi="सुप्रीम कोर्ट: 1950 से रिपोर्टेड फ़ैसले, हर पक्ष के वकीलों के नाम के साथ। रिपोर्टेड फ़ैसले अदालत के कुल केसों का छोटा हिस्सा हैं; प्रवेश-स्तर के आदेश शामिल नहीं हैं।" /></li>
            <li><T en="High Courts: cases from all 25 High Courts that have an order in the public Indian High Court Judgments dataset, from every year it covers. Older years are thinner in some courts."
                   hi="हाई कोर्ट: सभी 25 हाई कोर्ट के वे केस जिनका आदेश सार्वजनिक Indian High Court Judgments डेटासेट में है, उसके सभी वर्षों से। कुछ अदालतों में पुराने वर्षों के केस कम हैं।" /></li>
            <li><T en="Not included: district courts, tribunals, consumer commissions, today's case status and next hearing dates. Cause lists are shown only for High Courts that publish the daily list openly."
                   hi="शामिल नहीं: ज़िला अदालतें, अधिकरण, उपभोक्ता आयोग, आज की केस स्थिति और अगली सुनवाई की तारीख़। वाद सूची केवल उन हाई कोर्ट की दिखाई जाती है जो दैनिक सूची खुले में प्रकाशित करते हैं।" /></li>
            <li><T en="Advocates' names are read automatically from court documents. Two people with the same name may be combined, and one person's name may be spelled in different ways."
                   hi="वकीलों के नाम अदालती दस्तावेज़ों से अपने-आप पढ़े जाते हैं। एक ही नाम के दो लोग एक साथ गिने जा सकते हैं, और एक व्यक्ति का नाम अलग-अलग तरह से लिखा हो सकता है।" /></li>
          </ul>
          <p><Link className="link" href="/about/"><T en="Report a mistake" hi="ग़लती की सूचना दें" /></Link></p>
        </Q>
        <Q id="choose" en="Using this record when choosing a lawyer" hi="वकील चुनते समय इस रिकॉर्ड का उपयोग">
          <p><T en="Courtcard shows what is in public court records: how often an advocate has appeared in a kind of case, and how those cases ended. It cannot tell you how an advocate will handle your case, what they charge, or whether they are available. Nobody pays to appear here and no one is ranked as “the best”."
                hi="Courtcard वही दिखाता है जो सार्वजनिक अदालती रिकॉर्ड में है: कोई वकील किसी तरह के केस में कितनी बार पेश हुए, और वे केस कैसे ख़त्म हुए। यह नहीं बता सकता कि कोई वकील आपका केस कैसे संभालेंगे, उनकी फ़ीस क्या है, या वे उपलब्ध हैं या नहीं। यहाँ आने के लिए कोई भुगतान नहीं करता और किसी को “सबसे अच्छा” नहीं कहा जाता।" /></p>
          <p><T en="Experience in your kind of case and your court is often useful to ask about. Meet more than one advocate if you can, and ask about fees in writing. If you cannot afford a lawyer, you may be entitled to one free of charge."
                hi="आपके तरह के केस और आपकी अदालत में अनुभव के बारे में पूछना अक्सर उपयोगी होता है। हो सके तो एक से ज़्यादा वकीलों से मिलें, और फ़ीस के बारे में लिखित में पूछें। अगर आप वकील का ख़र्च नहीं उठा सकते, तो आपको मुफ़्त वकील मिल सकता है।" /></p>
          <p><Link className="link" href="/find/"><T en="Find advocates who handle cases like yours" hi="आपके जैसे केस संभालने वाले वकील खोजें" /></Link></p>
        </Q>
        <Q id="delay" en="My case is taking very long. What can I do?" hi="मेरे केस में बहुत समय लग रहा है। मैं क्या करूँ?">
          <p><T en={<><Link className="link" href="/case-time/">Check the usual time</Link> for your court and kind of case first. Then <Link className="link" href="/delay/">see who asked for each adjournment</Link>, what the law allows and what to ask your lawyer.</>}
                hi={<>पहले अपनी अदालत और केस के प्रकार का <Link className="link" href="/case-time/">सामान्य समय देखें</Link>। फिर <Link className="link" href="/delay/">देखें कि हर स्थगन किसने माँगा</Link>, क़ानून क्या कहता है और वकील से क्या पूछना है।</>} /></p>
        </Q>
        <section id="glossary" className="scroll-mt-24 py-6">
          <h2 className="serif text-xl sm:text-2xl font-semibold"><T en="Words you will see" hi="शब्द जो आप देखेंगे" /></h2>
          <dl className="mt-3 grid gap-4 max-w-[68ch]">
            {Object.entries(GLOSSARY).map(([k, e]) => (
              <div key={k}>
                <dt className="font-semibold">{e.term}</dt>
                <dd className="text-ink-2 leading-relaxed mt-0.5">{lang === "hi" ? e.hi : e.en}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div className="lg:sticky lg:top-20 grid gap-4">
        <nav aria-label="On this page" className="text-sm card p-4">
          <ul className="space-y-1.5">
            {[["cnr", "What is a CNR?", "CNR क्या है?"], ["case-number", "Case number", "केस नंबर"], ["baseline", "Relative to baseline", "बेसलाइन की तुलना में"], ["covers", "What is covered", "क्या शामिल है"], ["delay", "A case taking very long", "केस में बहुत समय"], ["choose", "Choosing a lawyer", "वकील चुनना"], ["glossary", "Words you will see", "शब्दावली"]].map(([id, en, hi]) => (
              <li key={id}><a className="link" href={`#${id}`}><T en={en} hi={hi} /></a></li>
            ))}
          </ul>
        </nav>
        <LegalAid compact />
      </div>
    </div>
  );
}
