"""Load High Court judgments and orders (PDF archives of the open `indian-high-court-judgments` dataset) into Postgres.

  python pipeline/hc_load.py plan  --years 2026 2025 2024 --max-gb 60 --jobs 12   # writes a GitHub Actions matrix
  python pipeline/hc_load.py load  year=2024/court=7_26/bench=dhcdb/data.tar ...   # stream, parse, upsert
  python pipeline/hc_load.py refresh                                                # recompute advocate totals

Archives are streamed (never stored), only the first two pages of each PDF are read, and every order of a case is
merged into one row keyed by its CNR. Progress is kept per archive and ETag in `hc_progress`, so each nightly run
picks up where the last stopped, newest years first, until the database reaches its size budget.
Needs SUPABASE_DB_URL (a role limited to the hc_* tables).
"""
import argparse, collections, concurrent.futures as cf, hashlib, io, json, os, re, subprocess, sys, tarfile, time
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(__file__))
from hc_counsel import header_judges, parse_counsel, HC_PARSER_VERSION  # noqa: E402
from hc import hc_outcome  # noqa: E402

BUCKET = "https://indian-high-court-judgments.s3.amazonaws.com"
BUDGET_MB = int(os.environ.get("HC_DB_BUDGET_MB", "440"))   # free plan: 500 MB, leave 60 MB headroom; checked again right before every write
OUT = {"pet_win": "p", "res_win": "r", "partial": "h"}
MIN_LISTED = 3          # advocates with fewer cases are reachable from case pages but not listed in search


def http(url, tries=4, **kw):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, **kw), timeout=300)
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def list_keys(prefix):
    out, token = [], None
    while True:
        q = {"list-type": "2", "prefix": prefix}
        if token:
            q["continuation-token"] = token
        root = ET.fromstring(http(f"{BUCKET}/?{urllib.parse.urlencode(q)}").read())
        ns = {"s": root.tag.split("}")[0].strip("{")}
        for c in root.findall("s:Contents", ns):
            out.append((c.find("s:Key", ns).text, c.find("s:ETag", ns).text.strip('"'), int(c.find("s:Size", ns).text)))
        if root.find("s:IsTruncated", ns).text != "true":
            return out
        token = root.find("s:NextContinuationToken", ns).text


def db():
    """Short-lived connection through the transaction-mode pooler (port 6543), retried: many loaders run at once."""
    import psycopg
    url = os.environ["SUPABASE_DB_URL"].replace(":5432/", ":6543/")
    for i in range(8):
        try:
            return psycopg.connect(url, autocommit=True, prepare_threshold=None, connect_timeout=20)
        except psycopg.OperationalError:
            if i == 7:
                raise
            time.sleep(10 * (i + 1))


def db_mb(con):
    return con.execute("select pg_database_size(current_database())").fetchone()[0] / 1e6


# ------------------------------------------------------------------------------------------------ plan
def plan(a):
    con = db()
    done = dict(con.execute("select archive, etag from hc_progress").fetchall())
    used = db_mb(con)
    todo = []
    for y in a.years:
        for key, etag, size in list_keys(f"data/tar/year={y}/"):
            if not key.endswith(".tar"):
                continue
            arc = key[len("data/tar/"):]
            if done.get(arc) != f"{etag}:{HC_PARSER_VERSION}":
                todo.append((arc, size))
    # S3 lists courts alphabetically, so a size cap taken in that order starved the last courts (Uttarakhand,
    # Delhi, Rajasthan). Order instead by: year (newest first), never-loaded before re-reads, then round-robin
    # across courts, each court's newest part first.
    def year(arc): return int(re.search(r"year=(\d+)", arc).group(1))
    def court_of(arc): return re.search(r"court=([^/]+)", arc).group(1)
    groups = collections.defaultdict(list)
    for arc, size in todo:
        groups[(year(arc), arc in done, court_of(arc))].append((arc, size))
    rank = {}
    for (y, reread, c), arcs in groups.items():
        for i, (arc, size) in enumerate(sorted(arcs, reverse=True)):
            rank[arc] = (-y, reread, i, c)
    todo.sort(key=lambda t: rank[t[0]])
    pick, total = [], 0
    for arc, size in todo:
        if total + size > a.max_gb * 1e9:
            break
        pick.append((arc, size)); total += size
    # one court per job keeps every CNR in a single writer
    by_court = collections.defaultdict(list)
    for arc, size in pick:
        by_court[re.search(r"court=([^/]+)", arc).group(1)].append((arc, size))
    load = [0] * a.jobs
    job_of = {}
    for court, arcs in sorted(by_court.items(), key=lambda kv: -sum(s for _, s in kv[1])):
        i = load.index(min(load))
        job_of[court] = i; load[i] += sum(s for _, s in arcs)
    jobs = [[] for _ in range(a.jobs)]
    for arc, _ in pick:                                     # keep the round-robin order inside each job too
        jobs[job_of[court_of(arc)]].append(arc)
    jobs = [" ".join(j) for j in jobs if j]
    room = used < BUDGET_MB
    print(f"{len(todo)} archives pending, {len(pick)} picked ({total/1e9:.1f} GB) in {len(jobs)} jobs; database {used:.0f}/{BUDGET_MB} MB", file=sys.stderr)
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as fh:
            fh.write(f"hc_jobs={json.dumps(jobs if room else [])}\nhc_any={'true' if jobs and room else 'false'}\n")
    else:
        print(json.dumps(jobs, indent=1))


# ------------------------------------------------------------------------------------------------ load
def _pdf_counsel(blob):
    txt = subprocess.run(["pdftotext", "-l", "2", "-", "-"], input=blob, capture_output=True, timeout=60).stdout.decode("utf8", "ignore")
    return parse_counsel(txt), {re.sub(r"[^a-z]", "", j) for j in header_judges(txt)}


def _slugify(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-")


def court_short(name):
    n = re.sub(r"(?i)^(the\s+)?high\s+court\s+(of|for)\s+(the\s+)?(state\s+of\s+)?", "", name.strip())
    n = re.sub(r"(?i)\s+high\s+court\b.*$", "", n).split(" at ")[0].strip()
    return n.title() if n.isupper() or n.islower() else n


def court_slug(name):
    return _slugify(court_short(name)) or "hc"


@__import__("functools").lru_cache(maxsize=4)
def meta_for(year, court, bench):
    import pandas as pd
    url = f"{BUCKET}/metadata/parquet/year={year}/court={court}/bench={bench}/metadata.parquet"
    try:
        df = pd.read_parquet(io.BytesIO(http(url).read()), columns=["title", "judge", "pdf_link", "cnr", "decision_date", "disposal_nature", "court"])
    except Exception as e:
        print(f"  no metadata for {year}/{court}/{bench}: {e}", file=sys.stderr)
        return {}, ""
    df = df.fillna("")
    m = {os.path.basename(r.pdf_link): r for r in df.itertuples()}
    return m, (df["court"].iloc[0] if len(df) else "")


def load_archive(arc, etag, workers):
    y, court, bench = re.match(r"year=(\d+)/court=([^/]+)/bench=([^/]+)/", arc).groups()
    meta, court_name = meta_for(y, court, bench)
    court_name = court_name or f"High Court {court}"
    with db() as con:
      con.execute("insert into hc_courts(code, name, slug) values (%s,%s,%s) on conflict (code) do nothing",
                (court, court_name, court_slug(court_name)))
      cslug = con.execute("select slug from hc_courts where code=%s", (court,)).fetchone()[0]

    cases = {}
    files = with_counsel = 0
    t0 = time.time()
    resp = http(f"{BUCKET}/data/tar/{arc}")

    judge_keys = set()
    locs = {}

    def merge(name, res):
        nonlocal with_counsel
        counsel, jk = res
        judge_keys.update(k for k in jk if len(k) >= 6)
        r = meta.get(name)
        stem = name[:-4]
        cnr = (getattr(r, "cnr", "") or stem.split("_")[0]).upper()
        d = str(getattr(r, "decision_date", "") or "")[:10] or (stem.rsplit("_", 1)[-1] if re.search(r"\d{4}-\d\d-\d\d$", stem) else "")
        if not re.match(r"\d{4}-\d\d-\d\d$", d):
            d = None
        c = cases.setdefault(cnr, {"decided": None, "first": None, "orders": 0, "title": "", "judge": "", "disposal": "", "counsel": {}, "pdf": None})
        c["orders"] += 1
        if d and (c["first"] is None or d < c["first"]):
            c["first"] = d
        if d is None or c["decided"] is None or d >= c["decided"]:
            c["decided"] = d or c["decided"]
            c["pdf"] = locs.get(name)          # byte range of the latest order inside the archive
            for k, v in (("title", getattr(r, "title", "")), ("judge", getattr(r, "judge", "")), ("disposal", getattr(r, "disposal_nature", ""))):
                if v:
                    c[k] = str(v)
        bench_key = re.sub(r"[^a-z]", "", str(getattr(r, "judge", "") or "").lower())
        counsel = [x for x in counsel if not (bench_key and re.sub(r"[^a-z]", "", x[0].lower()) in bench_key)]   # judges are not counsel
        if counsel:
            with_counsel += 1
        for n, side, _ in counsel:
            key = re.sub(r"[^a-z]", "", n.lower())
            if len(key) < 5:
                continue
            prev = c["counsel"].get(key)
            if prev is None or (prev[1] == "u" and side != "u"):
                c["counsel"][key] = (n, side)

    with cf.ProcessPoolExecutor(workers) as ex:
        pending = {}
        with tarfile.open(fileobj=resp, mode="r|") as tar:
            for m in tar:
                if not (m.isfile() and m.name.endswith(".pdf")):
                    continue
                blob = tar.extractfile(m).read()
                files += 1
                locs[os.path.basename(m.name)] = (m.offset_data, m.size)
                pending[ex.submit(_pdf_counsel, blob)] = os.path.basename(m.name)
                if len(pending) >= workers * 8:
                    done, _ = cf.wait(pending, return_when=cf.FIRST_COMPLETED)
                    for f in done:
                        name = pending.pop(f)
                        try:
                            merge(name, f.result())
                        except Exception:
                            merge(name, ([], set()))
        for f in cf.as_completed(pending):
            try:
                merge(pending[f], f.result())
            except Exception:
                merge(pending[f], ([], set()))
    t1 = time.time()
    with db() as con:
      if db_mb(con) >= BUDGET_MB:
          print(f"  {arc}: database at budget, not written", file=sys.stderr)
          return
      reload = con.execute("select 1 from hc_progress where archive = %s and files > 0", (arc,)).fetchone() is not None
      arc_id = con.execute("insert into hc_progress(archive, etag, files, with_counsel) values (%s, 'pending', 0, 0) "
                           "on conflict (archive) do update set archive = excluded.archive returning id", (arc,)).fetchone()[0]
      write_cases(con, court, cslug, bench, {k: v for k, v in cases.items() if v["counsel"]}, reload, arc_id)
      if judge_keys:
          with con.cursor() as cur:
              cur.executemany("insert into hc_judges(court, k) values (%s,%s) on conflict do nothing", [(court, k) for k in judge_keys])
      con.execute("insert into hc_progress(archive, etag, files, with_counsel) values (%s,%s,%s,%s) "
                "on conflict (archive) do update set etag=excluded.etag, files=excluded.files, with_counsel=excluded.with_counsel, loaded_at=now()",
                  (arc, f"{etag}:{HC_PARSER_VERSION}", files, with_counsel))
    print(f"  {arc}: {files} PDFs, {with_counsel} with counsel, {len(cases)} cases; parse {t1-t0:.0f}s, write {time.time()-t1:.0f}s", file=sys.stderr)


def write_cases(con, court, cslug, bench, cases, reload=False, arc_id=None):
    if not cases:
        return
    # advocates
    advs = {}
    for c in cases.values():
        for key, (n, _) in c["counsel"].items():
            advs.setdefault(key, n)
    rows = [(court, k, n, f"{_slugify(n)}-{cslug}") for k, n in advs.items()]
    with con.cursor() as cur:
        cur.executemany("insert into hc_advocates(court, adv_key, name, slug) values (%s,%s,%s,%s) on conflict do nothing", rows)
        ids = dict(cur.execute("select adv_key, id from hc_advocates where court=%s and adv_key = any(%s)", (court, list(advs))).fetchall())
        missing = [k for k in advs if k not in ids]
        if missing:   # slug taken by another spelling: disambiguate
            cur.executemany("insert into hc_advocates(court, adv_key, name, slug) values (%s,%s,%s,%s) on conflict do nothing",
                            [(court, k, advs[k], f"{_slugify(advs[k])}-{cslug}-{hashlib.md5(k.encode()).hexdigest()[:4]}") for k in missing])
            ids.update(cur.execute("select adv_key, id from hc_advocates where court=%s and adv_key = any(%s)", (court, missing)).fetchall())
        # merge with rows already loaded from other archives (other years / parts)
        cnrs = list(cases)
        old = {}
        for i in range(0, len(cnrs), 5000):
            for r in cur.execute("select c.cnr, c.decided, c.first_order, c.orders, c.title, j.val, d.val, c.adv_ids, c.sides, c.pdf_arc, c.pdf_off, c.pdf_len from hc_cases c "
                                     "left join hc_terms j on j.id=c.judge_id left join hc_terms d on d.id=c.disp_id where c.cnr = any(%s)", (cnrs[i:i+5000],)):
                old[r[0]] = r
        out = []
        for cnr, c in cases.items():
            ids_sides = {}
            for key, (n, side) in c["counsel"].items():
                if key in ids:
                    ids_sides[ids[key]] = side
            decided, first, orders = c["decided"], c["first"], c["orders"]
            title, judge, disp = c["title"], c["judge"], c["disposal"]
            pdf = (arc_id, *c["pdf"]) if (arc_id and c.get("pdf")) else (None, None, None)
            o = old.get(cnr)
            if o:
                for i, s in zip(o[7], o[8]):
                    if i not in ids_sides or ids_sides[i] == "u":
                        ids_sides[i] = s if i not in ids_sides or s != "u" else ids_sides[i]
                od = o[1].isoformat() if o[1] else None
                if od and (not decided or od > decided):
                    decided, title, judge, disp = od, o[4] or title, o[5] or judge, o[6] or disp
                    pdf = (o[9], o[10], o[11])          # the newer order lives in another archive
                elif pdf[0] is None:
                    pdf = (o[9], o[10], o[11])
                of = o[2].isoformat() if o[2] else None
                first = min(x for x in (first, of) if x) if (first or of) else None
                orders = min(32000, max(orders, o[3]) if reload else orders + o[3])   # a re-read archive must not count its orders twice
            out.append((cnr, court, bench, decided, first, orders, (title or "")[:160], (judge or "")[:100], (disp or "")[:60],
                        OUT.get(hc_outcome(disp)), list(ids_sides), "".join(ids_sides.values()), *pdf))
        # bench, judge and disposal repeat across thousands of cases: store each string once in hc_terms
        vals = sorted({v for o in out for v in (o[2], o[7], o[8]) if v})
        cur.execute("insert into hc_terms(val) select unnest(%s::text[]) on conflict (val) do nothing", (vals,))
        term = dict(cur.execute("select val, id from hc_terms where val = any(%s)", (vals,)).fetchall())
        out = [(o[0], o[1], term.get(o[2]), o[3], o[4], o[5], o[6], term.get(o[7]), term.get(o[8]), *o[9:]) for o in out]
        for i in range(0, len(out), 2000):
            cur.executemany(
                "insert into hc_cases(cnr, court, bench_id, decided, first_order, orders, title, judge_id, disp_id, outcome, adv_ids, sides, pdf_arc, pdf_off, pdf_len) "
                "values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict (cnr) do update set "
                "decided=excluded.decided, first_order=excluded.first_order, orders=excluded.orders, title=excluded.title, judge_id=excluded.judge_id, "
                "disp_id=excluded.disp_id, outcome=excluded.outcome, adv_ids=excluded.adv_ids, sides=excluded.sides, "
                "pdf_arc=excluded.pdf_arc, pdf_off=excluded.pdf_off, pdf_len=excluded.pdf_len", out[i:i+2000])


def load(a):
    etags = {}
    for arc in a.archives:
        if arc not in etags:
            prefix = arc.rsplit("/", 1)[0] + "/"
            for key, etag, _ in list_keys(f"data/tar/{prefix}"):
                etags[key[len("data/tar/"):]] = etag
    for arc in a.archives:
        with db() as con:
            mb = db_mb(con)
        if mb >= BUDGET_MB:
            print(f"database at {mb:.0f} MB (budget {BUDGET_MB}); stopping", file=sys.stderr)
            break
        try:
            load_archive(arc, etags.get(arc, "?"), a.workers)
        except Exception as e:     # one bad archive must not stop the night's work
            print(f"::warning::{arc}: {e}", file=sys.stderr)


def refresh(_a):
    con = db()
    t = time.time()
    con.execute("set statement_timeout = '15min'")
    print(f"dropped {con.execute('select hc_drop_judges()').fetchone()[0]} judges' names", file=sys.stderr)
    con.execute("select hc_refresh_advocates()")
    n, c, mb = con.execute("select (select count(*) from hc_advocates where apps>0), (select count(*) from hc_cases), pg_database_size(current_database())/1e6").fetchone()
    print(f"refreshed in {time.time()-t:.0f}s: {c} cases, {n} advocates, {mb:.0f} MB", file=sys.stderr)
    summary = {"cases": c, "advocates": n, "db_mb": round(mb), "courts": [
        {"code": r[0], "name": r[1], "slug": r[2], "cases": r[3], "advocates": r[4], "from": r[5], "to": r[6]}
        for r in con.execute("select k.code, k.name, k.slug, count(c.cnr), (select count(*) from hc_advocates a where a.court=k.code and a.apps>0), "
                             "min(extract(year from c.decided))::int, max(extract(year from c.decided))::int "
                             "from hc_courts k left join hc_cases c on c.court=k.code group by k.code order by count(c.cnr) desc")]}
    summary["generated"] = time.strftime("%Y-%m-%d")
    web = os.path.join(os.path.dirname(__file__), "..", "web")
    os.makedirs(os.path.join(web, "public/data/hcdb"), exist_ok=True)
    rows = con.execute("select slug, name, court, apps, w, l, p, first_year, last_year from hc_advocates where apps >= %s order by apps desc",
                       (MIN_LISTED,)).fetchall()
    summary["listed"] = len(rows)
    summary["min_listed"] = MIN_LISTED
    json.dump([list(r) for r in rows], open(os.path.join(web, "public/data/hcdb/index.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    json.dump(summary, open(os.path.join(web, "data/hcdb_summary.json"), "w"), indent=1)
    print(f"listed {len(rows)} advocates with >= {MIN_LISTED} cases", file=sys.stderr)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plan"); p.add_argument("--years", nargs="+", type=int, required=True)
    p.add_argument("--max-gb", type=float, default=60); p.add_argument("--jobs", type=int, default=12)
    p = sub.add_parser("load"); p.add_argument("archives", nargs="+"); p.add_argument("--workers", type=int, default=os.cpu_count() or 2)
    sub.add_parser("refresh")
    a = ap.parse_args()
    {"plan": plan, "load": load, "refresh": refresh}[a.cmd](a)
