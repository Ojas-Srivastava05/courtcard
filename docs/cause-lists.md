# Open cause lists

Courtcard republishes the daily cause lists of High Courts that put those lists on the open web: no captcha, no login, robots.txt allows the fetch, and the court's terms allow reuse when the source is acknowledged.

A cause list is the day's hearing board: which bench is sitting, which cases are listed, and which advocates are printed for each side. It is not a judgment, not a next-hearing search for every court, and not legal advice. Always check the court's own list before acting on it.

## Rules every fetcher follows

- One request at a time per site, a pause between requests, and a user agent that names the project.
- Store only what the published list says: bench, item number, case number, parties, advocates as printed.
- Drop notices, remarks and anything else printed around the list.
- Skip a court whose robots.txt disallows the path. Never work around a captcha or a login.
- Keep a rolling window of recent days so the site stays small.

The Lambda `courtcard-causelists` (`infra/causelists`, AWS Mumbai) runs `pipeline.causelists.run` at 07:15 and 20:15 IST for today and the next three days, and publishes straight to the site bucket. GitHub-hosted runners often cannot open connections to the court sites, so the nightly build only copies the published lists (`pipeline.causelists.copy`), falling back to the copy committed under `web/public/data/causelists/`. It writes:

```text
web/public/data/causelists/index.json
web/public/data/causelists/<court>/<YYYY-MM-DD>.json
```

Advocate names are linked to a Courtcard profile only when exactly one advocate of that High Court has the same name. Case numbers are linked to a CNR only when the High Court database has exactly one match. Unmatched rows stay as printed.

## Courts covered

| Court | Source | Format | robots.txt | Terms |
|---|---|---|---|---|
| High Court for the State of Telangana | [causelist.tshc.gov.in](https://causelist.tshc.gov.in/showDailyCauseList) | HTML, court by court | No robots.txt (404) | [Copyright policy](https://tshc.gov.in/websitePolicy): contents may be reproduced with the source duly and prominently acknowledged, and not used in a misleading or derogatory way. |
| Gauhati High Court (principal seat) | [Consolidated cause lists](https://ghconline.gov.in/index.php/consolidated-cause-list/) | Daily PDF at `/NewCList/dl-DD-MM-YYYY.pdf` | Allows `/NewCList/`; disallows `/wp-admin/` | The principal site publishes the list openly. No standalone copyright page was found on ghconline.gov.in. The Aizawl Bench terms ask for permission by email before reproduction; those terms are on a different site and are not treated as the principal seat's policy. Lists are republished with the Gauhati High Court named as the source. |
| High Court of Sikkim | [hcs.gov.in/hcs/cause-list](https://hcs.gov.in/hcs/cause-list) | One PDF per bench | No robots.txt (404) | [Copyright policy](https://hcs.gov.in/hcs/policies): material may be reproduced free of charge without specific permission, if it is reproduced accurately, not used in a derogatory or misleading context, and the source is acknowledged. |

## Courts not covered

| Court | Why |
|---|---|
| High Court of Delhi | The [copyright policy](https://delhihighcourt.nic.in/web/copyright-policy) allows reproduction only after permission by mail. Systematic downloading is out of scope. |
| Other High Courts | Added only after the same check: open list, no captcha or login, robots.txt allows it, terms allow reuse with acknowledgement. |

Allahabad was surveyed and not added: the list flow needed cookies and was slow, and it has not passed the terms check above.

## Adding a court

1. Confirm the four checks and record them in the tables above.
2. Add a fetcher in `pipeline/causelists/courts.py` and register it in `COURTS`.
3. Save a small sample under `pipeline/causelists/samples/` and extend `pipeline/causelists/test_causelists.py`.
4. Run `python -m pipeline.causelists.test_causelists` and a live fetch for one day.

## What the site shows

`/cause-lists/` lets a visitor pick a covered court and a date on hand, then search by case number, party or advocate. Each list names the court as the source and links back to the court's own page.
