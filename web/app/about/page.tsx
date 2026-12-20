import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "About & corrections" };

// TODO(owner): replace with the real grievance officer and contact before launch.
const CORRECTIONS_URL = "https://github.com/Ojas-Srivastava05/courtcard/issues/new?template=correction.yml";

export default function About() {
  return (
    <article className="max-w-3xl mx-auto px-5 pt-12 text-[15px] leading-relaxed">
      <div className="eyebrow text-accent">About</div>
      <h1 className="serif text-4xl font-semibold mt-2 mb-6">About &amp; corrections</h1>

      <p>
        Courtcard is an independent statistical record built from public judgments of the Supreme Court of India. It counts who appeared, for
        which side, and how the judgment came out, and compares each result with what is usual for that side and type of case.
      </p>

      <h2 className="serif text-2xl font-semibold mt-10 mb-3">What it is not</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>It is <b>not</b> a rating of any advocate&rsquo;s ability, integrity or professional conduct.</li>
        <li>It is <b>not</b> advertising or a referral service. No advocate can pay to appear, rank higher or be featured, and Courtcard does not accept listings from advocates.</li>
        <li>It is <b>not</b> legal advice, and it is not affiliated with the Supreme Court of India, the Bar Council of India or any bar association.</li>
        <li>It does <b>not</b> comment on judges. Bench names appear only as part of the case record.</li>
      </ul>

      <h2 className="serif text-2xl font-semibold mt-10 mb-3">Request a correction</h2>
      <p>
        Names are read automatically from the reports and mistakes happen: misspellings, two people merged under one name, a wrong side, or a
        misread outcome. If something about you or a case is wrong,{" "}
        <a className="link" href={CORRECTIONS_URL} target="_blank" rel="noopener noreferrer">file a correction</a> with the profile link and the
        judgment citation. Corrections are reviewed against the published judgment, recorded in <code>pipeline/corrections.json</code> and
        applied automatically in the next daily build. Advocates may also ask for name variants to be merged or
        split.
      </p>

      <h2 className="serif text-2xl font-semibold mt-10 mb-3">Grievance officer</h2>
      <p className="text-muted">
        Name and contact of the grievance officer, as required by the IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021,
        to be published here before public launch.
      </p>

      <h2 className="serif text-2xl font-semibold mt-10 mb-3">Data &amp; licence</h2>
      <p>
        Judgment texts and metadata: &ldquo;Indian Supreme Court Judgments&rdquo;, AWS Open Data Registry, licensed CC-BY-4.0 and sourced from the
        Supreme Court of India&rsquo;s eCourts judgment portal. Each case links to the original judgment PDF. See the{" "}
        <Link className="link" href="/methodology/">methodology</Link> for how every number is computed.
      </p>
    </article>
  );
}
