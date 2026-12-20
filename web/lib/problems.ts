/** Kinds of legal problem, in everyday words, and how each maps onto the records.
 *
 *  Supreme Court: the subject area assigned to each reported judgment (pipeline/build.py).
 *  High Courts: the case-type code at the start of the registry's case title ("BA/1234/2025 of ..."),
 *  which each court chooses for itself. The prefixes below cover the common codes seen in the data;
 *  a court that uses another code for the same kind of case will show fewer matches.
 *
 *  `info` problems are not usually started in the Supreme Court or a High Court; for those we say
 *  where they are heard instead of listing advocates. */
export type Problem = {
  id: string;
  en: string; hi: string;          // label
  enSub: string; hiSub: string;    // one line of explanation
  sc?: string;                     // Supreme Court subject area
  hc?: string[];                   // High Court case-type prefixes (matched at the start of the title)
  info?: { en: string; hi: string; links: [string, string][] };
};

export const PROBLEMS: Problem[] = [
  {
    id: "bail", en: "Bail or anticipatory bail", hi: "ज़मानत या अग्रिम ज़मानत",
    enSub: "Someone has been arrested, or fears arrest", hiSub: "किसी की गिरफ़्तारी हुई है या होने का डर है",
    sc: "Criminal law",
    hc: ["BAIL", "BA/", "B.A./", "BA1/", "ABA/", "A.B.A./", "AB/", "ABLAPL/", "BLAPL/", "NABAIL/", "CRLMB/", "CRM(NDPS)/"],
  },
  {
    id: "criminal", en: "Criminal case or FIR", hi: "आपराधिक केस या एफ़आईआर",
    enSub: "Quashing an FIR, criminal appeals and revisions", hiSub: "एफ़आईआर रद्द कराना, आपराधिक अपील और पुनरीक्षण",
    sc: "Criminal law",
    hc: ["CRL.M.C./", "CRL OP/", "CRLP/", "CRL.P/", "CRL.PETN./", "CRL.PET./", "A482/", "C528/", "NA528/", "NA529/", "CRLMC/", "CRM-M/", "CRMMO/",
      "CRL.A/", "CRL.A./", "CRL. A./", "CRA/", "CR.A/", "CRLA/", "CRL.A(J)/", "CR.A(DB)/", "CRL.REV.P./", "CRR/", "CRL.RP/", "CRLR/", "CRLRC/", "CR.R/", "CRL RC/",
      "CR. MISC./", "CR.MA/", "SCR.A/", "CRL MP/", "CRLMP/", "CR.M.P./", "CRMP/", "W.P.(CRL)/", "W.P.(CRL.)/", "WPCRL/", "CRWP/", "HCP/"],
  },
  {
    id: "property", en: "Property, land or tenancy", hi: "संपत्ति, ज़मीन या किरायेदारी",
    enSub: "Ownership, inheritance, possession, rent, land acquisition", hiSub: "मालिकाना हक़, विरासत, कब्ज़ा, किराया, भूमि अधिग्रहण",
    sc: "Land & property",
    hc: ["RSA/", "SA/", "RFA/", "FA/", "SAO/", "CRP/", "CRP(", "CR/", "LA.APP./", "LAA/", "FAO/", "RCR/", "RC.REV./"],
  },
  {
    id: "family", en: "Divorce, custody or maintenance", hi: "तलाक़, बच्चों की कस्टडी या भरण-पोषण",
    enSub: "Appeals from family courts", hiSub: "फ़ैमिली कोर्ट के फ़ैसलों पर अपील",
    hc: ["MAT", "FCA/", "F.C.A./", "FAM", "FC/", "MATA/", "MAT.APP./"],
  },
  {
    id: "service", en: "Government job, pension or transfer", hi: "सरकारी नौकरी, पेंशन या तबादला",
    enSub: "Service matters of government employees", hiSub: "सरकारी कर्मचारियों के सेवा संबंधी मामले",
    sc: "Service & labour",
    hc: ["WPS/", "WPSS/", "WP(S)/", "W.P.(S)/", "SWP/", "WPSB/", "CCP(S)/", "WRIA/", "SAW/"],
  },
  {
    id: "govt", en: "Challenge to a government decision", hi: "सरकारी फ़ैसले को चुनौती",
    enSub: "Writ petitions against the State or a public authority", hiSub: "राज्य या किसी सरकारी संस्था के ख़िलाफ़ रिट याचिका",
    sc: "Constitutional",
    hc: ["WP/", "WP(C)/", "W.P.(C)/", "WPC/", "CWP/", "CWJC/", "WPA/", "WRIC/", "WPMS/", "WA/", "LPA/", "OWP/", "CW/", "WP(MD)/", "WPMB/", "WPPIL/"],
  },
  {
    id: "accident", en: "Road accident compensation", hi: "सड़क दुर्घटना मुआवज़ा",
    enSub: "Appeals against motor accident claims tribunal awards", hiSub: "मोटर दुर्घटना दावा अधिकरण के फ़ैसलों पर अपील",
    hc: ["MAC", "MACA", "MACMA/", "MFA/"],
  },
  {
    id: "business", en: "Business, contract or arbitration", hi: "व्यापार, अनुबंध या मध्यस्थता",
    enSub: "Commercial suits and arbitration", hiSub: "वाणिज्यिक मुक़दमे और मध्यस्थता (आर्बिट्रेशन)",
    sc: "Arbitration & commercial",
    hc: ["ARB", "CS(COMM)/", "AP-COM/", "COMAP/", "COMM", "CA(COMM)/", "OMP(COMM)/"],
  },
  {
    id: "tax", en: "Tax dispute", hi: "कर (टैक्स) विवाद",
    enSub: "Income tax, GST, customs and excise", hiSub: "आयकर, जीएसटी, सीमा शुल्क और उत्पाद शुल्क",
    sc: "Tax",
    hc: ["ITA/", "TAX", "ITTA/", "STA/", "STR/", "CEA/", "VATAP/", "GSTA/"],
  },
  {
    id: "cheque", en: "Cheque bounce", hi: "चेक बाउंस",
    enSub: "Section 138, Negotiable Instruments Act", hiSub: "धारा 138, परक्राम्य लिखत अधिनियम",
    info: {
      en: "A cheque bounce complaint is filed before a Magistrate's court in the district, not in a High Court. It reaches a High Court only later, as a criminal petition or appeal, so High Court records mix these with other criminal cases. To find your district court case, use the eCourts services website.",
      hi: "चेक बाउंस की शिकायत ज़िले की मजिस्ट्रेट अदालत में दर्ज होती है, हाई कोर्ट में नहीं। यह बाद में आपराधिक याचिका या अपील के रूप में ही हाई कोर्ट पहुँचती है, इसलिए हाई कोर्ट के रिकॉर्ड में यह दूसरे आपराधिक केसों के साथ मिली रहती है। अपना ज़िला अदालत केस eCourts सेवा वेबसाइट पर देखें।",
      links: [["https://services.ecourts.gov.in/", "eCourts services (district courts)"]],
    },
  },
  {
    id: "consumer", en: "Consumer complaint", hi: "उपभोक्ता शिकायत",
    enSub: "Defective goods, poor service, unfair trade", hiSub: "ख़राब सामान, ख़राब सेवा, अनुचित व्यापार",
    info: {
      en: "Consumer complaints go to the District, State or National Consumer Disputes Redressal Commission, depending on the amount, and can be filed online without a lawyer. Courtcard does not cover the consumer commissions.",
      hi: "उपभोक्ता शिकायतें राशि के अनुसार ज़िला, राज्य या राष्ट्रीय उपभोक्ता विवाद निवारण आयोग में जाती हैं और बिना वकील के ऑनलाइन दर्ज की जा सकती हैं। Courtcard में उपभोक्ता आयोगों का रिकॉर्ड नहीं है।",
      links: [["https://edaakhil.nic.in/", "e-Daakhil: file a consumer complaint online"], ["https://consumerhelpline.gov.in/", "National Consumer Helpline (1915)"]],
    },
  },
];

export const problemById = (id: string | null) => PROBLEMS.find((p) => p.id === id) ?? null;

/** True when a High Court case title starts with one of this problem's case-type prefixes. */
export function titleMatches(p: Problem, title: string) {
  const t = title.toUpperCase();
  return (p.hc ?? []).some((x) => t.startsWith(x));
}

/** PostgREST `or=(...)` filter: title starts with any prefix (case-insensitive). */
export function hcFilter(p: Problem) {
  return `(${(p.hc ?? []).map((x) => `title.ilike."${x.replace(/"/g, "")}*"`).join(",")})`;
}
