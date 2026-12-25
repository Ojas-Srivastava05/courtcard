import type { Metadata } from "next";
import summary from "@/data/summary.json";
import hc from "@/data/hc_summary.json";
import { BASE } from "@/lib/links";

export const metadata: Metadata = { title: "Open data", description: "Download Courtcard's advocate statistics and judgment index (CC BY 4.0)." };

const files = [
  ["advocates.csv", "Supreme Court advocates", "One row per profile: years active, appearances, favourable / unfavourable / partly favourable outcomes, success rate, adjusted difference from baseline and tags."],
  ["judgments.csv", "Supreme Court judgments", "One row per reported judgment since 1950: date, title, citations, disposal, outcome, subject area, and the counsel for each side, with a link to the official PDF."],
];

export default function Page() {
  return (
    <div className="max-w-4xl mx-auto px-5 py-10">
      <div className="eyebrow">Open data</div>
      <h1 className="serif text-4xl font-semibold mt-1">Download the data</h1>
      <p className="text-ink-2 mt-3">
        Everything on Courtcard is derived from open court records and is free to reuse under the same licence as its sources,{" "}
        <a className="link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.
        Please credit &ldquo;Courtcard&rdquo; and the Indian Supreme Court and High Court Judgments datasets. Files are regenerated every night;
        last update {summary.generated}.
      </p>
      <div className="grid gap-4 mt-8">
        {files.map(([f, title, body]) => (
          <a key={f} href={`${BASE}/downloads/${f}`} download className="card p-5 hover:border-accent transition block">
            <div className="flex justify-between items-baseline gap-4">
              <span className="serif text-lg font-semibold">{title}</span>
              <code className="text-xs text-muted">{f}</code>
            </div>
            <p className="text-sm text-muted mt-1">{body}</p>
          </a>
        ))}
        <a href={`${BASE}/data/hc/index.json`} className="card p-5 hover:border-accent transition block">
          <div className="flex justify-between items-baseline gap-4">
            <span className="serif text-lg font-semibold">High Court advocates</span><code className="text-xs text-muted">data/hc/index.json</code>
          </div>
          <p className="text-sm text-muted mt-1">{hc.profiles.toLocaleString("en-IN")} profiles as JSON arrays: slug, name, court, appearances, favourable, unfavourable, partly, adjusted difference, success rate, last year seen.</p>
        </a>
      </div>
      <h2 className="serif text-2xl font-semibold mt-12 mb-3">Machine-readable endpoints</h2>
      <ul className="text-sm text-ink-2 space-y-2 list-disc pl-5">
        <li><code>/data/adv/&lt;slug&gt;.json</code>: a full advocate profile, including every judgment.</li>
        <li><code>/data/j/&lt;year&gt;.json</code>: every judgment of a year with its counsel.</li>
        <li><code>/data/cases.json</code>: the judgment search index.</li>
        <li><code>/data/pace/index.json</code>: how long High Court cases take, by court and kind of case; <code>/data/pace/standings-&lt;court&gt;-&lt;kind&gt;.json</code>: court standings.</li>
        <li><code>/data/causelists/index.json</code>: open High Court cause lists on hand, with one file per court and date.</li>
        <li><code>/feed.xml</code>: RSS feed of newly added judgments.</li>
        <li>The parsed source records for every year are on the <a className="link" href="https://github.com/Ojas-Srivastava05/courtcard/tree/data" target="_blank" rel="noopener noreferrer"><code>data</code> branch</a> of the repository.</li>
      </ul>
    </div>
  );
}
