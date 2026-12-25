<div align="center">

<br />

# Courtcard

### A public record of advocates before the Supreme Court of India and the High Courts

Appearances, roles and case outcomes for every advocate named in **43,600 Supreme Court judgments since 1950**<br />
and **over 1.8 crore High Court cases across all 25 High Courts**, each outcome measured against a fair baseline for the side represented.<br />
<sub>Rebuilt automatically every night from the open court datasets. No one has to press a button.</sub>

<br />

[**Open the live site →**](https://courtcard-ten.vercel.app/)

<br />

[![Live](https://img.shields.io/badge/live-courtcard--ten.vercel.app-1f3a5f?style=flat-square)](https://courtcard-ten.vercel.app/)
[![Nightly update](https://github.com/Ojas-Srivastava05/courtcard/actions/workflows/update.yml/badge.svg)](https://github.com/Ojas-Srivastava05/courtcard/actions/workflows/update.yml)
[![Judgments](https://img.shields.io/badge/SC%20judgments-43%2C600-1f3a5f?style=flat-square)](#the-numbers)
[![Years](https://img.shields.io/badge/coverage-1950%E2%80%93today-1f3a5f?style=flat-square)](#the-numbers)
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
      Every Supreme Court appearance since 1950: outcomes by side, subject area, jurisdiction and role; year-by-year activity; frequent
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
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/highcourts.png" alt="High Court advocates" />
    </td>
    <td width="50%" valign="top">
      <h4>High Courts</h4>
      Every High Court: counsel are read from the judgments and orders themselves (1,83,00,000+ cases,
      every year in the open dataset), plus 7,96,960 registry cases. Search any advocate, open a profile with opponents and
      co-counsel, or open a case by its CNR number.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Court standings</h4>
      In each High Court, advocates placed by <b>results and time together</b>, each against that court's own usual figures for the
      same type of case. Winning often while cases drag is not enough.
    </td>
    <td width="50%" valign="top">
      <h4>Case times, and "Is my case being delayed?"</h4>
      How long each kind of case takes in every High Court and where your own case stands; a guide to reading the order sheet and
      the law on adjournments; and a private hearing diary, kept in the browser, that works for any court.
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
| **Supreme Court** | |
| Reported judgments analysed | **43,600** |
| Judgments with a readable counsel list | **38,921** &nbsp;(89%) |
| Recorded appearances | **3,51,436** |
| Advocate profiles (2+ appearances) | **25,045** |
| Period | **1950 – 2026** |
| **High Courts** | |
| Cases read from judgment and order PDFs | **1,83,00,000+** (counsel named in 1,26,00,000+) |
| Courts | **All 25 High Courts** |
| Names read as counsel | **17,00,000+** spellings; 4,39,000+ with three or more cases have a profile |
| Registry cases (e-Courts case details) | **7,96,960** (Allahabad, Bombay, Madhya Pradesh) |

</div>

Supreme Court outcomes come from the registry's disposal field where it is recorded, with the headnote and then
the operative paragraph as fallbacks. High Court outcomes come from the e-Courts disposal; only allowed, dismissed
and partly allowed matters are scored. The table is as of the last nightly build; the site footer always shows
the current figures.

<br />

## How a fair comparison works

```mermaid
flowchart LR
    CRON(["Nightly GitHub Action"]) --> PL["plan.py<br/><sub>which years changed upstream?</sub>"]
    PL -->|parallel jobs| SC["sc_parse.py<br/><sub>PDF → text → counsel, side,<br/>outcome, area</sub>"]
    S3[("AWS Open Data<br/>SC 1950–today · HC e-Courts")] --> SC
    S3 --> HC["hc.py<br/><sub>High Court registry</sub>"]
    S3 -->|PDF archives, newest first| HL["hc_load.py<br/><sub>HC orders → counsel</sub>"]
    HL --> DB[("Supabase Postgres<br/><sub>HC cases · advocates</sub>")]
    DB --> G
    SC --> D[("branch: data<br/><sub>parsed years</sub>")]
    D --> B["build.py<br/><sub>baselines · profiles</sub>"]
    HC --> G
    B --> G{"tests +<br/>sanity gate"}
    G -->|pass| W["next build"] --> P["AWS S3 + CloudFront<br/><sub>GitHub Pages backup</sub>"]
    G -->|fail| I["issue opened,<br/>last good site stays up"]
```

### Self-updating

[`.github/workflows/update.yml`](.github/workflows/update.yml) runs every night and on every push:

1. **Plan.** `plan.py` compares each year's upstream ETags and the parser version with what was last parsed (kept
   on the `data` branch). Only new or changed years are parsed again, so a normal night touches just the current
   year. Bumping `PARSER_VERSION` re-parses everything since 1950.
2. **Parse in parallel.** Each changed year is downloaded, converted and parsed in its own job.
3. **High Court orders.** `hc_load.py plan` lists the PDF archives not yet loaded (newest years first) and parallel
   jobs stream them, read counsel from the first two pages of each order, merge every order of a case by CNR and
   write to Postgres, stopping at a size budget under the free plan's 500 MB.
4. **Build.** High Court files that changed upstream are fetched; every statistic is rebuilt; corrections from
   `pipeline/corrections.json` are applied.
5. **Guard.** Parser tests and `check.py` must pass: a build that loses more than 2% of judgments, or counsel
   coverage, is never published.
6. **Deploy and verify.** The site goes to AWS and GitHub Pages, and a smoke test fetches key pages. If anything fails, an
   issue is opened and the previous site stays live.

**Extraction** handles every layout of the Supreme Court Reports from 1950 to today. The 1950s–90s reports print
*"M. C. Setalvad, Attorney-General for India (B. Sen with him), for the appellant"*, with the previous case's
*"Agent for…"* lines on the same page; the digital format (2024 onward) has an *Appearances for Parties* block,
and the newest reports put the label first. The classic format has counsel lines above *"The Judgment of the Court was
delivered by"*, complete with OCR margin letters, running headers and page numbers that must be cleaned away.
It also deals with:

- grouped designations such as `A, B, C, Sr. Advs.` and inline ones such as `Basant R, Sr. Adv.`;
- law-officer titles, including reports that drop the comma (`Tushar Mehta, SG Kapil Sibal`);
- *"for the appearing parties"* lists, where the side is recovered from phrases such as
  *"learned counsel for the respondent"* in the judgment body (about 91% agreement when checked against
  printed sides).

**Identity.** Names are matched after removing honorifics and punctuation. When a name has no appearance for 12+
years the record splits into one profile per era, labelled with its years. Common names are flagged, and anyone can
file a [correction](https://github.com/Ojas-Srivastava05/courtcard/issues/new?template=correction.yml) that the next
build applies.

**High Court orders.** Courts print appearances in three layouts, often mixed: role first (*"…Petitioners /
Through: Mr. X, Advocate"*, *"PETITIONER: … BY ADV X"*), label first (*"For the Petitioner : Mr. X"*,
*"Counsel for Petitioner :- X"*) and name first (*"Present: Mr. X, Advocate for the petitioners"*,
*"MS X(3206) for the Appellant(s)"*). `hc_counsel.py` handles all three and drops judges, places, designations and
prose; on a 1,000-order sample from all 25 courts it finds counsel in 83% of orders.

The same parser also writes a static, sharded JSON copy of every High Court year to S3
(`pipeline/hc_s3.py`, format in [`docs/hc-data-v1.md`](docs/hc-data-v1.md)). That copy is what lifts the
500 MB Supabase limit, and it is what the live site reads (`courtcard/hc-data/v1/`), rebuilt every Sunday on an
AWS spot instance. Postgres holds the newest cases between rebuilds and is the fallback.

**The site** is a static Next.js export on AWS (S3 and CloudFront), with a backup on GitHub Pages. The 400 busiest Supreme Court advocates get prebuilt pages;
the long tail renders in the browser from JSON. High Court profiles and cases are read from the static copy, falling back to Supabase with a
publishable key that row-level security limits to reads; the advocate list is exported to static JSON nightly.

<br />

## Run it yourself

**Requirements:** Python 3.11+, Node 22+ and `pdftotext` (from poppler).

```bash
# 1. Python environment
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt

# 2. Parse Supreme Court years (downloads each year, keeps only the parsed records)
.venv/bin/python pipeline/sc_parse.py 2020-2025 --fetch

# 3. High Courts (downloads the e-Courts case details, ~70 MB)
.venv/bin/python pipeline/hc.py

# 4. Tests, statistics, sanity gate
.venv/bin/python pipeline/test_extract.py
.venv/bin/python pipeline/build.py
.venv/bin/python pipeline/check.py

# 5. Build and preview the site
cd web && npm install && npx next build
python3 -m http.server 4321 -d out     # → http://localhost:4321
```

Or skip all of it: the parsed data for every year is on the [`data`](https://github.com/Ojas-Srivastava05/courtcard/tree/data)
branch.

<br />

## Deploy

Nothing to do: the workflow deploys to AWS and GitHub Pages after every successful build. To run it by hand, open
**Actions → Update data and deploy → Run workflow** (optionally *Re-parse every year*, or a list of years).

`web/out` is plain static files, so it also runs on any static host. Build with `NEXT_PUBLIC_BASE_PATH` unset for a
domain root; [`deploy/aws.sh`](deploy/aws.sh) puts it on S3 + CloudFront.

<br />

## Repository layout

```text
courtcard/
├── .github/workflows/update.yml   nightly plan → parallel parse → build → gate → deploy → smoke test
│                 pace.yml     weekly case times and court standings → branch hc-pace
├── pipeline/
│   ├── plan.py           which years changed upstream (ETags) or need the new parser
│   ├── sc_parse.py       one Supreme Court year → data/parsed/sc/<year>.jsonl.gz
│   ├── extract.py        counsel, side, role, jurisdiction, subject area, outcome (1950–today layouts)
│   ├── hc.py             High Court advocates from e-Courts case details
│   ├── hc_counsel.py     counsel from High Court judgment and order PDFs (all layouts)
│   ├── hc_load.py        stream HC PDF archives → Supabase, newest first, within a size budget
│   ├── hc_s3.py          HC orders → static sharded JSON in S3 (see docs/hc-data-v1.md)
│   ├── hc_pace.py        case times and court standings from the static dataset + registration dates
│   ├── build.py          baselines, era disambiguation, profiles, opposing counsel → JSON
│   ├── check.py          sanity gate: never publish a build that lost data
│   ├── corrections.json  manual merges and exclusions, applied on every build
│   ├── test_extract.py   parser tests across all report layouts
│   ├── causelists/       daily cause lists from High Courts that publish them openly
│   └── sample.py, eval_sample.py   per-decade samples to measure extraction coverage
├── web/                  Next.js App Router · static export · Tailwind
│   ├── app/              home · rankings · advocates · high-courts · compare · cause lists · guide · methodology · about
│   ├── components/       profile views, case lists, rankings, comparison, search, guide
│   └── lib/              data loading, formatting, link helpers
├── deploy/aws.sh         optional S3 + CloudFront deploy
├── infra/hc-data/        EC2 batch, budget guard and weekly refresh for the static HC dataset
├── infra/guide/          Lambda guide chatbot (see infra/guide/README.md)
└── docs/                 research notes, hc-data-v1.md, cause-lists.md, and screenshots
```

Generated data (`web/data`, `web/public/data`) and downloads (`data/`) are git-ignored; parsed records live on
the `data` branch.

<br />

## Principles

Courtcard publishes facts about professionals by name, so it holds itself to a few rules:

- **Every figure is traceable.** Each number on a profile links to the judgments behind it.
- **Context before ranking.** No raw win-rate leaderboards; every comparison is adjusted for the side represented.
- **No small-sample verdicts.** Short records are visibly marked and pulled toward zero.
- **Neutral language.** Outcomes are *favourable* or *unfavourable to the client*, never labels about the advocate.
- **Independent.** No paid placement, badges or features for advocates, and no commentary on judges.
- **Correctable.** Errors such as merged names or a wrong side can be reported with the correction form; fixes apply on the next nightly build.

<br />

## Known limits and roadmap

> [!NOTE]
> Reported judgments are about 1–2% of the Court's disposals (about 700–1,000 a year, against about 65,000). Figures
> describe that reported slice, not an advocate's whole practice.

- [x] Counsel extraction for every report layout, **1950 to today** (89% of a 23-year sample; tested in CI)
- [x] Side-and-jurisdiction baselines with shrinkage and Wilson intervals
- [x] Arguing-counsel detection and side recovery from the judgment body
- [x] Profiles, rankings, comparison, opposing and co-counsel networks
- [x] **Updates itself every night**: only changed years are re-parsed; tests and a sanity gate guard every deploy
- [x] **All 25 High Courts**, with counsel read from the judgments and orders themselves, loaded nightly into Postgres
      newest years first; plus e-Courts registry records for Allahabad, Bombay and Madhya Pradesh
- [x] **Every High Court year** in the open dataset, as a static copy on S3 (`docs/hc-data-v1.md`), rebuilt weekly
- [x] **Name disambiguation**: era splitting for names reused decades apart, common-name flags, a public correction
      form and `corrections.json`
- [x] **Open High Court cause lists** for courts that publish the daily list without a captcha or login, starting
      with Telangana, Gauhati and Sikkim (`docs/cause-lists.md`)
- [x] **Court standings and case times** (`pipeline/hc_pace.py`): results and time together, by court and kind of case, rebuilt weekly
      (not Delhi: the open data does not record how its cases ended)
- [x] **Guide chatbot** (`infra/guide`); the site shows it when `GUIDE_URL` is set
- [ ] **Adjournments and missed appearances.** The open High Court data holds about one order per case, so who asked for each date cannot
      be counted fairly. It needs bulk access to daily order sheets.
- [ ] **District courts.** Their records are open case by case behind a captcha, not in bulk; the hearing diary covers them for now.
- [ ] **Daily orders and records of proceedings from sci.gov.in.** These sit behind a captcha, and Courtcard will not
      bypass it. The pipeline is ready to take them as another source if the Registry grants bulk access.
- [ ] **Bar Council and Advocate-on-Record rolls.** Not published in a reusable form; if they are, they would replace
      the era heuristic with real enrolment data.

<br />

## Data and credits

- **Judgments and metadata:** the [Indian Supreme Court Judgments](https://registry.opendata.aws/indian-supreme-court-judgments/)
  and [Indian High Court Judgments](https://registry.opendata.aws/indian-high-court-judgments/) datasets on the AWS Open
  Data Registry, licensed **CC BY 4.0**. The judgments themselves are public court records.
- **Code:** [MIT](LICENSE).

Courtcard is an independent reference built from public records. It is not affiliated with any court or the Bar Council of India, and nothing on it is legal advice or a recommendation of any advocate.

<br />

<div align="center">
<sub>Built from public records · updated nightly · <a href="https://courtcard-ten.vercel.app/">courtcard-ten.vercel.app</a></sub>
</div>
