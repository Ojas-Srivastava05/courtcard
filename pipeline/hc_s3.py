"""High Court orders -> static, sharded JSON in S3 (see docs/hc-data-v1.md). Runs on AWS in ap-south-1, next to the dataset.

  python pipeline/hc_s3.py work                 # batch worker: parse every pending archive, then build; used by the instances
  python pipeline/hc_s3.py parse ARC [ARC ...]  # parse given archives (e.g. year=2024/court=7_26/bench=dhcdb/data.tar)
  python pipeline/hc_s3.py build                # merge all parsed archives and publish courtcard/hc-data/v1/
  python pipeline/hc_s3.py status               # archives parsed / pending, sizes

Two stages, both resumable and idempotent:
  parse  One archive at a time: the tar is streamed from the open dataset (never stored), the first two pages of each PDF
         go through pdftotext and the same counsel parser as the Supabase loader (hc_counsel.py / hc_load.py), and one
         gzip JSON-lines file per archive is written to s3://BUCKET/hc-work/parsed/<parser version>/<archive>.<etag>.jsonl.gz.
         An archive whose output exists for its current ETag is never read again. Workers claim archives with
         conditional PUTs (If-None-Match), so any number of instances can run at once.
  build  Reads every parsed file, merges orders into cases by CNR (latest order wins, as hc_load.write_cases does), drops
         judges' names (as hc_drop_judges does), scores advocates (as hc_refresh_advocates does) and writes the static
         files. Objects whose content did not change are not uploaded again (their ETag is the MD5 of the bytes).
"""
import argparse, collections, concurrent.futures as cf, gzip, hashlib, io, json, os, re, socket, sys, tarfile, tempfile, threading, time
import urllib.request

import boto3
from botocore import UNSIGNED
from botocore.config import Config
from botocore.exceptions import ClientError

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hc_load  # noqa: E402
from hc_counsel import HC_PARSER_VERSION  # noqa: E402
from hc import hc_outcome  # noqa: E402
from hc_kinds import KINDS, kind_of  # noqa: E402
from hc_names import person  # noqa: E402

REGION = "ap-south-1"
SRC = "indian-high-court-judgments"
hc_load.BUCKET = f"https://{SRC}.s3.{REGION}.amazonaws.com"     # metadata parquet over the regional endpoint (free in-region)
BUCKET = os.environ.get("HC_BUCKET", "courtcard-site-333347373216")
WORK = "hc-work"
PARSED = f"{WORK}/parsed/{HC_PARSER_VERSION}/"
CLAIMS = f"{WORK}/claims/{HC_PARSER_VERSION}/"
OUT = os.environ.get("HC_OUT", "courtcard/hc-data/v1/")
FORMAT = 1
MIN_LISTED = 3            # advocates with fewer cases get no profile file and are not in search (same as the site today)
PROFILE_CASES = 1000      # newest cases kept in a profile file; totals and opponents count every case
BUILD = 4                 # raise when the published files change shape, so the next worker builds again
CNR_BITS = 14             # 16384 case shards
STALE_CLAIM_S = 4 * 3600  # a claim older than this with no output is taken over (instance lost)
OUTCOME = {"pet_win": "p", "res_win": "r", "partial": "h"}

s3 = boto3.client("s3", region_name=REGION, config=Config(max_pool_connections=96, retries={"max_attempts": 8, "mode": "adaptive"}))
src = boto3.client("s3", region_name=REGION, config=Config(signature_version=UNSIGNED, max_pool_connections=32, retries={"max_attempts": 8}))


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, file=sys.stderr, flush=True)


def listing(client, bucket, prefix):
    for page in client.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix=prefix):
        yield from page.get("Contents", [])


def archives():
    """[(arc, etag, size)] of every tar in the dataset."""
    return [(o["Key"][len("data/tar/"):], o["ETag"].strip('"'), o["Size"]) for o in listing(src, SRC, "data/tar/") if o["Key"].endswith(".tar")]


def out_key(arc, etag):
    return f"{PARSED}{arc}.{etag.replace('-', '_')}.jsonl.gz"


def parsed_keys():
    return {o["Key"] for o in listing(s3, BUCKET, PARSED)}


# ------------------------------------------------------------------------------------------------ parse
class RangeReader(io.RawIOBase):
    """Sequential reader over an S3 object that reopens at the current offset when a long stream drops."""

    def __init__(self, key, size):
        self.key, self.size, self.pos, self.body = key, size, 0, None

    def readable(self):
        return True

    def readinto(self, b):
        if self.pos >= self.size:
            return 0
        for i in range(8):
            try:
                if self.body is None:
                    self.body = src.get_object(Bucket=SRC, Key=self.key, Range=f"bytes={self.pos}-")["Body"]
                n = self.body.readinto(b) if hasattr(self.body, "readinto") else None
                if n is None:
                    data = self.body.read(len(b)); n = len(data); b[:n] = data
                if n == 0 and self.pos < self.size:
                    raise IOError("short read")
                self.pos += n
                return n
            except Exception as e:
                self.body = None
                if i == 7:
                    raise
                log(f"  reopen {self.key} at {self.pos}: {e}")
                time.sleep(3 * (i + 1))


def parse_archive(arc, etag, size, workers):
    y, court, bench = re.match(r"year=(\d+)/court=([^/]+)/bench=([^/]+)/", arc).groups()
    meta, court_name = hc_load.meta_for(y, court, bench)
    t0 = time.time()
    rows, judge_keys = [], set()
    files = with_counsel = 0

    def take(name, loc, res):
        nonlocal with_counsel
        counsel, jk = res
        judge_keys.update(k for k in jk if len(k) >= 6)
        r = meta.get(name)
        stem = name[:-4]
        cnr = (getattr(r, "cnr", "") or stem.split("_")[0]).upper()
        d = str(getattr(r, "decision_date", "") or "")[:10] or (stem.rsplit("_", 1)[-1] if re.search(r"\d{4}-\d\d-\d\d$", stem) else "")
        if not re.match(r"\d{4}-\d\d-\d\d$", d):
            d = None
        judge = str(getattr(r, "judge", "") or "")
        bench_key = re.sub(r"[^a-z]", "", judge.lower())
        seen = {}
        for n, side, _ in counsel:      # same filters as hc_load.load_archive.merge
            key = re.sub(r"[^a-z]", "", n.lower())
            if len(key) < 5 or (bench_key and key in bench_key):
                continue
            if key not in seen or (seen[key][1] == "u" and side != "u"):
                seen[key] = (n, side)
        if seen:
            with_counsel += 1
        rows.append({"f": name, "c": cnr, "d": d, "t": str(getattr(r, "title", "") or "")[:300], "j": judge[:200],
                     "x": str(getattr(r, "disposal_nature", "") or "")[:100], "o": loc[0], "l": loc[1],
                     "k": [[n, s] for n, s in seen.values()]})

    with cf.ProcessPoolExecutor(workers) as ex:
        pending = {}
        with tarfile.open(fileobj=io.BufferedReader(RangeReader(f"data/tar/{arc}", size), 4 << 20), mode="r|") as tar:
            for m in tar:
                if not (m.isfile() and m.name.endswith(".pdf")):
                    continue
                blob = tar.extractfile(m).read()
                files += 1
                if files % 5000 == 0:
                    log(f"  {arc}: {files} PDFs, {time.time()-t0:.0f}s")
                pending[ex.submit(hc_load._pdf_counsel, blob)] = (os.path.basename(m.name), (m.offset_data, m.size))
                if len(pending) >= workers * 8:
                    done, _ = cf.wait(pending, return_when=cf.FIRST_COMPLETED)
                    for f in done:
                        name, loc = pending.pop(f)
                        try:
                            take(name, loc, f.result())
                        except Exception:
                            take(name, loc, ([], set()))
        for f in cf.as_completed(pending):
            name, loc = pending[f]
            try:
                take(name, loc, f.result())
            except Exception:
                take(name, loc, ([], set()))
    secs = time.time() - t0
    head = {"arc": arc, "etag": etag, "size": size, "year": int(y), "court": court, "court_name": court_name or f"High Court {court}",
            "bench": bench, "files": files, "with_counsel": with_counsel, "parser": HC_PARSER_VERSION, "secs": round(secs, 1),
            "host": socket.gethostname(), "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "judge_keys": sorted(judge_keys)}
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=6, mtime=0) as g:
        g.write((json.dumps(head, ensure_ascii=False) + "\n").encode())
        for r in rows:
            g.write((json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
    s3.put_object(Bucket=BUCKET, Key=out_key(arc, etag), Body=buf.getvalue(), ContentType="application/x-ndjson")
    log(f"  {arc}: {files} PDFs ({size/1e9:.2f} GB), {with_counsel} with counsel, {secs:.0f}s = {files/max(secs,1):.1f} PDF/s, {size/1e6/max(secs,1):.0f} MB/s")
    return head


def claim(arc, etag):
    key = f"{CLAIMS}{arc}.{etag.replace('-', '_')}"
    body = f"{socket.gethostname()} {time.time():.0f}".encode()
    try:
        s3.put_object(Bucket=BUCKET, Key=key, Body=body, IfNoneMatch="*")
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] not in ("PreconditionFailed", "ConditionalRequestConflict"):
            raise
    try:
        h = s3.head_object(Bucket=BUCKET, Key=key)
    except ClientError:
        return False
    if time.time() - h["LastModified"].timestamp() < STALE_CLAIM_S:
        return False
    try:   # stale: take it over, but only if nobody else did in between
        s3.put_object(Bucket=BUCKET, Key=key, Body=body, IfMatch=h["ETag"])
        return True
    except ClientError:
        return False


def pending_archives(only=None):
    done = parsed_keys()
    todo = [(a, e, s) for a, e, s in archives() if out_key(a, e) not in done and (not only or re.search(only, a))]
    todo.sort(key=lambda t: -t[2])      # largest first, so the tail of the run is short
    return todo


def parse_many(todo, workers, deadline=None):
    n = 0
    for arc, etag, size in todo:
        if deadline and time.time() > deadline:
            log("deadline reached; leaving the rest to the next run")
            break
        if os.path.exists("/tmp/hc-stop") or stop_requested():
            log("stop requested")
            break
        if not claim(arc, etag):
            continue
        for i in range(3):
            try:
                parse_archive(arc, etag, size, workers)
                n += 1
                break
            except Exception as e:
                log(f"  {arc}: attempt {i+1} failed: {e!r}")
                time.sleep(20)
    return n


def stop_requested():
    try:
        s3.head_object(Bucket=BUCKET, Key=f"{WORK}/STOP")
        return True
    except ClientError:
        return False


# ------------------------------------------------------------------------------------------------ build
HONORIFIC = re.compile(r"\b(hon'?ble|honourable|mr|mrs|ms|miss|shri|sri|smt|kumari|dr|justice|the|chief|acting|j)\b")


def judge_name_keys(judge_field):
    """hc_drop_judges: split the bench into judges, strip honorifics, keep letters."""
    out = set()
    for x in re.split(r",|&| and ", judge_field or ""):
        k = re.sub(r"[^a-z]", "", HONORIFIC.sub("", x.lower()))
        if len(k) >= 6:
            out.add(k)
    return out


def fnv1a(s):
    h = 0x811C9DC5
    for b in s.encode():
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def cnr_shard(cnr):
    return f"{fnv1a(cnr) & ((1 << CNR_BITS) - 1):04x}"


NUMBER = re.compile(r"/\s*(\d{1,7})\s*/\s*((?:19|20)\d{2})\b")


def number_key(court, title):
    """"7_26|617/2026" from a title such as "W.P.(C)/617/2026 of A Vs B" (only the part before " of "), else None."""
    m = NUMBER.search((title or "").split(" of ", 1)[0])
    return f"{court}|{int(m.group(1))}/{m.group(2)}" if m else None


NAME_STOP = {"mr", "mrs", "ms", "miss", "sri", "shri", "smt", "dr", "adv", "advocate", "senior", "sr", "and", "for", "the", "km", "kumari"}


def name_tokens(name):
    return {t for t in re.findall(r"[a-z]+", name.lower()) if len(t) >= 2 and t not in NAME_STOP}


def arc_of(parsed_key):
    """year=2024/court=7_26/bench=dhcdb/data.tar from a parsed-file key; the PDF is at pdf_base + this path."""
    return parsed_key[len(PARSED):].rsplit(".", 3)[0]


def read_parsed(key):
    body = s3.get_object(Bucket=BUCKET, Key=key)["Body"].read()
    # split on "\n" only: str.splitlines() also breaks on U+0085, U+2028 and others, which occur inside party names
    lines = gzip.decompress(body).decode().rstrip("\n").split("\n")
    return json.loads(lines[0]), (json.loads(l) for l in lines[1:])


class Publisher:
    """Writes gzip JSON objects under OUT, skipping any whose bytes are already there; removes leftovers at the end."""

    def __init__(self, dry=None):
        self.dry = dry
        self.have = {} if dry else {o["Key"]: o["ETag"].strip('"') for o in listing(s3, BUCKET, OUT)}
        self.wrote = set()
        self.puts = self.skipped = self.bytes = 0
        self.pool = cf.ThreadPoolExecutor(64)
        self.futs = []
        self.lock = threading.Lock()

    def put(self, path, obj, cache=3600):
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        body = gzip.compress(raw, compresslevel=9, mtime=0)
        key = OUT + path
        with self.lock:
            self.wrote.add(key)
            self.bytes += len(body)
        if self.dry:
            p = os.path.join(self.dry, path)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, "wb").write(raw)
            return
        if self.have.get(key) == hashlib.md5(body).hexdigest():
            self.skipped += 1
            return
        self.puts += 1
        self.futs.append(self.pool.submit(s3.put_object, Bucket=BUCKET, Key=key, Body=body, ContentType="application/json",
                                          ContentEncoding="gzip", CacheControl=f"public, max-age={cache}"))
        if len(self.futs) > 2000:
            self.drain()

    def drain(self):
        for f in self.futs:
            f.result()
        self.futs = []

    def finish(self):
        self.drain()
        stale = [k for k in self.have if k not in self.wrote]
        if not self.dry:
            for i in range(0, len(stale), 1000):
                s3.delete_objects(Bucket=BUCKET, Delete={"Objects": [{"Key": k} for k in stale[i:i + 1000]], "Quiet": True})
        log(f"published: {self.puts} objects uploaded, {self.skipped} unchanged, {len(stale)} removed, {self.bytes/1e6:.0f} MB gzip in all")
        return {"objects": len(self.wrote), "uploaded": self.puts, "unchanged": self.skipped, "removed": len(stale), "gzip_mb": round(self.bytes / 1e6)}


def build_court(court, files, pub, spool, numbers, search, slugs_taken):
    """Merge one court's parsed archives into cases and advocates; write its profiles; spool case records and search entries."""
    files.sort(key=lambda f: f[1])           # (key, arc): oldest year first, deterministic
    cases = {}
    judge_keys = set()
    spell = collections.defaultdict(collections.Counter)
    court_name = None
    n_orders = 0
    for key, arc in files:
        head, rows = read_parsed(key)
        court_name = head["court_name"] if not court_name or court_name.startswith("High Court ") else court_name
        judge_keys.update(head.get("judge_keys", []))
        for r in rows:
            n_orders += 1
            d = r["d"]
            c = cases.get(r["c"])
            if c is None:   # decided, first, orders, title, judge, disposal, bench, pdf, counsel{key: [name, side]}
                c = cases[r["c"]] = [None, None, 0, "", "", "", head["bench"], None, {}]
            c[2] += 1
            if d and (c[1] is None or d < c[1]):
                c[1] = d
            if d is None and c[0] is None or (d is not None and (c[0] is None or d >= c[0])):
                c[0] = d or c[0]
                c[6] = head["bench"]
                c[7] = [arc_of(key), r["o"], r["l"]]
                for i, k in ((3, "t"), (4, "j"), (5, "x")):
                    if r[k]:
                        c[i] = r[k]
            for n, side in r["k"]:
                n = person(n)
                if n is None:
                    continue
                k = re.sub(r"[^a-z]", "", n.lower())
                spell[k][n] += 1
                prev = c[8].get(k)
                if prev is None or (prev == "u" and side != "u"):
                    c[8][k] = side
    if not cases:
        return None
    court_name = court_name or f"High Court {court}"
    cslug = hc_load.court_slug(court_name)
    # judges are not counsel: names of the bench (metadata) and of the order headers
    for c in cases.values():
        judge_keys |= judge_name_keys(c[4])
    drop = {k for k in spell if k in judge_keys and len(k) >= 6}
    for c in cases.values():
        for k in drop & c[8].keys():
            del c[8][k]
    # advocates: most frequent spelling, slug as the Supabase loader makes it
    adv = {}
    for k, cnt in spell.items():
        if k in drop:
            continue
        name = max(cnt.items(), key=lambda kv: (kv[1], kv[0]))[0]
        slug = f"{hc_load._slugify(name)}-{cslug}"
        if slug in slugs_taken:
            slug = f"{hc_load._slugify(name)}-{cslug}-{hashlib.md5(k.encode()).hexdigest()[:4]}"
        slugs_taken.add(slug)
        adv[k] = {"slug": slug, "name": name, "apps": 0, "w": 0, "l": 0, "p": 0, "first_year": None, "last_year": None, "cases": []}
    years = collections.Counter()
    with_counsel = 0
    for cnr, c in cases.items():
        o = OUTCOME.get(hc_outcome(c[5]))
        y = int(c[0][:4]) if c[0] else None
        if y and not 1947 <= y <= time.gmtime().tm_year:      # a mistyped date (2047) says nothing about when anyone practised
            y = None
        if y:
            years[y] += 1
        if c[8]:
            with_counsel += 1
        for k, side in c[8].items():
            a = adv[k]
            a["apps"] += 1
            if side in "pr" and o in ("p", "r"):
                a["w" if side == o else "l"] += 1
            elif side in "pr" and o == "h":
                a["p"] += 1
            if y:
                a["first_year"] = y if a["first_year"] is None else min(a["first_year"], y)
                a["last_year"] = y if a["last_year"] is None else max(a["last_year"], y)
            a["cases"].append(cnr)
    listed = {k for k, a in adv.items() if a["apps"] >= MIN_LISTED}
    # who appears most in each kind of case, over every year; only advocates seen in the last three years are listed
    kind_cases = collections.Counter()
    tally = {k: {} for k in KINDS}       # kind -> advocate -> [cases, petitioner side, respondent side, favourable, unfavourable, partly]
    for c in cases.values():
        kind = kind_of(court, c[3])
        if not kind:
            continue
        kind_cases[kind] += 1
        o = OUTCOME.get(hc_outcome(c[5]))
        for k, side in c[8].items():
            x = tally[kind].setdefault(k, [0] * 6)
            x[0] += 1
            if side in "pr":
                x[1 if side == "p" else 2] += 1
                if o:
                    x[5 if o == "h" else 3 if o == side else 4] += 1
    recent = time.gmtime().tm_year - 3
    kinds = {}
    for kind in KINDS:
        rows = sorted(((k, x) for k, x in tally[kind].items() if k in listed and (adv[k]["last_year"] or 0) >= recent),
                      key=lambda kx: (-kx[1][0], adv[kx[0]]["slug"]))
        keep = {k: x for part in (rows, [r for r in rows if r[1][1] > r[1][2]], [r for r in rows if r[1][2] > r[1][1]]) for k, x in part[:40]}
        kinds[kind] = {"cases": kind_cases[kind], "rows": [[adv[k]["slug"], adv[k]["name"], *x, adv[k]["apps"], adv[k]["first_year"], adv[k]["last_year"]]
                                                          for k, x in rows if k in keep]}
    pub.put(f"kinds/{cslug}.json", {"court": court, "active_since": recent, "kinds": kinds})
    court_obj = {"code": court, "name": court_name, "slug": cslug}
    # case records -> spool (sharded later, across courts)
    for cnr, c in cases.items():
        rec = {"cnr": cnr, "court": court, "bench": c[6], "d": c[0], "first": c[1], "n": c[2], "t": c[3], "j": c[4], "disp": c[5],
               "o": OUTCOME.get(hc_outcome(c[5])), "pdf": c[7],
               "counsel": [[adv[k]["name"], s, adv[k]["slug"] if k in listed else None] for k, s in c[8].items()]}
        spool.write(cnr_shard(cnr), rec)
        nk = number_key(court, c[3])
        if nk:
            numbers.write(cnr_shard(nk), [nk, cnr, c[3][:160], c[0], c[2], rec["o"]])
    # profiles
    def peers(a_key, a_cases):
        opp, co = collections.Counter(), collections.Counter()
        for cnr in a_cases:
            cs = cases[cnr][8]
            me = cs[a_key]
            if me not in "pr":
                continue
            for k, s in cs.items():
                if k != a_key and s in "pr":
                    (co if s == me else opp)[k] += 1
        def top(cnt):
            return [{"slug": adv[k]["slug"] if k in listed else None, "name": adv[k]["name"], "apps": adv[k]["apps"], "n": n}
                    for k, n in cnt.most_common(10)]
        return top(opp), top(co)

    def card(a):
        return {k: a[k] for k in ("slug", "name", "apps", "w", "l", "p", "first_year", "last_year")} | {"court": court}

    for k in listed:
        a = adv[k]
        a["cases"].sort(key=lambda cnr: (cases[cnr][0] or "", cnr), reverse=True)
        opp, co = peers(k, a["cases"])
        pub.put(f"adv/{a['slug']}.json", {
            "advocate": card(a), "court": court_obj, "cases_total": a["apps"],
            "cases": [{"cnr": cnr, "d": cases[cnr][0], "t": cases[cnr][3], "j": cases[cnr][4], "disp": cases[cnr][5],
                       "o": OUTCOME.get(hc_outcome(cases[cnr][5])), "side": cases[cnr][8][k], "n": cases[cnr][2], "pdf": cases[cnr][7]}
                      for cnr in a["cases"][:PROFILE_CASES]],
            "opponents": opp, "cocounsel": co})
        e = [a["slug"], a["name"], court, a["apps"], a["w"], a["l"], a["p"], a["first_year"], a["last_year"]]
        for t in name_tokens(a["name"]):
            search[t[:2]].append((t, e))
    top = sorted((adv[k] for k in listed), key=lambda a: -a["apps"])[:200]
    ys = sorted(years)
    # the range shown starts where the record becomes continuous, so a few stray or placeholder dates (1950) do not stretch it
    lo = ys[-1] if ys else None
    for y in reversed(ys):
        if lo - y > 2:
            break
        lo = y
    summary = court_obj | {"cases": len(cases), "cases_with_counsel": with_counsel, "orders": n_orders, "archives": len(files),
                           "advocates": len(listed), "advocates_all": len(adv), "from": lo, "to": max(ys) if ys else None,
                           "years": {str(y): years[y] for y in sorted(ys)}}
    pub.put(f"courts/{cslug}.json", summary | {"top": [card(a) for a in top]})
    log(f"  {court} {court_name}: {len(cases)} cases ({with_counsel} with counsel), {n_orders} orders, {len(adv)} names, {len(listed)} listed, {len(drop)} judges dropped")
    return summary


class Spool:
    """Case records grouped on local disk by shard prefix (256 files), so memory stays flat across courts."""

    def __init__(self):
        self.dir = tempfile.mkdtemp(prefix="hc-spool-", dir=os.environ.get("HC_TMP"))
        self.fh = {}

    def write(self, shard, rec):
        p = shard[:2]
        f = self.fh.get(p) or self.fh.setdefault(p, gzip.open(os.path.join(self.dir, p), "at", compresslevel=1))
        f.write(shard + "\t" + json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")

    def groups(self):
        for f in self.fh.values():
            f.close()
        for p in sorted(self.fh):
            by = collections.defaultdict(list)
            with gzip.open(os.path.join(self.dir, p), "rt") as f:
                for line in f:
                    s, rec = line.split("\t", 1)
                    by[s].append(rec)
            os.remove(os.path.join(self.dir, p))
            yield from by.items()


def build(a):
    t0 = time.time()
    keys = sorted(parsed_keys())
    by_court = collections.defaultdict(list)
    for k in keys:
        arc = k[len(PARSED):]
        m = re.search(r"court=([^/]+)/", arc)
        if m and (not a.courts or m.group(1) in a.courts):
            by_court[m.group(1)].append((k, arc))
    pub = Publisher(dry=a.dry)
    spool, numbers = Spool(), Spool()
    search = collections.defaultdict(list)
    slugs = set()
    courts = []
    for court in sorted(by_court, key=lambda c: -len(by_court[c])):
        s = build_court(court, by_court[court], pub, spool, numbers, search, slugs)
        if s:
            courts.append(s)
    # case shards
    n_cases = 0
    for shard, recs in spool.groups():
        n_cases += len(recs)
        objs = sorted((json.loads(r) for r in recs), key=lambda r: r["cnr"])
        pub.put(f"cnr/{shard}.json", {r["cnr"]: {k: v for k, v in r.items() if k != "cnr"} for r in objs}, cache=3600)
    # case-number shards: "court|number/year" -> [[cnr, title, latest order, orders, outcome]], newest first
    n_numbers = 0
    for shard, recs in numbers.groups():
        by = collections.defaultdict(list)
        for r in recs:
            nk, *rest = json.loads(r)
            by[nk].append(rest)
        n_numbers += len(recs)
        pub.put(f"num/{shard}.json", {k: sorted(by[k], key=lambda e: (e[2] or "", e[0]), reverse=True) for k in sorted(by)}, cache=3600)
    # name search: entries by the first two letters of each name word; crowded prefixes split to three letters
    prefixes = {}
    for p2, ents in sorted(search.items()):
        if len(ents) > 4000:
            sub = collections.defaultdict(list)
            for t, e in ents:
                sub[t[:3]].append(e)
            for p3, es in sub.items():
                put_search(pub, p3, es); prefixes[p3] = len(es)
        else:
            put_search(pub, p2, [e for _, e in ents]); prefixes[p2] = len(ents)
    courts.sort(key=lambda c: -c["cases"])
    total = {"cases": sum(c["cases"] for c in courts), "cases_with_counsel": sum(c["cases_with_counsel"] for c in courts),
             "orders": sum(c["orders"] for c in courts), "advocates": sum(c["advocates"] for c in courts),
             "advocates_all": sum(c["advocates_all"] for c in courts), "archives": len(keys), "numbered": n_numbers}
    pub.put("courts.json", courts, cache=600)
    pub.put("search/index.json", {"prefixes": prefixes}, cache=600)
    manifest = {"format": FORMAT, "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "parser": HC_PARSER_VERSION,
                "totals": total, "min_listed": MIN_LISTED, "profile_cases": PROFILE_CASES, "cnr_bits": CNR_BITS,
                "source": "indian-high-court-judgments (AWS Open Data, CC-BY-4.0), s3://indian-high-court-judgments",
                "pdf_base": f"https://{SRC}.s3.{REGION}.amazonaws.com/data/tar/"}
    stats = pub.finish()
    manifest["objects"] = stats["objects"] + 1
    if not a.dry:
        s3.put_object(Bucket=BUCKET, Key=OUT + "manifest.json", Body=gzip.compress(json.dumps(manifest, indent=1).encode(), mtime=0),
                      ContentType="application/json", ContentEncoding="gzip", CacheControl="public, max-age=300")
        s3.put_object(Bucket=BUCKET, Key=f"{WORK}/runs/build-{time.strftime('%Y%m%dT%H%M%S')}.json",
                      Body=json.dumps(manifest | {"publish": stats, "secs": round(time.time() - t0)}, indent=1).encode())
    else:
        json.dump(manifest, open(os.path.join(a.dry, "manifest.json"), "w"), indent=1)
    log(f"build done in {time.time()-t0:.0f}s: {total}")
    return manifest


def put_search(pub, prefix, ents):
    seen, out = set(), []
    for e in sorted(ents, key=lambda e: -e[3]):
        if e[0] not in seen:
            seen.add(e[0]); out.append(e)
    pub.put(f"search/{prefix}.json", out, cache=3600)


# ------------------------------------------------------------------------------------------------ worker
def imds(path):
    try:
        tok = urllib.request.urlopen(urllib.request.Request("http://169.254.169.254/latest/api/token", method="PUT",
                                                            headers={"X-aws-ec2-metadata-token-ttl-seconds": "300"}), timeout=2).read().decode()
        return urllib.request.urlopen(urllib.request.Request(f"http://169.254.169.254/latest/{path}",
                                                             headers={"X-aws-ec2-metadata-token": tok}), timeout=2).read().decode()
    except Exception:
        return None


def work(a):
    """Parse until nothing is left to claim; the worker that sees every archive parsed runs the build (once per parse state)."""
    deadline = time.time() + a.hours * 3600
    workers = os.cpu_count() or 2
    while True:
        todo = pending_archives(a.only)
        log(f"{len(todo)} archives pending ({sum(t[2] for t in todo)/1e9:.1f} GB)")
        if not todo:
            break
        if parse_many(todo, workers, deadline) == 0:
            break     # everything left is claimed by others, or we must stop
        if time.time() > deadline or stop_requested():
            return
    if pending_archives(a.only) or a.no_build or stop_requested():
        log("not building: archives still pending elsewhere, or build disabled")
        return
    state = hashlib.md5("\n".join([f"build {BUILD}"] + sorted(parsed_keys())).encode()).hexdigest()[:16]
    try:
        s3.put_object(Bucket=BUCKET, Key=f"{WORK}/builds/{state}", Body=socket.gethostname().encode(), IfNoneMatch="*")
    except ClientError:
        log(f"build {state} already done or running elsewhere")
        return
    a.courts, a.dry = None, None
    try:
        build(a)
    except BaseException:
        s3.delete_object(Bucket=BUCKET, Key=f"{WORK}/builds/{state}")   # let the next worker try this build again
        raise


def status(_a):
    arcs = archives()
    done = parsed_keys()
    left = [(a, e, s) for a, e, s in arcs if out_key(a, e) not in done]
    print(f"{len(arcs)} archives ({sum(s for _, _, s in arcs)/1e9:.0f} GB); parsed {len(arcs)-len(left)}; "
          f"pending {len(left)} ({sum(s for _, _, s in left)/1e9:.0f} GB)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("work"); p.add_argument("--hours", type=float, default=40); p.add_argument("--only"); p.add_argument("--no-build", action="store_true")
    p = sub.add_parser("parse"); p.add_argument("archives", nargs="+"); p.add_argument("--workers", type=int, default=os.cpu_count() or 2)
    p = sub.add_parser("build"); p.add_argument("--courts", nargs="*"); p.add_argument("--dry", help="write plain JSON to this folder instead of S3")
    sub.add_parser("status")
    a = ap.parse_args()
    if a.cmd == "parse":
        idx = {x[0]: x for x in archives()}
        for arc in a.archives:
            parse_archive(*idx[arc], a.workers)
    else:
        {"work": work, "build": build, "status": status}[a.cmd](a)
