import Link from "next/link";
import type { Metadata } from "next";
import { getSummary } from "@/lib/data";
import { OUTCOME_LABEL, pct } from "@/lib/fmt";

export const metadata: Metadata = { title: "Methodology" };

export default function Methodology() {
  const s = getSummary();
  const base = Object.entries(s.baselines).sort();
  return (
    <article className="max-w-3xl mx-auto px-5 pt-12 text-[15px] leading-relaxed">
      <div className="eyebrow text-accent">How the numbers are made</div>
      <h1 className="serif text-4xl font-semibold mt-2 mb-6">Methodology</h1>

      <H>1. Source</H>
      <p>
        {s.judgments.toLocaleString("en-IN")} reported judgments of the Supreme Court of India from {s.years[0]} to {s.years[1]}, taken from the
        public &ldquo;Indian Supreme Court Judgments&rdquo; dataset on the AWS Open Data Registry (CC-BY-4.0), which mirrors the Court&rsquo;s
        eCourts judgment portal. Counsel were found in {s.with_counsel.toLocaleString("en-IN")} of them ({pct(s.with_counsel / s.judgments)}).
      </p>
      <Note>
        Reported judgments are a small slice of the Court&rsquo;s work. The Court disposes of tens of thousands of matters a year, mostly by short
        orders (for example, special leave petitions dismissed at admission). Those orders are not yet included, so these records over-represent
        cases the Court chose to hear in full.
      </Note>

      <H>2. Appearances and roles</H>
      <p>
        Each judgment in the Supreme Court Reports lists counsel for each party (&ldquo;Appearances for Parties&rdquo; in newer reports; a
        counsel paragraph before the judgment in older ones). A parser splits that list by side (&ldquo;for the Appellant&rdquo;, &ldquo;for
        the Respondent&rdquo;), reads designations (Sr. Adv., AOR, Solicitor General, ASG, AAG) and assigns each advocate a role:
      </p>
      <ul className="list-disc pl-5 my-3 space-y-1">
        <li><b>Law officer</b>: listed as SG, ASG, AG or AAG.</li>
        <li><b>Senior</b>: listed as a Senior Advocate in that judgment.</li>
        <li><b>Lead</b>: the first name listed for a side when no senior is listed before them.</li>
        <li><b>On brief</b>: everyone else listed for that side.</li>
      </ul>
      <p>
        Where a report says only &ldquo;for the appearing parties&rdquo;, the side is unknown: the appearance is counted, but is not scored as favourable or
        unfavourable. Of {Object.values(s.sides).reduce((a, b) => a + b, 0).toLocaleString("en-IN")} appearances,{" "}
        {(s.sides.unk ?? 0).toLocaleString("en-IN")} have no stated side.
      </p>
      <p className="mt-3">
        <b>Arguing counsel.</b> The body of a judgment usually records who made submissions (&ldquo;Mr. X, learned Senior Counsel for the
        appellants, submitted…&rdquo;). An appearance is marked <b>Argued</b> when the advocate&rsquo;s name appears in the judgment text after
        the list of appearances ({s.argued.toLocaleString("en-IN")} appearances). Where the list gave no side, the side is taken from the
        nearby phrase (&ldquo;counsel for the respondent&rdquo;) for {s.sides_inferred.toLocaleString("en-IN")} appearances. Checked against
        appearances whose side is printed, this inference was right about 90% of the time; such sides are labelled &ldquo;inferred from
        text&rdquo;. Rankings can be limited to argued judgments, which removes most of the shared-credit effect described below.
      </p>

      <H>3. Outcome for each party</H>
      <p>
        The outcome comes from the Court registry&rsquo;s disposal field (for example &ldquo;Appeal(s) allowed&rdquo;, &ldquo;Dismissed&rdquo;).
        Where it is missing or vague (&ldquo;Disposed off&rdquo;), the headnote (&ldquo;Allowing the appeal…&rdquo;) and then the operative
        paragraph are checked. Allowed = favourable to the appellant/petitioner side; dismissed = favourable to the respondent side; partly allowed =
        half each. Remands, directions, references and unclear results count as appearances only.
      </p>
      <div className="scroll-x my-4 card">
      <table className="data">
        <thead><tr><th>Outcome</th><th className="r">Judgments</th></tr></thead>
        <tbody>{Object.entries(s.outcomes).map(([k, v]) => <tr key={k}><td>{OUTCOME_LABEL[k] ?? k}</td><td className="r num">{v}</td></tr>)}</tbody>
      </table>
      </div>

      <H>4. Baseline</H>
      <p>
        An unadjusted success rate largely reflects the side an advocate represents. Across these judgments the appellant/petitioner side obtained a favourable outcome in {pct(s.side_mean.pet)} of
        scored judgments. Each outcome is therefore compared with the favourable rate usually obtained <b>by the same side in the same jurisdiction</b>, counted once
        per judgment (not once per lawyer), and smoothed toward the overall side average with 20 notional judgments:
      </p>
      <div className="scroll-x my-4 card">
      <table className="data">
        <thead><tr><th>Side</th><th>Jurisdiction</th><th className="r">Baseline favourable rate</th><th className="r">Judgments</th></tr></thead>
        <tbody>
          {base.map(([k, [p, n]]) => {
            const [side, j] = k.split("|");
            return <tr key={k}><td style={{ color: side === "pet" ? "var(--appellant)" : "var(--respondent)" }}>{side === "pet" ? "Appellant / petitioner" : "Respondent"}</td><td>{j}</td><td className="r num">{pct(p, 1)}</td><td className="r num text-muted">{n}</td></tr>;
          })}
        </tbody>
      </table>
      </div>

      <H>5. Relative to baseline</H>
      <p>
        <code className="text-accent">Δ baseline = (favourable + ½·partly favourable − Σ baseline) ÷ (scored outcomes + {s.shrink_k})</code>
      </p>
      <p className="mt-2">
        The {s.shrink_k} notional outcomes are set at the baseline, so a record of three favourable outcomes cannot outrank a record of eighty. Rankings require
        at least {s.min_ranked} scored outcomes ({s.min_area_ranked} within one subject area). The 90% range on each profile is a Wilson interval on
        the unadjusted success rate.
      </p>

      <H>6. Known limits</H>
      <ul className="list-disc pl-5 space-y-2">
        <li><b>Shared credit.</b> Every advocate listed for a side receives the result. A junior on the brief and the senior who argued share it. Profiles separate argued from listed-only appearances, and rankings can be limited to argued judgments.</li>
        <li><b>Name matching.</b> Names are matched on their letters (&ldquo;K.M. Nataraj&rdquo; = &ldquo;K M Nataraj&rdquo;). Different people with the same name are merged (flagged &ldquo;Common name&rdquo; where likely); spelling and OCR variants can split one person into two.</li>
        <li><b>Older reports</b> are scanned and OCR&rsquo;d, so some names are misread or missed.</li>
        <li><b>Subject areas</b> come from keywords in the headnote and are approximate.</li>
        <li><b>Case selection.</b> Senior and government counsel do not choose cases at random. Hard briefs lose more often; no statistic here controls for case difficulty.</li>
        <li><b>Not a measure of competence.</b> Outcomes depend on facts, law, the bench and the client far more than on counsel. Treat these numbers as a record, not a rating.</li>
      </ul>

      <H>7. Coverage, history and identity</H>
      <p>
        Every year the open dataset publishes is included, back to 1950. Reports from the 1950s to the 1990s print counsel in older forms
        (&ldquo;M. C. Setalvad, Attorney-General for India (B. Sen with him), for the appellant&rdquo;); the parser reads these, drops the
        &ldquo;Agent for&rdquo; lines that belong to the previous case on a shared page, and ignores judges&rsquo; names printed in capitals.
        Recent reports that put the label first (&ldquo;Advs. for the Appellant(s): &hellip;&rdquo;) are read too.
      </p>
      <p className="mt-3">
        Names are matched after removing honorifics, punctuation and spacing. When the same name has no appearance for {12} years or more,
        the record is split into separate profiles, one per era, and each is labelled with its years: the two are almost always different
        people. Common names can still merge contemporaries; they are flagged, and anyone can file a correction that is applied on the next
        build. No bar roll is used: the Bar Council and Advocate-on-Record rolls are not published in a reusable form.
      </p>
      <Note>
        Daily orders and records of proceedings on the Supreme Court website sit behind a captcha. Courtcard does not bypass it and so covers
        reported judgments only. Bulk access to orders can be sought from the Registry; if it is granted, the pipeline can take it as another source.
      </Note>

      <span id="high-courts" /><H>8. High Courts</H>
      <p>
        High Court figures come from the e-Courts case details in the open High Court dataset, where the registry records the advocate for
        each side and the disposal. Only allowed, dismissed and partly allowed matters are scored; &ldquo;disposed of&rdquo;, withdrawn,
        infructuous, transferred and default dismissals are shown but not scored. The baseline is the share of favourable outcomes for the same
        side, court and case type, and rankings need {30} scored outcomes. Government designations (&ldquo;G.A.&rdquo;,
        &ldquo;C.S.C.&rdquo;, &ldquo;Advocate General&rdquo;) and law firms are not treated as individual advocates.
      </p>
      <p className="mt-3">
        A second, larger High Court source is the judgments and orders themselves: the open dataset publishes the PDF of every order of
        every High Court. Every year in the dataset has been read, and new archives are read as they appear; only the first two pages of each order are
        used, where courts print the appearances (&ldquo;For the Petitioner: &hellip;&rdquo;, &ldquo;Through: &hellip;, Advocate&rdquo;,
        &ldquo;BY ADVS.&rdquo;). In a sample of 1,000 orders from all 25 High Courts, counsel were found in 83% and a side in most of those.
        Every order of a case is merged into one record by its CNR number, so an advocate&rsquo;s count is of cases, not hearings. Advocates
        are grouped by spelling within one High Court; the same person in two courts has two profiles. Outcomes come from the disposal
        recorded for the case and are scored only for allowed, dismissed and partly allowed matters. These records are published as
        static files, rebuilt weekly, and loaded on the advocate and case pages; a database holds the newest cases between rebuilds.
      </p>

      <span id="standings" /><H>9. Case times and court standings</H>
      <p>
        A High Court case&rsquo;s time runs from the registration date in the open dataset to the latest order on record, for cases with a
        recorded disposal. The <Link className="link" href="/case-time/">case times</Link> page uses cases decided in the last three years.
        Cases still pending are not counted, so the figures describe finished cases, not everyone who is waiting.
      </p>
      <p className="mt-3">The <Link className="link" href="/standings/">court standings</Link> use two measures, each against the same court:</p>
      <ul className="list-disc pl-5 space-y-2 mt-2">
        <li><b>Results.</b> The advocate&rsquo;s favourable share of scored cases, minus the usual share for the same court, case type and side: <code className="text-accent">Σ(result − usual) ÷ (scored + 15)</code>, in percentage points. A partly allowed case counts as half. Unlike on advocate pages, a case dismissed for default or non-prosecution counts as unfavourable for the side that filed it (and is not scored for the other side).</li>
        <li><b>Time.</b> For each case, the share of cases of the same court, the same case type and the same year of decision that took longer. The figure shown is the average: <code className="text-accent">(Σ share + 50 × 20) ÷ (timed cases + 20)</code>. 50 is usual; above 50 is quicker. Cases closed because no one appeared are left out, so they earn no credit for being quick.</li>
      </ul>
      <p className="mt-3">
        The place is the average of the place by results and the place by time, with equal weight. An advocate needs 20 timed cases, 10 scored
        cases and an appearance in the last three years, and a case type is used only when at least 30 cases make up the comparison. Each list
        holds up to 1,000 advocates, those with the most cases. &ldquo;Above usual&rdquo; means 2 points or more for results and 53 or more for time.
      </p>
      <p className="mt-3">
        Adjournments and single missed hearings are not used. The open dataset holds about one order per case, usually the last, so it does not show who
        asked for each date. In 96 of 112 sampled orders with a default or non-prosecution label, the text confirmed it; one Bombay label
        (&ldquo;Disposed off/Dismissed for default&rdquo;) covers many other endings and is not treated as one. Time
        also depends on the court, the other side and the case, so it is not evidence of anyone&rsquo;s conduct. Law firms are not listed. Delhi has
        no figures because the open data does not record how its cases ended. The figures are rebuilt weekly.
      </p>

      <H>10. Updates and reproducibility</H>
      <p>
        A scheduled job runs every night. It checks the open datasets for new or changed years, re-parses only those, rebuilds every
        statistic, runs the parser tests and a sanity check (a build that loses data is never published), and redeploys the site. The full
        pipeline is open source in this project&rsquo;s repository. Data last built {s.generated}.
      </p>
    </article>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="serif text-2xl font-semibold mt-10 mb-3">{children}</h2>;
}
function Note({ children }: { children: React.ReactNode }) {
  return <div className="card p-4 my-4 text-sm text-muted border-l-2" style={{ borderLeftColor: "var(--mid)" }}>{children}</div>;
}
