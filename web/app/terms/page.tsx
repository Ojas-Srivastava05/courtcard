import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of use" };

export default function Page() {
  return (
    <article className="max-w-3xl mx-auto px-5 py-10 leading-relaxed">
      <div className="eyebrow">Terms</div>
      <h1 className="serif text-4xl font-semibold mt-1 mb-6">Terms of use</h1>
      <ol className="list-decimal pl-5 space-y-3">
        <li><b>What this is.</b> Courtcard is an independent statistical summary of public court records. It is not affiliated with any court, the
          Bar Council of India or any Bar association.</li>
        <li><b>Not advice, not a rating.</b> Nothing here is legal advice, a recommendation of any advocate, or an assessment of professional
          competence. Outcomes depend on the merits of a case, not only on counsel. Do not choose or reject an advocate on these figures alone.</li>
        <li><b>Accuracy.</b> Names, sides and outcomes are read automatically from published reports and registry entries and can be wrong. Always
          check the linked judgment. Report errors with the correction form.</li>
        <li><b>No paid placement.</b> Courtcard does not accept payment from advocates or firms for inclusion, position, badges or removal.</li>
        <li><b>Reuse.</b> The data is published under CC BY 4.0 with attribution; the code is MIT-licensed.</li>
      </ol>
    </article>
  );
}
