"use client";
import Link from "next/link";
import { useState } from "react";
import HearingDiary from "@/components/HearingDiary";
import LegalAid from "@/components/LegalAid";
import { T, useLang, useT } from "@/lib/i18n";

function S({ id, en, hi, children }: { id: string; en: string; hi: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 mt-10">
      <h2 className="serif text-2xl font-semibold"><T en={en} hi={hi} /></h2>
      <div className="mt-3 text-ink-2 leading-relaxed space-y-3 max-w-[70ch]">{children}</div>
    </section>
  );
}
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/** A ready message to the lawyer, in the reader's language, to edit and copy. */
function LawyerMessage() {
  const hi = useLang() === "hi";
  const t = useT();
  const text = hi
    ? "नमस्ते, मैं अपने केस की स्थिति समझना चाहता/चाहती हूँ। कृपया बताएँ:\n1. पिछली सुनवाई किस लिए थी और अदालत ने क्या आदेश दिया?\n2. पिछले तीन स्थगन किसने माँगे और क्यों?\n3. अगली तारीख़ कब है और उस दिन क्या होना है?\n4. अंतिम सुनवाई से पहले क्या बाकी है, और मुझसे क्या चाहिए?\n5. क्या हम जल्दी सुनवाई की अर्ज़ी दे सकते हैं?\nकृपया आदेशों की प्रतियाँ भी भेज दें। धन्यवाद।"
    : "Namaste, I would like to understand where my case stands. Please could you tell me:\n1. What was the last hearing for, and what did the court order?\n2. Who asked for the last three adjournments, and why?\n3. When is the next date, and what is it for?\n4. What is left before the final hearing, and what do you need from me?\n5. Can we apply for an early hearing?\nPlease also send me copies of the orders. Thank you.";
  const [msg, setMsg] = useState("");
  return (
    <div className="card p-4">
      <p className="whitespace-pre-line text-[15px] text-ink">{text}</p>
      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => setMsg(t("Copied.", "कॉपी हो गया।")), () => setMsg(t("Copying was blocked. Select the text instead.", "कॉपी नहीं हो सका। टेक्स्ट चुनकर कॉपी करें।")))}><T en="Copy message" hi="संदेश कॉपी करें" /></button>
        <span className="text-[13px]" aria-live="polite">{msg}</span>
      </div>
    </div>
  );
}

export default function DelayGuide() {
  return (
    <div>
      <p className="text-ink-2 leading-relaxed max-w-[70ch]">
        <T en="Cases move slowly for many reasons: a full court list, a judge on leave, the other side, missing records, or your own side asking for time. You do not have to guess which. The court writes down what happened at each hearing, and you are entitled to know what is in your own case."
           hi="केस कई कारणों से धीमे चलते हैं: अदालत में बहुत केस, जज का अवकाश, दूसरा पक्ष, रिकॉर्ड न मिलना, या आपके ही पक्ष का समय माँगना। आपको अंदाज़ा लगाने की ज़रूरत नहीं। हर सुनवाई में क्या हुआ, अदालत लिखती है, और अपने केस में क्या है यह जानना आपका अधिकार है।" />
      </p>

      <S id="see" en="1. See what happened at each hearing" hi="1. देखें हर सुनवाई में क्या हुआ">
        <p><T en={<>Look the case up with its <Link className="link" href="/help/#cnr">CNR number</Link> on <Out href="https://services.ecourts.gov.in/">eCourts</Out> for a district court, or <Out href="https://hcservices.ecourts.gov.in/">eCourts High Court services</Out> for a High Court. Open the case history: it lists every hearing date, its purpose and, in many courts, the order passed that day.</>}
              hi={<>अपना केस <Link className="link" href="/help/#cnr">CNR नंबर</Link> से देखें: ज़िला अदालत के लिए <Out href="https://services.ecourts.gov.in/">eCourts</Out>, हाई कोर्ट के लिए <Out href="https://hcservices.ecourts.gov.in/">eCourts हाई कोर्ट सेवा</Out>। केस हिस्ट्री खोलें: उसमें हर तारीख़, उसका उद्देश्य और कई अदालतों में उस दिन का आदेश होता है।</>} /></p>
        <p><T en="In the orders, look for words such as “at the request of learned counsel for the petitioner, adjourned”, “none appears”, “last opportunity” and “costs”. They tell you who asked for time and what the court thought of it."
              hi="आदेशों में ऐसे शब्द देखें: “at the request of learned counsel for the petitioner, adjourned” (याचिकाकर्ता के वकील के अनुरोध पर स्थगित), “none appears” (कोई पेश नहीं हुआ), “last opportunity” (अंतिम अवसर) और “costs” (हर्जाना)। इनसे पता चलता है कि समय किसने माँगा और अदालत ने क्या कहा।" /></p>
      </S>

      <section id="diary" className="scroll-mt-28 mt-10">
        <h2 className="serif text-2xl font-semibold"><T en="2. Keep a hearing diary" hi="2. सुनवाई की डायरी रखें" /></h2>
        <p className="mt-3 mb-4 text-ink-2 leading-relaxed max-w-[70ch]"><T en="Add each hearing from the order sheets and see who the lost dates belong to. It works for any court, including district courts. What you type stays in this browser and is not sent to us, so do not use a shared computer."
           hi="ऑर्डर शीट से हर सुनवाई जोड़ें और देखें कि तारीख़ें किसकी वजह से गईं। यह ज़िला अदालत समेत हर अदालत के लिए है। आप जो लिखते हैं वह इसी ब्राउज़र में रहता है, हमें नहीं भेजा जाता, इसलिए साझा कंप्यूटर पर इसका उपयोग न करें।" /></p>
        <HearingDiary />
      </section>

      <S id="compare" en="3. Compare with the court's usual time" hi="3. अदालत के सामान्य समय से तुलना करें">
        <p><T en={<>An old case can still be an ordinary one. <Link className="link" href="/case-time/">See how long similar High Court cases take</Link> before you decide that yours is stuck. We do not have district court figures; the <Out href="https://njdg.ecourts.gov.in/">National Judicial Data Grid</Out> shows how many cases are pending in each district and for how long.</>}
              hi={<>पुराना केस भी सामान्य हो सकता है। अपना केस अटका हुआ मानने से पहले <Link className="link" href="/case-time/">देखें कि हाई कोर्ट में मिलते-जुलते केसों में कितना समय लगता है</Link>। ज़िला अदालतों के आँकड़े हमारे पास नहीं हैं; <Out href="https://njdg.ecourts.gov.in/">राष्ट्रीय न्यायिक डेटा ग्रिड</Out> बताता है कि हर ज़िले में कितने केस कब से लंबित हैं।</>} /></p>
      </S>

      <S id="ask" en="4. Ask your lawyer these questions" hi="4. अपने वकील से ये सवाल पूछें">
        <ul className="list-disc pl-5 space-y-1.5">
          {[
            ["What was the last hearing for, and what did the court order?", "पिछली सुनवाई किस लिए थी, और अदालत ने क्या आदेश दिया?"],
            ["Who asked for each of the last three adjournments, and why?", "पिछले तीन स्थगन किसने माँगे, और क्यों?"],
            ["What has to happen before the final hearing, and what do you need from me?", "अंतिम सुनवाई से पहले क्या होना बाकी है, और मुझसे क्या चाहिए?"],
            ["Can we apply for an early hearing? Do my age, health or custody help?", "क्या हम जल्दी सुनवाई की अर्ज़ी दे सकते हैं? क्या मेरी उम्र, सेहत या हिरासत से मदद मिलेगी?"],
            ["If you cannot come on a date, who will appear for me?", "अगर आप किसी तारीख़ पर नहीं आ सकते, तो मेरी ओर से कौन पेश होगा?"],
            ["May I have copies of the orders and what has been filed for me?", "क्या मुझे आदेशों और मेरी ओर से दाख़िल काग़ज़ों की प्रतियाँ मिल सकती हैं?"],
          ].map(([en, hi]) => <li key={en}><T en={en} hi={hi} /></li>)}
        </ul>
        <p><T en="Ask in writing, by message or email, and keep the replies. This is a polite message you can send as it is:" hi="लिखकर पूछें, संदेश या ईमेल से, और जवाब सँभालकर रखें। यह विनम्र संदेश आप ऐसे ही भेज सकते हैं:" /></p>
        <LawyerMessage />
      </S>

      <S id="law" en="What the law says about adjournments" hi="स्थगन के बारे में क़ानून क्या कहता है">
        <ul className="list-disc pl-5 space-y-2">
          <li><T en={<><b className="text-ink">Civil suits.</b> A party should not be given more than three adjournments during the hearing of a suit, each needs a good reason, and the court can order costs (Code of Civil Procedure, Order XVII, Rule 1). Courts do allow more when the reason is strong enough.</>}
                    hi={<><b className="text-ink">दीवानी मुक़दमे।</b> मुक़दमे की सुनवाई के दौरान किसी पक्ष को तीन से ज़्यादा स्थगन नहीं मिलने चाहिए, हर एक के लिए ठोस कारण चाहिए, और अदालत हर्जाना लगा सकती है (सिविल प्रक्रिया संहिता, आदेश XVII, नियम 1)। कारण पर्याप्त हो तो अदालतें इससे ज़्यादा भी देती हैं।</>} /></li>
          <li><T en={<><b className="text-ink">Criminal trials.</b> A party can be given an adjournment only for reasons beyond its control, and no more than two, with reasons written down (Bharatiya Nagarik Suraksha Sanhita, section 346).</>}
                    hi={<><b className="text-ink">आपराधिक मुक़दमे।</b> किसी पक्ष को स्थगन केवल उसके नियंत्रण से बाहर के कारणों पर मिल सकता है, दो से ज़्यादा नहीं, और कारण लिखे जाने चाहिए (भारतीय नागरिक सुरक्षा संहिता, धारा 346)।</>} /></li>
          <li><T en={<><b className="text-ink">A busy lawyer is not a reason.</b> Both laws say that a lawyer being engaged in another court is not a ground for an adjournment.</>}
                    hi={<><b className="text-ink">वकील का व्यस्त होना कारण नहीं है।</b> दोनों क़ानून कहते हैं कि वकील का दूसरी अदालत में होना स्थगन का आधार नहीं है।</>} /></li>
        </ul>
        <p><T en="These rules are written for trials. Writ petitions and appeals in a High Court follow that court's own rules and practice." hi="ये नियम मुख्य रूप से ट्रायल के लिए हैं। हाई कोर्ट की रिट याचिकाएँ और अपीलें उस अदालत के अपने नियमों से चलती हैं।" /></p>
      </S>

      <S id="closed" en="If your case was closed because nobody appeared" hi="अगर कोई पेश न होने से केस बंद हो गया">
        <p><T en="This is called dismissal for default, or for non-prosecution. It is usually not a decision on who was right. The court can reopen the case if there was a good reason for the absence, but the time to apply is short, often 30 days in a civil suit. Speak to a lawyer the same day you find out."
              hi="इसे डिफ़ॉल्ट या पैरवी न होने से ख़ारिज होना कहते हैं। यह आम तौर पर इस बात का फ़ैसला नहीं होता कि कौन सही था। अनुपस्थिति का ठोस कारण हो तो अदालत केस फिर खोल सकती है, पर अर्ज़ी का समय कम होता है, दीवानी मुक़दमे में अक्सर 30 दिन। पता चलते ही उसी दिन वकील से बात करें।" /></p>
      </S>

      <S id="change" en="If you have lost confidence in your lawyer" hi="अगर आपको अपने वकील पर भरोसा नहीं रहा">
        <p><T en="You can change lawyers at any stage. The new lawyer files a fresh vakalatnama, usually after a no-objection from the earlier one; if it is refused, the court can permit the change. Ask for your file and any original documents back."
              hi="आप किसी भी चरण में वकील बदल सकते हैं। नया वकील नया वकालतनामा दाख़िल करता है, आम तौर पर पुराने वकील की अनापत्ति के बाद; वे मना करें तो अदालत बदलाव की अनुमति दे सकती है। अपनी फ़ाइल और मूल दस्तावेज़ वापस माँगें।" /></p>
        <p><T en="If you believe there was real misconduct, not only a slow case, you can complain to the Bar Council of the state where the lawyer is enrolled (Advocates Act, section 35). Its disciplinary committee should finish within a year (section 36B). Take the order sheets and your messages with you. A lost or slow case is not by itself misconduct."
              hi="अगर आपको लगता है कि केवल धीमा केस नहीं, असल में दुराचार हुआ है, तो आप उस राज्य की बार काउंसिल में शिकायत कर सकते हैं जहाँ वकील नामांकित हैं (अधिवक्ता अधिनियम, धारा 35)। अनुशासन समिति को एक साल में कार्यवाही पूरी करनी चाहिए (धारा 36B)। ऑर्डर शीट और अपने संदेश साथ रखें। केस हारना या धीमा होना अपने-आप में दुराचार नहीं है।" /></p>
      </S>

      <div className="mt-10"><LegalAid /></div>
      <p className="text-[13px] text-muted mt-6 max-w-[75ch]"><T en="General information, not legal advice. Rules differ by court and change over time; check with a lawyer or your legal services authority before acting." hi="यह सामान्य जानकारी है, क़ानूनी सलाह नहीं। नियम अदालत के अनुसार अलग होते हैं और बदलते रहते हैं; क़दम उठाने से पहले वकील या विधिक सेवा प्राधिकरण से पूछें।" /></p>
    </div>
  );
}
