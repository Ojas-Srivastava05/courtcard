"use client";
/** The home page's opening: a name search, then the three things most visitors come to do. */
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PROBLEMS } from "@/lib/problems";
import { T, useT } from "@/lib/i18n";
import Search from "@/components/Search";
import Term from "@/components/Term";

export default function HomeJobs({ judgments, hcCases, since }: { judgments: string; hcCases: string; since: number }) {
  const t = useT();
  return (
    <>
      <div className="max-w-[46rem]">
        <h1 className="serif text-[2rem] sm:text-[2.75rem] font-semibold leading-[1.1] text-ink">
          <T en="Look up advocates and cases in India's Supreme Court and High Courts" hi="भारत के सुप्रीम कोर्ट और हाई कोर्ट के वकील और केस देखें" />
        </h1>
        <p className="mt-4 text-ink-2 text-[17px] leading-relaxed max-w-[62ch]">
          <T en={`A free public record of who appeared in which case and how it ended: ${judgments} Supreme Court judgments since ${since} and ${hcCases} High Court cases. Not linked to any court, and nobody pays to be listed.`}
             hi={`किस केस में कौन पेश हुआ और केस कैसे ख़त्म हुआ, इसका मुफ़्त सार्वजनिक रिकॉर्ड: ${since} से सुप्रीम कोर्ट के ${judgments} फ़ैसले और हाई कोर्ट के ${hcCases} केस। किसी अदालत से जुड़ा नहीं, और सूची में आने के लिए कोई भुगतान नहीं करता।`} />
        </p>
        <div className="mt-6 max-w-lg">
          <label className="text-sm font-medium block mb-1.5" htmlFor="home-search"><T en="Search an advocate by name" hi="नाम से वकील खोजें" /></label>
          <Search id="home-search" big placeholder={t("Type a name or surname", "नाम या उपनाम लिखें")} />
        </div>
      </div>

      <h2 className="serif text-xl font-semibold mt-10"><T en="What do you need to do?" hi="आपको क्या करना है?" /></h2>
      <div className="grid lg:grid-cols-[1.35fr_1fr_1fr] gap-4 mt-3">
        <section className="card p-5 flex flex-col" aria-labelledby="job-find">
          <h3 id="job-find" className="serif text-lg font-semibold leading-snug"><T en="Find advocates who handle cases like mine" hi="मेरे जैसे केस संभालने वाले वकील खोजें" /></h3>
          <p className="text-sm text-muted mt-1"><T en="Pick the kind of problem, then the court." hi="समस्या का प्रकार चुनें, फिर अदालत।" /></p>
          <ul className="flex flex-wrap gap-2 mt-4">
            {PROBLEMS.slice(0, 8).map((p) => (
              <li key={p.id}><Link href={`/find/?p=${p.id}`} className="chip"><T en={p.en} hi={p.hi} /></Link></li>
            ))}
            <li><Link href="/find/" className="chip text-accent!"><T en="Other kinds" hi="अन्य प्रकार" /></Link></li>
          </ul>
        </section>

        <TrackJob />

        <section className="card p-5 flex flex-col" aria-labelledby="job-compare">
          <h3 id="job-compare" className="serif text-lg font-semibold leading-snug"><T en="Compare advocates" hi="वकीलों की तुलना करें" /></h3>
          <p className="text-sm text-muted mt-1 flex-1">
            <T en={<>Two advocates side by side, from the Supreme Court or any High Court, with every number explained, including the <Term k="baseline">baseline</Term>.</>}
               hi={<>सुप्रीम कोर्ट या किसी भी हाई कोर्ट के दो वकील आमने-सामने, हर आँकड़े के विवरण के साथ, <Term k="baseline">बेसलाइन</Term> समेत।</>} />
          </p>
          <Link href="/compare/" className="btn mt-4 self-start"><T en="Compare two advocates" hi="दो वकीलों की तुलना करें" /></Link>
        </section>
      </div>
      <ul className="card mt-4 grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--line-2)]">
        {([
          ["/case-time/", "How long do cases like mine take?", "मेरे जैसे केस में कितना समय लगता है?", "The usual time in each High Court, and where your case stands.", "हर हाई कोर्ट का सामान्य समय, और आपका केस कहाँ है।"],
          ["/delay/", "Is my case being delayed?", "क्या मेरे केस में देरी हो रही है?", "See who asked for each date, and what you can do. For any court.", "देखें हर तारीख़ किसने माँगी, और आप क्या कर सकते हैं। हर अदालत के लिए।"],
          ["/standings/", "Court standings", "अदालत में वकीलों की स्थिति", "Advocates by results and time together, court by court.", "परिणाम और समय मिलाकर वकीलों की स्थिति, अदालत के अनुसार।"],
        ] as const).map(([h, en, hi, sEn, sHi]) => (
          <li key={h} className="p-5"><Link href={h} className="link font-semibold"><T en={en} hi={hi} /></Link><p className="text-sm text-muted mt-1"><T en={sEn} hi={sHi} /></p></li>
        ))}
      </ul>
    </>
  );
}

function TrackJob() {
  const router = useRouter();
  const t = useT();
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  return (
    <section className="card p-5 flex flex-col" aria-labelledby="job-track">
      <h3 id="job-track" className="serif text-lg font-semibold leading-snug"><T en="Track a case" hi="केस ट्रैक करें" /></h3>
      <p className="text-sm text-muted mt-1"><T en={<>Enter the <Term k="cnr">CNR</Term> to see the orders, advocates and result.</>} hi={<>आदेश, वकील और परिणाम देखने के लिए <Term k="cnr">CNR</Term> दर्ज करें।</>} /></p>
      <form className="mt-4 flex gap-2" noValidate onSubmit={(e) => {
        e.preventDefault();
        const c = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (c.length !== 16) { setErr(t("A CNR has 16 letters and digits.", "CNR में 16 अक्षर और अंक होते हैं।")); return; }
        router.push(`/track/?cnr=${c}`);
      }}>
        <input value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} aria-label="CNR" placeholder="DLHC010012342024" spellCheck={false} autoComplete="off"
          className="h-10 px-3 text-sm uppercase placeholder:normal-case flex-1 min-w-0" aria-describedby="home-cnr-err" />
        <button className="btn btn-primary h-10"><T en="Show" hi="देखें" /></button>
      </form>
      <p id="home-cnr-err" className="text-[13px] text-neg mt-1 min-h-[1.1rem]" aria-live="polite">{err}</p>
      <Link href="/track/" className="text-sm link mt-auto"><T en="I have a case number instead" hi="मेरे पास केस नंबर है" /></Link>
    </section>
  );
}
