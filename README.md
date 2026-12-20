<div align="center">

<br />

# Courtcard

### A public record of advocates before the Supreme Court of India

Appearances, roles and case outcomes for every advocate named in **8,756 reported judgments**,<br />
each outcome measured against a fair baseline for the side represented.

<br />

[**Open the live site →**](https://courtcard-ten.vercel.app)

<br />

[![Live](https://img.shields.io/badge/live-courtcard--ten.vercel.app-1f3a5f?style=flat-square)](https://courtcard-ten.vercel.app)
[![Judgments](https://img.shields.io/badge/judgments-8%2C756-1f3a5f?style=flat-square)](#the-numbers)
[![Years](https://img.shields.io/badge/coverage-2015%E2%80%932025-1f3a5f?style=flat-square)](#the-numbers)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)](web/)
[![Python](https://img.shields.io/badge/pipeline-Python-3776AB?style=flat-square&logo=python&logoColor=white)](pipeline/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-6b7280?style=flat-square)](LICENSE)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-6b7280?style=flat-square)](#data-and-credits)

<br />

<img src="docs/images/home.png" alt="Courtcard home page" width="880" />

</div>

<br />

## Contents

- [Why Courtcard](#why-courtcard)
- [What you can do with it](#what-you-can-do-with-it)
- [The numbers](#the-numbers)
- [How a fair comparison works](#how-a-fair-comparison-works)
- [How it is built](#how-it-is-built)
- [Run it yourself](#run-it-yourself)
- [Deploy](#deploy)
- [Repository layout](#repository-layout)
- [Principles](#principles)
- [Known limits and roadmap](#known-limits-and-roadmap)
- [Data and credits](#data-and-credits)

<br />

## Why Courtcard

Every judgment of the Supreme Court of India names the advocates who appeared in it. Taken together, those
lists are a remarkable public record of who argues what, for whom and with what result. They have never been
easy to read as a whole.

Courtcard turns them into a clean, searchable reference: one page per advocate, with every figure linked back
to the judgment it came from.

> [!IMPORTANT]
> **A raw "win rate" is misleading.** Reported judgments are mostly matters the Court admitted for a full hearing,
> and most such appeals are allowed. Counsel for appellants obtain a favourable outcome in about **63%** of scored
> cases and counsel for respondents in about **37%**, whoever they are. Courtcard measures every outcome **against
> that baseline**, so an advocate who mostly defends is not penalised for the side they sit on.

<br />

## What you can do with it

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>Advocate profiles</h4>
      Appearances, outcomes by side, subject area, jurisdiction and role; year-by-year activity; frequent
      opposing and co-counsel; and a filterable list of every judgment, each linking to the official PDF.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/profile.png" alt="Advocate profile" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/rankings.png" alt="Rankings" />
    </td>
    <td width="50%" valign="top">
      <h4>Rankings</h4>
      Ranked by outcomes relative to baseline, never by raw percentages. Filter by subject area, Senior
      Advocates only, government counsel excluded, recent activity, or only judgments in which the advocate is
      named as having argued.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Compare advocates</h4>
      Two records side by side, plus every reported judgment in which they appeared for opposing parties and
      how each one ended.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/compare.png" alt="Compare advocates" />
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/mobile.png" alt="Profile on mobile" width="260" /><br />
  <sub>Responsive down to phone widths.</sub>
</p>

<br />

## The numbers

<div align="center">

| | |
|:--|--:|
| Reported judgments analysed | **8,756** |
| Judgments with a readable counsel list | **8,199** &nbsp;(94%) |
| Recorded appearances | **1,30,450** |
| Distinct advocates named | **30,019** |
| Advocate profiles (2+ appearances) | **12,446** |
| Appearances named as *arguing* in the judgment body | **9,262** |
| Period | **2015 – 2025** |

</div>

Outcomes come from the court registry's disposal field for 91% of judgments, with the headnote and then the
operative paragraph as fallbacks.

<br />

## How a fair comparison works

```mermaid
flowchart LR
    A["Judgment<br/><sub>side · jurisdiction · outcome</sub>"] --> B["Baseline<br/><sub>P(favourable | side, jurisdiction)</sub>"]
    A --> C["Actual result<br/><sub>favourable = 1 · partly = ½ · unfavourable = 0</sub>"]
    B --> D["Difference<br/><sub>actual − baseline</sub>"]
    C --> D
    D --> E["Sum over all judgments<br/><sub>÷ (scored + 15)</sub>"]
    E --> F["Relative to baseline<br/><sub>shrunk toward 0 for short records</sub>"]
```

| Term | Meaning |
|:--|:--|
| **Appearance** | An advocate named for a party in a judgment's list of counsel. |
| **Role** | *Law officer* (AG / SG / ASG / AAG), *Senior* (designated in that judgment), *Lead* (first named for the side) or *On brief*. |
| **Argued** | The advocate is also named in the body of the judgment, which usually means they addressed the Bench. |
| **Outcome** | Allowed is favourable to the appellant or petitioner, dismissed to the respondent; partly allowed counts as half. Remands and other disposals are shown but not scored. |
| **Baseline** | The usual rate of favourable outcomes for that side and jurisdiction, smoothed toward the side average. |
| **Relative to baseline** | `(favourable + ½·partly − Σ baseline) / (scored + 15)`. The `+15` pulls short records toward zero so that a 3-for-3 newcomer does not top the table. |
| **Interval** | A 90% Wilson interval on the success rate, shown on every profile. |

Rankings require at least **15 scored outcomes** (8 within a subject area). The full write-up, with every
limitation, is on the site's [methodology page](https://courtcard-ten.vercel.app/methodology/).

<br />

## How it is built

```mermaid
flowchart LR
    S3[("AWS Open Data<br/>SC judgments<br/><sub>PDF + metadata</sub>")] -->|fetch.sh| T["Plain text<br/><sub>pdftotext</sub>"]
    T -->|extract.py| P["Counsel · side · role<br/>jurisdiction · area · outcome"]
    P -->|build.py| J["JSON<br/><sub>index · profiles · search</sub>"]
    J -->|next build| W["Static site<br/><sub>2,800 prebuilt pages</sub>"]
    W --> V["Any static host<br/><sub>Vercel · S3 + CloudFront</sub>"]
```

**Extraction** handles both layouts of the Supreme Court Reports. The digital format (2024 onward) has an
*Appearances for Parties* block. The classic format has counsel lines above *"The Judgment of the Court was
delivered by"*, complete with OCR margin letters, running headers and page numbers that must be cleaned away.
It also deals with:

- grouped designations such as `A, B, C, Sr. Advs.` and inline ones such as `Basant R, Sr. Adv.`;
- law-officer titles, including reports that drop the comma (`Tushar Mehta, SG Kapil Sibal`);
- *"for the appearing parties"* lists, where the side is recovered from phrases such as
  *"learned counsel for the respondent"* in the judgment body (about 91% agreement when checked against
  printed sides).

**The site** is a fully static Next.js export. Advocates with 10 or more appearances get prebuilt pages; the long
tail renders in the browser from the same JSON, and long case lists load on demand. The whole site is about
600 MB of plain files with no server and no database.

<br />

## Run it yourself

**Requirements:** Python 3.11+, Node 22+, `pdftotext` (from poppler) and `curl`. The full download is about 4 GB;
PDFs are deleted after text extraction, which keeps about 10% of the size.

```bash
# 1. Python environment
python3 -m venv .venv && .venv/bin/pip install pandas pyarrow

# 2. Download and extract judgments (years, parallel workers)
pipeline/fetch.sh 2015 2025 4

# 3. Check the parser
.venv/bin/python pipeline/test_extract.py

# 4. Build the statistics (writes web/data and web/public/data)
.venv/bin/python pipeline/build.py

# 5. Build the site
cd web && npm install && npx next build

# 6. Preview
python3 -m http.server 4321 -d out     # → http://localhost:4321
```

<br />

## Deploy

`web/out` is plain static files and runs on any static host.

<table>
  <tr>
    <td><b>Vercel</b></td>
    <td><code>cd web/out && vercel deploy --prod --archive=tgz</code></td>
  </tr>
  <tr>
    <td><b>AWS</b></td>
    <td><code>deploy/aws.sh</code> &nbsp;creates a private S3 bucket behind CloudFront (Origin Access Control, HTTPS,
    directory-index rewrite) and syncs the site. Re-running it only uploads what changed.</td>
  </tr>
</table>

<br />

## Repository layout

```text
courtcard/
├── pipeline/
│   ├── fetch.sh          download judgments + metadata, extract text (parallel)
│   ├── extract.py        counsel, side, role, jurisdiction, subject area, outcome
│   ├── build.py          baselines, per-advocate records, opposing counsel → JSON
│   └── test_extract.py   parser tests across both report layouts
├── web/                  Next.js App Router · static export · Tailwind
│   ├── app/              home · rankings · advocates/[slug] · advocate/?id= · compare · methodology · about
│   ├── components/       profile view, case list, rankings, comparison, search
│   └── lib/              data loading, formatting, link helpers
├── deploy/aws.sh         S3 + CloudFront deploy
└── docs/
    ├── FEASIBILITY.md    research: data sources, law, competitors, roadmap
    └── images/           screenshots used here
```

Generated data (`web/data`, `web/public/data`) and downloads (`data/`) are git-ignored; rebuild them with
the commands above.

<br />

## Principles

Courtcard publishes facts about professionals by name, so it holds itself to a few rules:

- **Every figure is traceable.** Each number on a profile links to the judgments behind it.
- **Context before ranking.** No raw win-rate leaderboards; every comparison is adjusted for the side represented.
- **No small-sample verdicts.** Short records are visibly marked and pulled toward zero.
- **Neutral language.** Outcomes are *favourable* or *unfavourable to the client*, never labels about the advocate.
- **Independent.** No paid placement, badges or features for advocates, and no commentary on judges.
- **Correctable.** Errors such as merged names or a wrong side can be reported from the About page.

<br />

## Known limits and roadmap

> [!NOTE]
> Reported judgments are about 1–2% of the Court's disposals (about 700–1,000 a year, against about 65,000). Figures
> describe that reported slice, not an advocate's whole practice.

- [x] Counsel extraction for both report layouts, 2015–2025
- [x] Side-and-jurisdiction baselines with shrinkage and Wilson intervals
- [x] Arguing-counsel detection and side recovery from the judgment body
- [x] Profiles, rankings, comparison, opposing and co-counsel networks
- [ ] Final orders and records of proceedings from sci.gov.in (much wider coverage) via bulk access or a
      polite, rate-limited crawler that never bypasses captchas
- [ ] Earlier years (the dataset goes back to 1950)
- [ ] Name disambiguation for common names, using Bar Council and AOR rolls
- [ ] High Court coverage

<br />

## Data and credits

- **Judgments and metadata:** the [Indian Supreme Court Judgments](https://registry.opendata.aws/indian-supreme-court-judgments/)
  dataset on the AWS Open Data Registry, licensed **CC BY 4.0**. The judgments themselves are public court records.
- **Code:** [MIT](LICENSE).

Courtcard is an independent reference built from public records. It is not affiliated with the Supreme Court of
India or the Bar Council of India, and nothing on it is legal advice or a recommendation of any advocate.

<br />

<div align="center">
<sub>Built from public records · <a href="https://courtcard-ten.vercel.app">courtcard-ten.vercel.app</a></sub>
</div>
