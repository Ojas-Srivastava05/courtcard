"use client";
import Link from "next/link";
import { T } from "@/lib/i18n";

/** What the standings do and do not show. Kept on the page itself, not only in the methodology. */
export default function StandingsNotes() {
  return (
    <section className="mt-12 max-w-[72ch] text-ink-2 leading-relaxed space-y-4" aria-labelledby="sn-h">
      <h2 id="sn-h" className="serif text-2xl font-semibold text-ink"><T en="How to read this" hi="इसे कैसे पढ़ें" /></h2>
      <p><T en="An advocate's place is the average of two places: one for results and one for time. Someone who wins often but whose cases drag drops down the list, and so does someone whose cases end quickly but badly. A case closed because nobody pursued it counts as a bad ending for the side that filed it, and earns no credit for being quick. Small records are pulled towards the usual figure so that a few cases cannot put anyone at the top."
            hi="वकील का स्थान दो स्थानों का औसत है: एक परिणाम का, एक समय का। जो अक्सर जीतते हैं पर जिनके केस लंबे खिंचते हैं, वे नीचे आते हैं; और वे भी जिनके केस जल्दी पर प्रतिकूल ख़त्म होते हैं। पैरवी न होने से बंद हुआ केस दायर करने वाले पक्ष के लिए प्रतिकूल गिना जाता है, और उसे जल्दी ख़त्म होने का लाभ नहीं मिलता। कम केस वाले रिकॉर्ड को सामान्य स्तर की ओर लाया जाता है ताकि कुछ केसों से कोई ऊपर न पहुँचे।" /></p>
      <p><T en={<><b className="text-ink">A long case is not proof of delay by the advocate.</b> The court&rsquo;s calendar, the other side and the case itself all matter, and in many cases a longer hearing is what the client needs.</>}
            hi={<><b className="text-ink">लंबा केस इस बात का सबूत नहीं कि देरी वकील ने की।</b> अदालत का कैलेंडर, दूसरा पक्ष और केस ख़ुद भी मायने रखते हैं, और कई बार मुवक्किल के लिए लंबी सुनवाई ही ज़रूरी होती है।</>} /></p>
      <p><T en={<><b className="text-ink">Adjournments and missed hearings are not counted.</b> We would like to show them, but the open records hold little more than the final order of each case. Who asked for each adjournment is in the daily order sheets, which are not published in bulk. Guessing would blame people unfairly. <Link className="link" href="/delay/">You can check this for your own case</Link>.</>}
            hi={<><b className="text-ink">स्थगन और छूटी हुई सुनवाइयाँ नहीं गिनी गई हैं।</b> हम इन्हें दिखाना चाहेंगे, पर खुले रिकॉर्ड में हर केस का लगभग केवल अंतिम आदेश होता है। स्थगन किसने माँगा, यह रोज़ की ऑर्डर शीट में होता है, जो थोक में प्रकाशित नहीं होती। अंदाज़ा लगाना लोगों पर ग़लत आरोप होगा। <Link className="link" href="/delay/">अपने केस के लिए आप यह ख़ुद देख सकते हैं</Link>।</>} /></p>
      <p><T en={<>District courts are not covered, for the same reason. Names are grouped by spelling within one court, so a common name may cover more than one person, government counsel are included, and many near-identical cases filed together can push a figure up or down. This is not a recommendation and nobody pays to be listed. <Link className="link" href="/methodology/#standings">The full method</Link>. Supreme Court advocates have <Link className="link" href="/rankings/">their own rankings</Link>.</>}
            hi={<>इसी कारण ज़िला अदालतें शामिल नहीं हैं। नाम एक अदालत के भीतर वर्तनी से जोड़े गए हैं, इसलिए एक आम नाम में एक से ज़्यादा लोग हो सकते हैं, सरकारी वकील भी शामिल हैं, और एक साथ दायर कई एक-जैसे केस आँकड़े को ऊपर या नीचे ले जा सकते हैं। यह सिफ़ारिश नहीं है और सूची में आने के लिए कोई पैसे नहीं देता। <Link className="link" href="/methodology/#standings">पूरा तरीक़ा</Link>। सुप्रीम कोर्ट के वकीलों की <Link className="link" href="/rankings/">अलग रैंकिंग</Link> है।</>} /></p>
    </section>
  );
}
