# High Court data, static format v1

Every High Court judgment and order in the open dataset
[`indian-high-court-judgments`](https://registry.opendata.aws/indian-high-court-judgments/) (AWS Open Data, CC-BY-4.0),
all years and all 25 courts, parsed for counsel and published as static, sharded JSON. It is the same data the site
reads from Supabase today (`hc_cases`, `hc_advocates`, `hc_profile`), made by the same parser (`pipeline/hc_counsel.py`,
`HC_PARSER_VERSION`), without the 500 MB limit that keeps Supabase to the last three years.

Location: `s3://courtcard-site-333347373216/courtcard/hc-data/v1/`, served by the site at `/courtcard/hc-data/v1/`
once hosting points there (the bucket is private; CloudFront or the Vercel proxy serves it).

Every object is JSON stored **gzip-compressed with `Content-Encoding: gzip`** and `Content-Type: application/json`, so a
browser `fetch()` gets plain JSON. (Reading with the AWS CLI gives the gzip bytes: pipe through `gunzip`.)
Object names are stable; contents change only when the data does.

## Files

| Path | What | Count |
|---|---|---|
| `manifest.json` | generation time, parser version, totals, shard settings, source and licence | 1 |
| `courts.json` | one summary per court, largest first | 1 |
| `courts/{court_slug}.json` | court summary plus `years` (cases per year) and `top` (200 advocates with most cases) | 25 |
| `adv/{slug}.json` | advocate profile (as `hc_profile` returns it, plus PDF pointers) | one per advocate with ≥ `min_listed` cases |
| `cnr/{shard}.json` | case lookup: every case whose CNR hashes to this shard | 16384 |
| `kinds/{court_slug}.json` | advocates seen most in each kind of case (bail, property, ...), all years, active in the last 3 | 25 |
| `num/{shard}.json` | case-number lookup: `"court|number/year"` → cases, sharded like `cnr/` | ≤ 16384 |
| `search/index.json` | the list of search prefixes in use | 1 |
| `search/{prefix}.json` | name search entries for advocates having a name word that starts with `prefix` | ~700 |

### manifest.json

```json
{"format": 1, "generated": "2026-12-21T10:00:00Z", "parser": "2026.12.20-3",
 "totals": {"cases": 0, "cases_with_counsel": 0, "orders": 0, "advocates": 0, "advocates_all": 0, "archives": 0},
 "min_listed": 3, "profile_cases": 1000, "cnr_bits": 14,
 "source": "indian-high-court-judgments (AWS Open Data, CC-BY-4.0), s3://indian-high-court-judgments",
 "pdf_base": "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com/data/tar/", "objects": 0}
```

`advocates` counts advocates with a profile (at least `min_listed` cases); `advocates_all` counts every distinct name.

### courts.json and courts/{court_slug}.json

```json
{"code": "11_24", "name": "High Court of Sikkim", "slug": "sikkim", "cases": 254, "cases_with_counsel": 252,
 "orders": 255, "archives": 2, "advocates": 92, "advocates_all": 311, "from": 2023, "to": 2026,
 "years": {"2023": 148, "2026": 106},
 "top": [{"slug": "sujan-sunwar-sikkim", "name": "Sujan Sunwar", "apps": 40, "w": 7, "l": 1, "p": 1,
          "first_year": 2023, "last_year": 2026, "court": "11_24"}]}
```

`courts.json` is the list of these without `top`. `code` is the dataset's court code (`court=` in its paths).

### adv/{slug}.json — advocate profile

Slugs are made as the Supabase loader makes them: `{name}-{court_slug}`, with a 4-character suffix when two names
collide. The displayed name is the spelling seen most often.

```json
{"advocate": {"slug": "a-k-upadhyaya-sikkim", "name": "A. K. Upadhyaya", "apps": 6, "w": 2, "l": 0, "p": 0,
              "first_year": 2023, "last_year": 2023, "court": "11_24"},
 "court": {"code": "11_24", "name": "High Court of Sikkim", "slug": "sikkim"},
 "cases_total": 6,
 "cases": [{"cnr": "SKHC010001052022", "d": "2023-07-10", "t": "WP(C)/43/2022 of ... Vs State of Sikkim and Ors.",
            "j": "HON'BLE MRS. JUSTICE MEENAKSHI MADAN RAI", "disp": "Disposed Off", "o": null, "side": "u", "n": 1,
            "pdf": ["year=2023/court=11_24/bench=sikkimhc_pg/data.tar", 21551104, 417065]}],
 "opponents": [{"slug": "...", "name": "...", "apps": 12, "n": 3}],
 "cocounsel": [{"slug": null, "name": "...", "apps": 2, "n": 1}]}
```

* `apps` cases, `w`/`l` won/lost (side matched/opposed the outcome), `p` partly allowed — as `hc_refresh_advocates`.
* `cases`: newest first, at most `profile_cases` (1000); `cases_total` is the full count. `d` latest order date,
  `t` title, `j` bench, `disp` disposal as the court records it, `o` scored outcome (`p` petitioner side won,
  `r` respondent side won, `h` partly, `null` not scored), `side` this advocate's side (`p`, `r`, `u` unknown),
  `n` orders in the dataset for the case, `pdf` the latest order (see below).
* `opponents` / `cocounsel`: top 10 by shared cases, counted over all cases. `slug` is `null` when that advocate has
  no profile file (fewer than `min_listed` cases).

### cnr/{shard}.json — case lookup

```js
// shard of a CNR: FNV-1a (32-bit) of the upper-case CNR, low 14 bits, 4 hex digits
function cnrShard(cnr) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(cnr.toUpperCase())) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return (h & 0x3fff).toString(16).padStart(4, "0");
}
const shard = await (await fetch(`/courtcard/hc-data/v1/cnr/${cnrShard(cnr)}.json`)).json();
const c = shard[cnr.toUpperCase()];   // undefined: not in the dataset
```

Each shard maps CNR to:

```json
{"court": "11_24", "bench": "sikkimhc_pg", "d": "2026-12-01", "first": "2024-03-02", "n": 2,
 "t": "...", "j": "...", "disp": "...", "o": null,
 "pdf": ["year=2026/court=11_24/bench=sikkimhc_pg/part-20261203T021135Z.tar", 34710016, 283349],
 "counsel": [["Gita Bista", "p", "gita-bista-sikkim"], ["S. K. Chettri", "r", null]]}
```

`first` is the earliest order date; `counsel` is `[name, side, slug or null]`. Every case is included, also those whose
orders name no counsel (`counsel: []`).

### kinds/{court_slug}.json — who appears in which kind of case

`{"court", "active_since", "kinds": {"bail": {"cases": 1234, "rows": [[slug, name, cases of this kind, petitioner side,
respondent side, favourable, unfavourable, partly, all cases, first year, last year], ...]}}}`, most cases first. The kind
comes from the case-type code (`pipeline/hc_kinds.py`); codes that mix many kinds are left out.

### num/{shard}.json — lookup by case number

The key is `court|number/year` (`"7_26|617/2026"`), the shard is `cnrShard(key)` of its upper-case form. Each key maps to
`[[cnr, title, latest order date, orders, outcome], ...]`, newest first; every case type with that number is listed.
Cases whose title does not begin with a case number (many at Allahabad) are not in this index.

### PDFs

`pdf` is `[archive, offset, length]`: the order PDF is bytes `offset .. offset+length-1` of
`manifest.pdf_base + archive`. The dataset bucket allows CORS, so the browser reads it directly:

```js
fetch(manifest.pdf_base + pdf[0], {headers: {Range: `bytes=${pdf[1]}-${pdf[1] + pdf[2] - 1}`}})
```

### search/index.json and search/{prefix}.json — name search

Each name word (lower case, letters only, at least two letters, honorifics such as Mr/Sri/Smt dropped) puts its
advocate into the file of its first two letters. A two-letter prefix with more than 4000 entries is split into
three-letter files instead; `search/index.json` lists the prefixes in use with their entry counts:

```json
{"prefixes": {"ab": 812, "kum": 3510, "kun": 120}}
```

To search: take the longest query word, use its first three letters if that prefix exists, else its first two, fetch
that file, and keep entries whose name contains every query word. Entries (most cases first):

```json
[["sujan-sunwar-sikkim", "Sujan Sunwar", "11_24", 40, 7, 1, 1, 2023, 2026]]
```

i.e. `[slug, name, court_code, apps, w, l, p, first_year, last_year]`. Only advocates with a profile are in search.

## How it is made

`pipeline/hc_s3.py`, run by an Auto Scaling group of small EC2 instances in ap-south-1 (`infra/hc-data/launch.sh`), next
to the dataset so reading it costs nothing.

1. **parse** — every tar archive is streamed (never stored); the first two pages of each PDF go through `pdftotext` and
   `parse_counsel`, with the loader's filters (bench names are not counsel, keys under five letters dropped). One gzip
   JSON-lines file per archive goes to `s3://courtcard-site-333347373216/hc-work/parsed/<parser>/<archive>.<etag>.jsonl.gz`.
   Workers claim archives with conditional PUTs, so they never duplicate work, and a lost (spot) instance's claim is
   taken over after four hours. An archive is parsed again only when its ETag or the parser version changes.
2. **build** — merges every parsed file into cases by CNR (the latest order gives date, bench, disposal and PDF; a known
   side beats `u`), drops judges' names (bench names from the metadata and from order headers, as `hc_drop_judges`),
   scores advocates, and writes the files above. An object is uploaded only if its bytes changed (ETag = MD5), and objects
   no longer produced are deleted, so a refresh costs few PUTs.

### Refresh

The dataset adds `part-*.tar` archives over time. A weekly EventBridge schedule (`courtcard-hc-refresh`, created by
`infra/hc-data/launch.sh schedule`) starts one spot instance, which parses only the new archives, rebuilds, uploads what
changed and removes itself. Run it by hand with `AWS_PROFILE=kohra infra/hc-data/launch.sh up 1 0`.

### Cost guard

`infra/hc-data/guard.sh` sets an AWS Budget `courtcard` (USD 100 a year on cost tagged `project=courtcard`, credits not
counted) with alerts at 50/80% (SNS `courtcard-budget-alerts`) and at 100% (SNS `courtcard-budget-stop`), where a budget
action attaches the deny-all policy `courtcard-deny-all` to the Courtcard roles and the Lambda `courtcard-budget-stop`
sets Courtcard Auto Scaling groups to zero and terminates Courtcard instances. Instances also power off after 48 hours
whatever happens, and the group stops itself after 40 boots in a day. `infra/hc-data/launch.sh status` prints
running instances, archives parsed / pending, and a cost estimate that does not wait for billing data. The nightly
GitHub workflow keeps loading recent years into Supabase for the live site; it does not run this S3 backfill.
To lift the stop after raising the budget:
`aws iam detach-role-policy --role-name <role> --policy-arn arn:aws:iam::333347373216:policy/courtcard-deny-all`.
