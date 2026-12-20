/** Plain-language definitions shown in tooltips (<Term>) and on /help/. */
export type Entry = { term: string; en: string; hi: string };

export const GLOSSARY: Record<string, Entry> = {
  cnr: {
    term: "CNR",
    en: "Case Number Record: a 16-character code (for example DLHC010012342024) that every court in India gives a case when it is filed. It never changes, so it is the surest way to find a case. It is printed on the first page of court orders and shown on the eCourts website.",
    hi: "केस नंबर रिकॉर्ड: 16 अक्षरों का एक कोड (जैसे DLHC010012342024), जो भारत की हर अदालत केस दर्ज होने पर देती है। यह कभी नहीं बदलता, इसलिए केस ढूँढ़ने का यह सबसे भरोसेमंद तरीका है। यह आदेश के पहले पन्ने पर और eCourts वेबसाइट पर लिखा होता है।",
  },
  caseNumber: {
    term: "Case number",
    en: "The number the court registry gives a case, written as type/number/year, for example WP(C)/1234/2024. The type is a short code for the kind of case (WP is a writ petition, BA a bail application, RSA a second appeal).",
    hi: "अदालत की रजिस्ट्री द्वारा दिया गया नंबर, जैसे WP(C)/1234/2024 — प्रकार/नंबर/वर्ष। प्रकार केस की किस्म बताता है (WP रिट याचिका, BA ज़मानत अर्ज़ी, RSA दूसरी अपील)।",
  },
  baseline: {
    term: "Baseline",
    en: "How often lawyers on the same side usually get a favourable result. In the Supreme Court most appeals that reach a full hearing are allowed, so lawyers for the side that filed tend to have high success rates whoever they are. The baseline is that usual rate, so a record can be read fairly.",
    hi: "एक ही पक्ष के वकीलों को आम तौर पर कितनी बार अनुकूल परिणाम मिलता है। सुप्रीम कोर्ट में पूरी सुनवाई तक पहुँचने वाली ज़्यादातर अपीलें स्वीकार होती हैं, इसलिए अपील करने वाले पक्ष के वकीलों की सफलता दर अपने-आप ऊँची दिखती है। बेसलाइन यही सामान्य दर है।",
  },
  relative: {
    term: "Relative to baseline",
    en: "The difference, in percentage points, between an advocate's success rate and the baseline for the sides they appeared for, adjusted so that a handful of cases cannot produce an extreme figure. +5 means 5 points above the usual rate; 0 means about the usual rate. It describes past results, not skill, and it is not a recommendation.",
    hi: "वकील की सफलता दर और उनके पक्ष की बेसलाइन के बीच का अंतर (प्रतिशत अंकों में), इस तरह समायोजित कि कुछ ही केसों से कोई अतिशय आँकड़ा न बने। +5 का अर्थ सामान्य दर से 5 अंक ऊपर; 0 का अर्थ लगभग सामान्य। यह पिछले परिणाम बताता है, योग्यता नहीं, और यह कोई सिफ़ारिश नहीं है।",
  },
  success: {
    term: "Success rate",
    en: "Of the cases with a clear result, the share that went the way of this advocate's client. A partly allowed result counts as half. Cases closed without a clear winner (withdrawn, disposed of, sent back) are left out.",
    hi: "जिन केसों का स्पष्ट परिणाम आया, उनमें से कितने इस वकील के मुवक्किल के पक्ष में गए। आंशिक रूप से स्वीकार को आधा गिना जाता है। बिना स्पष्ट परिणाम वाले केस (वापस लिए गए, निपटाए गए, वापस भेजे गए) नहीं गिने जाते।",
  },
  scored: {
    term: "Scored outcome",
    en: "A case whose final order says allowed, dismissed or partly allowed, and where we can tell which side the advocate was on. Only these count towards a success rate.",
    hi: "ऐसा केस जिसके अंतिम आदेश में स्वीकार, ख़ारिज या आंशिक रूप से स्वीकार लिखा हो, और जिसमें पता हो कि वकील किस पक्ष के थे। सफलता दर में केवल यही गिने जाते हैं।",
  },
  appearance: {
    term: "Appearance",
    en: "A case in which the advocate is named as counsel for a party. Several advocates may appear for the same party; they all share that party's result.",
    hi: "ऐसा केस जिसमें वकील किसी पक्ष के अधिवक्ता के रूप में दर्ज हैं। एक पक्ष के लिए कई वकील हो सकते हैं; सभी का परिणाम वही गिना जाता है।",
  },
  allowed: {
    term: "Allowed",
    en: "The court accepted the petition or appeal: the person who filed it got what they asked for, at least in part of this order.",
    hi: "अदालत ने याचिका या अपील स्वीकार की: दायर करने वाले को वह मिला जो उन्होंने माँगा था।",
  },
  dismissed: {
    term: "Dismissed",
    en: "The court rejected the petition or appeal. The person who filed it did not get what they asked for.",
    hi: "अदालत ने याचिका या अपील ख़ारिज की। दायर करने वाले को वह नहीं मिला जो उन्होंने माँगा था।",
  },
  disposed: {
    term: "Disposed of",
    en: "The court closed the case. This can mean many things (settled, withdrawn, sent to another forum, decided on terms), so it is not counted as a win or a loss.",
    hi: "अदालत ने केस बंद कर दिया। इसका मतलब कई बातें हो सकती हैं (समझौता, वापसी, किसी और मंच पर भेजना), इसलिए इसे जीत या हार नहीं गिना जाता।",
  },
  petitioner: {
    term: "Petitioner / appellant",
    en: "The side that filed the case or the appeal. The other side is the respondent.",
    hi: "वह पक्ष जिसने केस या अपील दायर की। दूसरा पक्ष प्रतिवादी (रिस्पॉन्डेंट) कहलाता है।",
  },
  senior: {
    term: "Senior Advocate",
    en: "A title the Supreme Court or a High Court confers on some advocates. Senior Advocates argue cases but are instructed through another advocate.",
    hi: "सुप्रीम कोर्ट या हाई कोर्ट द्वारा कुछ अधिवक्ताओं को दी जाने वाली उपाधि। वरिष्ठ अधिवक्ता बहस करते हैं, पर किसी दूसरे अधिवक्ता के माध्यम से।",
  },
  order: {
    term: "Order",
    en: "A written direction of the court on a date of hearing. A case usually has many orders (notice issued, adjourned, interim relief) before a final judgment.",
    hi: "सुनवाई की तारीख़ पर अदालत का लिखित निर्देश। अंतिम फ़ैसले से पहले एक केस में आम तौर पर कई आदेश होते हैं (नोटिस, स्थगन, अंतरिम राहत)।",
  },
  legalAid: {
    term: "Free legal aid",
    en: "Under the Legal Services Authorities Act, 1987, women, children, members of Scheduled Castes and Tribes, people in custody, people with disabilities, victims of disasters, industrial workers and people below an income limit can get a lawyer free of charge through the Legal Services Authorities.",
    hi: "विधिक सेवा प्राधिकरण अधिनियम, 1987 के तहत महिलाएँ, बच्चे, अनुसूचित जाति/जनजाति के सदस्य, हिरासत में लोग, दिव्यांगजन, आपदा पीड़ित, औद्योगिक श्रमिक और तय आय से कम आय वाले लोग विधिक सेवा प्राधिकरण के माध्यम से मुफ़्त वकील पा सकते हैं।",
  },
};
