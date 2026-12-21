# Daily cause lists: which courts can be covered

Survey of 21 December 2026, done from India with the project's own client
(`courtcard-causelists/0.1 (+https://github.com/Ojas-Srivastava05/courtcard)`), one request at a time.

A court is covered only if **all** of these hold:

1. the daily list is published on the court's own website, open to anyone;
2. no captcha and no login (a captcha is never solved, bypassed or automated);
3. the site's `robots.txt` allows it (a `robots.txt` answered with 401/403 counts as "disallowed");
4. the site's terms or copyright policy allow reuse with acknowledgement, or say nothing against it.
   Where a policy asks for permission first, the court is left out until permission is given.

What is kept from a list: bench (court number and judges as printed), item number, stage heading, case
number(s), parties and advocates **as printed**. Notices, remarks and anything else printed around the list
are not kept. Each page links to the court's own list, which stays the authority.

## Result

| Court | Covered | Why |
|---|---|---|
| **Supreme Court of India** (sci.gov.in) | No | The site answers 403 "Access Denied" to the project's client for every path, robots.txt included; daily orders and case status are behind a captcha. Its cause-list PDFs could not be reached without imitating a browser, which we do not do. |
| Allahabad (allahabadhighcourt.in) | **Allowed, next to build** | Open HTML forms (list type → date → court) leading to one PDF per court on `www2.allahabadhighcourt.in`; no captcha; no robots.txt (404); the disclaimer has no reuse restriction. Not built yet: every court is a separate request to a slow server (minutes per request when tested), so it needs a careful, slower fetcher. Highest-volume High Court, worth doing next. |
| Andhra Pradesh (aphc.gov.in) | No | Copyright policy: reproduction "after taking proper permission by sending a mail". Can be added if the court grants permission. |
| Bombay (bombayhighcourt.nic.in) | Not verified | Site did not answer from the survey location (connection failed on http and https). |
| Calcutta (calcuttahighcourt.gov.in) | No | robots.txt answers 403; court-wise lists are on the eCourts portal, which has a captcha. |
| Chhattisgarh (highcourt.cg.gov.in/clists) | Likely, not built | Open form (`courtlist.php`, date and list type), no captcha, no robots.txt; the disclaimer has no reuse restriction. Its "Terms & Condition" page still needs reading before building. |
| Delhi (delhihighcourt.nic.in) | No | PDF lists are open and the PDF index has no captcha (the online list does), but the Terms and Conditions forbid creating a database by "regularly or systematically downloading and storing" pages and reproduction without prior written permission. |
| **Gauhati** (ghconline.gov.in) | **Yes** | Daily list PDF at a fixed address (`/NewCList/dl-DD-MM-YYYY.pdf`); no captcha or login; robots.txt allows it; no copyright or terms page restricts reuse. Note: the server sends an incomplete TLS chain; the fetcher adds the public intermediate certificate and still verifies TLS. |
| Gujarat (gujarathighcourt.nic.in) | No | The cause-list page has a captcha. |
| Himachal Pradesh (hphighcourt.nic.in) | Not verified | https did not answer; http answered 403. |
| Jammu & Kashmir and Ladakh (jkhighcourt.nic.in) | Not verified | Cause-list pages (`causelistj.php`, `causelistk.php`, `causelistl.php`) load without a captcha and there is no robots.txt, but no terms page was found and the list format was not examined. |
| Jharkhand (jharkhandhighcourt.nic.in) | No | Copyright policy: contents "may not be reproduced partially or fully, without due permission". |
| Karnataka (karnatakajudiciary.kar.nic.in) | Not verified | Old address did not answer; the new site (judiciary.karnataka.gov.in) answers but its cause list was not examined. |
| Kerala (hckerala.gov.in / highcourt.kerala.gov.in) | Not verified | hckerala.gov.in did not answer; the daily list was not located on the main site during the survey. |
| Madhya Pradesh (mphc.gov.in) | Likely, not built | robots.txt allows all; cause lists by bench, judge and advocate are open forms without a captcha; the disclaimer has no reuse restriction. List format not yet examined. |
| Madras (mhc.tn.gov.in) | Not verified | The address redirected to a recruitment login page during the survey. |
| Manipur (hcmimphal.nic.in) | Not verified | `causelist.html` loads without a captcha and there is no robots.txt; terms and format not examined. |
| Meghalaya (meghalayahighcourt.nic.in) | No | Its cause-list page has a captcha (as does the eCourts link), and the copyright policy requires permission. |
| Orissa (orissahighcourt.nic.in) | No | Copyright: material may be downloaded, "any other proposed use" needs the High Court's approval; the court-wise list is on eCourts (captcha). |
| Patna (patnahighcourt.gov.in) | No | The cause-list page has a captcha and a login form. |
| Punjab & Haryana (phhc.gov.in) | No | Lists come from an API host (`livedb9010.phhc.gov.in`) whose robots.txt disallows everything, and the PDFs need a per-file token. |
| Rajasthan (hcraj.nic.in) | Not verified | Some HTML/PDF lists are linked from the home page, but the case-information host did not answer and the terms were not examined. |
| **Sikkim** (hcs.gov.in) | **Yes** | Cause-list page links one PDF per bench per day; no captcha; no robots.txt; copyright policy allows reproduction "free of charge in any format or media without requiring specific permission", with acknowledgement. Incomplete TLS chain handled as for Gauhati. |
| **Telangana** (causelist.tshc.gov.in) | **Yes** | Daily list as HTML, one page per court hall, no captcha or login; robots.txt has no rules; copyright policy allows reproduction with the source prominently acknowledged. |
| Tripura (thc.nic.in) | No | The list is on the eCourts portal, which has a captcha. |
| Uttarakhand (highcourtofuttarakhand.gov.in) | No | Copyright policy: reproduction "after taking proper permission by sending a mail". |

**Covered now: Telangana, Gauhati, Sikkim.** Allowed and next: Allahabad. Worth a closer look: Chhattisgarh,
Madhya Pradesh, Jammu & Kashmir, Manipur. The "No (permission)" courts (Delhi, Andhra Pradesh, Jharkhand,
Meghalaya, Orissa, Uttarakhand) could be added if the court grants permission in writing.

## How it runs

* `pipeline/causelists/` fetches today's and tomorrow's lists (India time), parses them and writes
  `<court>/<date>.json` plus `index.json`, keeping the last 7 days. Tests on saved sample lists:
  `python -m pipeline.causelists.test_causelists`.
* `.github/workflows/causelists.yml` runs at 05:45 and 20:00 IST, fails soft (a court that is down is skipped
  and its earlier files stay), and replaces the single commit on the branch `causelists`.
* The page `/cause-lists/` reads that branch directly, so new lists appear without rebuilding the site.
* Politeness: one request at a time per site, 3 seconds apart, a generic user agent naming this repository,
  robots.txt checked before every request.
* Links: a case number is linked to a CNR only when exactly one case in the High Court database has that
  number; an advocate is linked to a profile only when exactly one advocate of that High Court has the same
  name. Unmatched items are kept.
