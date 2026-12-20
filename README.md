# Courtcard

Fight-card style records for advocates of the **Supreme Court of India**: appearances, wins, losses and
head-to-heads, built from reported judgments and **judged against what is expected for the side argued**.

> Raw win rates mislead: in reported judgments the appellant/petitioner side wins about two-thirds of decided
> results. Courtcard compares every result with the usual share for that side and type of case, shrinks short
> records toward zero, and links every number to the judgment PDFs behind it.

## What's in the repo

```
pipeline/
  fetch.sh          download judgments + metadata from the AWS Open Data mirror (CC-BY-4.0), extract text
  extract.py        counsel / side / role / jurisdiction / subject area / outcome extraction
  build.py          appearances -> per-advocate stats, baselines, head-to-head -> JSON for the site
  test_extract.py   parser tests on both report layouts
web/                Next.js (App Router) static site, output: "export"
  app/              home, leaderboards, advocates/[slug], compare, methodology, about
  data/             summary.json, index.json        (generated)
  public/data/      adv/<slug>.json, search.json    (generated, also fetched client-side)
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

`web/out` is plain static files: deploy to Vercel, Netlify, Cloudflare Pages, S3, or any web server.

## How the stats work

* **Appearance**: an advocate named for a side in a judgment's counsel list. Roles: law officer (SG/ASG/AG/AAG),
  senior (Sr. Adv. in that judgment), lead (first named for the side), on brief.
* **Result**: from the registry's disposal field, falling back to the headnote and then the operative paragraph.
  Allowed is a win for the appellant/petitioner side, dismissed a win for the respondent, partly allowed counts as half.
* **Expected**: P(win | side, jurisdiction), estimated once per judgment and smoothed toward the side mean.
* **vs expected** = (wins + ½·partials − Σ expected) / (decided + 15). Leaderboards need at least 15 decided results.
* **Head-to-head**: lead, senior and law-officer counsel on opposite sides of a decided judgment.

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
