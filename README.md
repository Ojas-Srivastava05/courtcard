# Courtcard

A public-record reference of advocates before the **Supreme Court of India**: appearances, roles and case outcomes
from reported judgments, with each outcome **measured against a baseline for the side represented**.

Current build: **8,756 judgments (2015–2025)**, 130,448 appearances, 30,023 advocates named, 12,446 profiles.

> Unadjusted success rates mislead: in reported judgments the appellant/petitioner side obtains a favourable outcome
> in about 63% of scored cases. Courtcard compares every outcome with the usual rate for that side and jurisdiction,
> adjusts short records toward zero, and links every figure to the judgment PDFs behind it.

## What's in the repo

```
pipeline/
  fetch.sh          download judgments + metadata from the AWS Open Data mirror (CC-BY-4.0), extract text
  extract.py        counsel / side / role / jurisdiction / subject area / outcome extraction
  build.py          appearances -> per-advocate stats, baselines, head-to-head -> JSON for the site
  test_extract.py   parser tests on both report layouts
web/                Next.js (App Router) static site, output: "export"
  app/              home, rankings, advocates/[slug] (prebuilt, 10+ appearances), advocate/?id= (long tail),
                    compare, methodology, about
  data/             summary.json, index.json        (generated, git-ignored)
  public/data/      adv/<slug>.json, search.json    (generated, git-ignored; fetched client-side)
docs/FEASIBILITY.md research: data sources, law, competitors, roadmap
```

## Run it

Requirements: Python 3.11+, Node 22+, `pdftotext` (poppler), `curl`. About 4 GB of download for 2015–2025.
Downloaded PDFs are deleted after text extraction (text is about 10% of the size).

```bash
python3 -m venv .venv && .venv/bin/pip install pandas pyarrow
pipeline/fetch.sh 2015 2025 4          # years, parallel workers
.venv/bin/python pipeline/test_extract.py
.venv/bin/python pipeline/build.py     # writes web/data and web/public/data
cd web && npm install && npx next build   # static site in web/out
python3 -m http.server 4321 -d out     # preview at http://localhost:4321
```

`web/out` is plain static files (~600 MB, ~24k files, mostly the per-advocate JSON): deploy to any static host
(Vercel, Netlify, S3 + CloudFront, nginx). Profiles with fewer than 10 appearances are rendered in the browser
(`STATIC_MIN` in `web/lib/links.ts`) to keep the export small.

## How the stats work

* **Appearance**: an advocate named for a side in a judgment's counsel list. Roles: law officer (SG/ASG/AG/AAG),
  senior (Sr. Adv. in that judgment), lead (first named for the side), on brief.
* **Argued**: the advocate is named in the judgment body after the appearances list. The same pass recovers the
  side for "for the appearing parties" lists from phrases like "learned counsel for the respondent" (~91% agreement
  when checked against printed sides).
* **Outcome**: from the registry's disposal field, falling back to the headnote and then the operative paragraph.
  Allowed is favourable to the appellant/petitioner side, dismissed to the respondent; partly allowed counts as half.
* **Baseline**: P(favourable | side, jurisdiction), estimated once per judgment and smoothed toward the side mean.
* **Relative to baseline** = (favourable + ½·partly − Σ baseline) / (scored + 15). Rankings need 15 scored outcomes.
* **Opposing counsel**: lead, senior, arguing and law-officer counsel on opposite sides of a scored judgment.

See `/methodology` on the site for the full write-up and the known limits.

## Known limits / roadmap

1. **Coverage**: reported judgments only (~700–1,000 a year, against ~65,000 disposals). Next step: final orders
   and records of proceedings from sci.gov.in, which also list counsel. Use registry bulk access or a polite,
   rate-limited crawler, and never bypass captchas.
2. **Identity**: names are matched on letters only. Next step: resolve against the official AOR and Senior
   Advocate lists, and add a manual merge/split file for corrections.
3. **Outcome nuance**: remands, directions and references are recorded but not scored. An LLM pass over operative
   paragraphs could classify these per party.
4. **High Courts**: the `indian-high-court-judgments` AWS bucket has the same structure.

## Before going public

* Replace the placeholder contact and grievance officer details in `web/app/about/page.tsx`.
* Keep the safeguards: no advocate-paid features, no share badges, no commentary on judges, and a minimum sample
  for every rate. See `docs/FEASIBILITY.md` §3.
* Credit the dataset (CC-BY-4.0); the footer already does this.
