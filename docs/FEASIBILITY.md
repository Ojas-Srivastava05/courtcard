# A "UFC stats" site for Supreme Court of India advocates: feasibility study

*20 Dec 2026*

## Verdict

**Feasible, with conditions.** The data exists, it is public, and I extracted a working scorecard from real 2024 judgments in this session. But a naive "win %" would be **misleading**, and in the current market and Bar Council climate that is the thing most likely to sink the project. The idea works if it is built as a **transparent, context-adjusted record of appearances and outcomes** (think FiveThirtyEight or Basketball-Reference), not as a "who's the best lawyer" ranking.

## 1. Data: what exists

| Source | What it gives | Counsel names? | Coverage |
|---|---|---|---|
| **AWS Open Data: `indian-supreme-court-judgments`** (CC-BY-4.0, free, no account) | ~35k reported judgments 1950–2025, PDFs + metadata parquet (title, parties, bench, citation, `disposal_nature`, date) | **Yes.** Since Digital SCR, every judgment has an "Appearances for Parties" block | ~600–900 judgments/yr |
| **SC daily orders / Record of Proceedings** (sci.gov.in) | Every listing of every matter, including the final order | Yes ("For Petitioner(s): … AOR") | All ~65,000 disposals/yr, but behind captcha-protected search |
| **SC lists of AORs and Senior Advocates** | Official identity registry | — | Lets you resolve names to real people |
| **eCourts / NJDG** | Case status, pendency stats | Partly | Aggregate stats |

Scale: the SC disposed of about **65,400** cases in 2025, but only ~800 became reported judgments. Most disposals are SLPs dismissed at admission by a one-line order. **Reported judgments alone cover roughly 1–2% of outcomes.** For a real scorecard you eventually need the daily orders.

## 2. Proof of concept (run on real data in this session)

I downloaded all 782 English 2024 judgments from the AWS bucket and wrote a parser (`pipeline/extract.py` + `pipeline/build.py` (supersede the first prototype)

- **767 of 782 (98%)** had a machine-readable "Appearances for Parties" block. Sampling other years: 2005–2025 judgments almost all name counsel; pre-2020 ones are often OCR-scanned and only mention counsel in running text, which is harder to extract.
- Extracted **5,084 distinct advocate names**, tagged by side (appellant / respondent), with Senior Advocate flags.
- Joined each name to the outcome (`Appeal(s) allowed` / `Dismissed` / `Partly allowed` / other).
- Name quality from a random sample of 40: 39 clean and 1 fragment ("Ali"). Good enough to start; it needs an identity-resolution pass.

Sample output (2024, reported judgments only):

| Advocate | Appearances | W | L | Partial | Neutral |
|---|---|---|---|---|---|
| Mukesh Kumar Maroria | 47 | 10 | 23 | 4 | 10 |
| Tushar Mehta (SG) | 26 | 6 | 7 | 0 | 13 |
| Mukul Rohatgi (Sr.) | 16 | 6 | 3 | 0 | 7 |
| P.S. Patwalia (Sr.) | 14 | 5 | 2 | 2 | 5 |

### The most important finding: side dominates "win rate"

Across all 2024 appearances:

- Counsel for the **appellant/petitioner** won **66.5%** of decisive outcomes.
- Counsel for the **respondent** won **28%**.

Reported judgments are mostly cases the Court admitted and then allowed. So a raw win % mostly tells you **which side a lawyer sat on**, not how good they are. Government panel counsel (who mostly defend) look terrible and petitioner-side seniors look great. Any serious version needs an **expected-vs-actual** metric, like xG in football: compare each result with the base rate for that side, case type and bench.

Other things that distort raw numbers:

- **Sample size.** Only 52 advocates had 10 or more reported appearances in 2024; 3,497 had exactly one.
- **Team credit.** A typical case lists 5–10 counsel. A senior who argued it and a junior named on the brief get the same "W".
- **Ambiguous outcomes.** "Disposed of", "Directions issued", remands and partial relief are not clean W/L results (~27% of judgments).
- **Selection.** Top seniors take hard and high-stakes cases, and government counsel cannot pick theirs.

## 3. Legal and ethical constraints

- **DPDP Act 2023, s.3(c)(ii).** Data made public under a legal obligation (court records) is widely read as falling outside the Act. Commentators flag the wording as vague, but advocates' names in judgments are about the safest personal data there is. Low risk.
- **Copyright.** The AWS dataset is CC-BY-4.0 (attribute it). Judgments themselves are not copyright-protected (Copyright Act s.52(1)(q)). Don't copy SCC/Manupatra headnotes.
- **BCI Rule 36 (no advertising or solicitation).** This applies to **advocates**, not to you, as long as you are an independent publisher. The risks: (a) a lawyer sharing a "my 80% win rate" badge could get *them* into trouble, so don't build share badges or a "hire this lawyer" button; (b) a paid "featured lawyer" tier would look like solicitation by proxy, so **don't monetise through lawyers**.
- **Defamation.** This is the real risk. Labelling a named professional with a low "win %" that is statistically wrong (because of the side effect above) invites a suit. Mitigate with: show every underlying case, a methodology page, a correction/dispute form, no editorial adjectives ("worst", "loser"), confidence intervals, and minimum-sample thresholds before showing any rate.
- **Scraping sci.gov.in.** Captchas plus government servers. Use the AWS mirror first, keep rate limits low, and consider asking the Registry for bulk access. Don't bypass captchas.

## 4. Competition

- **Siddh.ai (Lawraj Pvt Ltd).** The closest and most serious competitor. It already builds SC advocate profiles from daily orders and judgments since 2021 (cases, hearings, "frequent govt counsel" tag), using LLM extraction. It **deliberately refuses** to publish win rates and records per-party relief instead.
- **eCourtsIndia.** Lawyer directory from court records, explicitly "nobody is rated or ranked". It says no reliable source publishes win rates.
- **SCC Online Advocates Directory (Jun 2026).** Consent-based profiles linked to reported judgments. No stats.
- **Judge My Lawyer / in-caselaw rankings.** Hobby-grade win-rate and "most active" lists with tiny samples (e.g. a "50%" rate from 2 cases).
- US analogues: Lex Machina, Premonition and Pre/Dicta sell attorney and judge analytics to law firms and corporates, which proves the B2B demand.

**Gap you can own:** nobody offers *rigorous, context-adjusted* outcome stats presented as a professional reference (comparisons, opposing-counsel history, subject-area splits) with full transparency. Incumbents avoid win rates because the naive version is wrong and risky. The opening is doing it correctly.

## 5. Product: how to make it "UFC stats" without being wrong

Per advocate:
- **Record:** W–L–Partial–Other, split by side, case type (criminal / civil / tax / constitutional), and role (arguing senior vs on brief vs AOR).
- **Win rate vs expected** ("+12 pts above baseline"), with a confidence band and a minimum of 20 decisive cases.
- **Head-to-head:** times faced another advocate and results (the most UFC-like feature, and fun).
- **Bench splits:** record before specific judges and bench sizes.
- **Activity:** appearances over time, frequent co-counsel and clients (Union of India, states, PSUs).
- **Every number clicks through to the list of cases.**

Site-wide: rankings by subject area with minimum-sample thresholds and an advocate comparison tool. Judge profiles are deliberately left out (contempt risk; see §3).

## 6. Build plan

**Phase 1: MVP on reported judgments (2–4 weeks, ~₹0 infrastructure)**
1. Ingest the AWS bucket 2015–2025 (parquet plus PDFs) → text.
2. Parse the counsel block: start with the regex parser from this prototype, then fall back to an LLM (Claude Haiku) for messy, older and OCR'd ones. Store as `case ↔ advocate ↔ side ↔ role`.
3. Identity resolution: match against the official AOR and Senior Advocate lists, with fuzzy name merge and manual review for the top 500.
4. Outcome normalisation: map `disposal_nature` plus the operative paragraph into W/L/Partial/Remand/Other per side, using an LLM for the operative order.
5. Stats engine: baseline model (logistic regression on side × case type × year), expected wins, Bayesian-shrunk rates.
6. Site: Next.js + Postgres (Supabase/Neon), static advocate pages (SEO), deployed on Vercel.

**Phase 2: full coverage (1–3 months)**
- Daily orders / final orders for all ~65k disposals/yr (registry access or a polite crawler), and the dismissed-in-limine SLPs, which are the bulk of real SC practice.
- Hearing-level data (who argued on which date) to separate arguing counsel from names on the brief.

**Phase 3: expand and monetise**
- High Courts (the `indian-high-court-judgments` AWS bucket exists with the same structure).
- Revenue: B2B analytics for law firms, in-house legal teams and litigation funders (choosing counsel, judge analytics), API access, and journalism/research licences. **Not** lawyer-paid listings (Rule 36).

## 7. Risks, ranked

1. **Misleading metrics → defamation and reputational backlash** (mitigate with methodology and expected-vs-actual).
2. **Coverage gap** if you stop at reported judgments (1–2% of outcomes).
3. **Bar pushback.** Expect SCBA/SCAORA criticism. Transparency and correction tools are the defence.
4. **Siddh.ai adds outcome analytics first.** Move fast on the "context-adjusted" angle.
5. **Data access.** Captchas and site changes on sci.gov.in.

## Files

- `pipeline/extract.py` + `pipeline/build.py` (supersede the first prototype)

## Sources

- [AWS Open Data: Indian Supreme Court Judgments](https://registry.opendata.aws/indian-supreme-court-judgments/), [dataset README](https://raw.githubusercontent.com/vanga/indian-supreme-court-judgments/main/README.md), [High Court dataset](https://registry.opendata.aws/indian-high-court-judgments/)
- [Siddh.ai methodology](https://siddh.ai/methodology)
- [eCourtsIndia: checking a lawyer's track record](https://blogs.ecourtsindia.com/2026/05/23/how-to-check-lawyer-track-record-online-india/)
- [SCC Online Advocates Directory](https://www.scconline.com/blog/post/2026/06/16/scc-online-advocates-directory-verified-profiles-reported-judgments/)
- [Judge My Lawyer](https://www.judgemylawyer.com/lawyers/4e3f59dc-4955-47c6-8744-208b5527e458), [in-caselaw rankings](https://in-caselaw.pages.dev/rankings/most-active-lawyers/)
- [Bar & Bench on Rule 36](https://www.barandbench.com/columns/lawyers-not-vendors-why-rule-36-still-matters-in-a-digital-india), [iPleaders on legal advertising](https://blog.ipleaders.in/bar-against-legal-advertising-and-solicitation/)
- [DPDP publicly-available data (Law School Policy Review)](https://lawschoolpolicyreview.com/2026/01/13/publicly-available-data-under-the-dpdp-act-the-limits-of-exemptions-in-ai-driven-processing/), [NALSAR Tech Law Forum](https://techlawforum.nalsar.ac.in/?p=2655)
- [SC case statistics 2025 (Asianet)](https://newsable.asianetnews.com/india/sc-handled-75000-cases-in-2025-cleared-87-percent-no-global-court-comes-close-articleshow-9prycu6), [SC Observer court data](https://scobserver.in/court-by-numbers)
- [Above the Law: rating lawyers by wins and losses](https://abovethelaw.com/2017/02/this-week-in-legal-tech-rating-lawyers-by-their-wins-and-losses/), [Stanford: outcome-based rankings](https://law.stanford.edu/2025/10/31/when-reputation-isnt-enough-outcome-based-rankings-for-smarter-litigation-choices/)
