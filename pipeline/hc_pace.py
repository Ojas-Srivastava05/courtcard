"""How long High Court cases take, and court standings for advocates built from results and time together.

  python pipeline/hc_pace.py OUT_DIR                     # everything (about 18 million cases; needs ~10 GB of memory)
  python pipeline/hc_pace.py OUT_DIR --shards 128        # a sample of the case shards, for testing
  python pipeline/hc_pace.py --test                      # the rules on made-up cases

Reads only public files: the published case record (docs/hc-data-v1.md) and the registration dates in the open dataset's
metadata. Method (also on /methodology/):

* A case's time runs from its registration to the latest order on record, for cases with a recorded disposal.
* It is compared only with cases of the same court, the same case type ("CRL.A", not all criminal work) and the same year
  of decision, when there are at least MIN_COHORT of them. `time` is the share of those cases that took longer: 50 is usual.
* Cases closed because nobody appeared are left out of the time comparison, so they earn no credit for being quick.
* A result is compared with the usual rate for the same court, case type and side. A case closed because nobody pursued it
  is an unfavourable end for the side that filed it, and is not scored for the other side.
* Both are pulled towards "usual" for small records (K_TIME, K_RESULT notional average cases).
* Position: the average of the advocate's place by result and place by time. Neither alone decides it.

Adjournments and single missed hearings are not used: the open data has little more than the final order of each case."""
import argparse
import collections
import concurrent.futures as cf
import datetime
import gzip
import hashlib
import io
import json
import os
import random
import re
import sys
import time
import urllib.request

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hc_kinds import KINDS, _TYPE, kind_of  # noqa: E402

BASE = "https://d2d3jf42rb85gn.cloudfront.net/courtcard/hc-data/v1/"
SRC = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com"
MIN_COHORT = 30       # cases needed before a group is used as a yardstick
MIN_TIME = 20         # an advocate needs this many timed cases ...
MIN_RESULT = 10       # ... and this many with a clear result, to have a position
K_TIME, K_RESULT = 20, 15
RECENT = 3            # listed only if seen in the last three years; "how long" figures use cases decided since then
MAX_ROWS = 1000       # per court and kind, those with most cases
OUT_CODE = {"p": 1, "r": 2, "h": 3}
LAPSED = 4
SIDE = {"p": 1, "r": 2, "u": 0}
# closed because the side that filed did not turn up or follow up ("DISMISSED FOR DEFAULT", "want of prosecution")
# Bombay's "Disposed off/Dismissed for default" is a catch-all: of 24 such orders read, 4 were for non-appearance. Not counted.
NO_SHOW = re.compile(r"^(?!.*dispos).*(?:\bdefault\b|(?:non|want of)[\s-]*prosecution|non[\s-]*appearance)", re.I)
# law firms, and labels read as names, have no place in a list of advocates (they still count as cases of the court)
NOT_LISTED = re.compile(r"\bassociates\b|\bchambers\b|\bllp\b|\blaw (?:firm|global|juris)\b|^(?:live|sbg) law$|\btoday$|"
                        r"^(?:supp|add|addl|sr)[\s.-]*(?:scc|cgc|pccg|ag|aag|gp|[ivx]+)$", re.I)
EPOCH = datetime.date(1970, 1, 1).toordinal()


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, file=sys.stderr, flush=True)


def request(url, tries=7, method="GET", **headers):
    """(headers, body), trying again after network trouble; a file that is not there fails at once."""
    for i in range(tries):
        try:
            rq = urllib.request.Request(url, method=method, headers={"User-Agent": "courtcard-pipeline", **headers})
            with urllib.request.urlopen(rq, timeout=90) as r:
                return r.headers, r.read()
        except Exception as e:
            if i == tries - 1 or getattr(e, "code", 0) in (403, 404):
                raise
            time.sleep(1.5 * 2 ** i)


def fetch(url):
    b = request(url)[1]
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b


def key(cnr):
    return int.from_bytes(hashlib.blake2b(cnr.upper().encode(), digest_size=8).digest(), "little")


def day(s):
    """Days since 1970 for "2024-05-31"; None for a missing or impossible date."""
    try:
        d = datetime.date.fromisoformat((s or "")[:10])
    except ValueError:
        return None
    return d.toordinal() - EPOCH if 1947 <= d.year <= datetime.date.today().year else None


def type_code(title):
    m = _TYPE.match((title or "").split(" of ", 1)[0])
    return re.sub(r"[^A-Z0-9]", "", m.group(1).upper()) if m else ""


def shard_cases(shards):
    """Arrays for some case shards: one row per decided case, and one row per advocate in it (advocates with a profile only)."""
    ks, ds, ct, oc, ns, names = [], [], [], [], [], {}
    ai, asl, asd = [], [], []
    cts, slugs = {}, {}
    with cf.ThreadPoolExecutor(12) as ex:
        for body in ex.map(lambda s: fetch(f"{BASE}cnr/{s:04x}.json"), shards):
            for cnr, r in json.loads(body).items():
                d = day(r["d"])
                if d is None or not r["disp"]:
                    continue
                code = type_code(r["t"])
                if not code:
                    continue
                t = (r["court"], code)
                if t not in cts:
                    cts[t] = len(cts)
                    names[t] = kind_of(r["court"], r["t"]) or ""
                i = len(ks)
                ks.append(key(cnr)); ds.append(d); ct.append(cts[t]); oc.append(OUT_CODE.get(r["o"], 0))
                ns.append(bool(NO_SHOW.search(r["disp"])))
                for name, side, slug in r["counsel"]:
                    if slug and not NOT_LISTED.search(name):
                        ai.append(i); asd.append(SIDE.get(side, 0))
                        asl.append(slugs.setdefault((slug, name), len(slugs)))
    return (np.array(ks, "u8"), np.array(ds, "i4"), np.array(ct, "i4"), np.array(oc, "i1"), np.array(ns, "?"), [(*t, names[t]) for t in cts],
            np.array(ai, "i8"), np.array(asl, "i4"), np.array(asd, "i1"), list(slugs))


def metadata_files():
    keys, token = [], ""
    while True:
        x = fetch(f"{SRC}/?list-type=2&prefix=metadata/parquet/{token}").decode()
        keys += [k for k in re.findall(r"<Key>([^<]+)</Key>", x) if k.endswith(".parquet")]
        m = re.search(r"<NextContinuationToken>([^<]+)<", x)
        if not m:
            return keys
        token = "&continuation-token=" + urllib.request.quote(m.group(1), safe="")


class RangeFile(io.RawIOBase):
    """A remote file read in ranges, so a parquet file's two small columns cost a small download."""

    def __init__(self, url):
        self.url, self.pos = url, 0
        self.size = int(request(url, method="HEAD")[0]["Content-Length"])

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off + (0 if whence == 0 else self.pos if whence == 1 else self.size)
        return self.pos

    def read(self, n=-1):
        n = self.size - self.pos if n is None or n < 0 else min(n, self.size - self.pos)
        if n <= 0:
            return b""
        b = request(self.url, Range=f"bytes={self.pos}-{self.pos + n - 1}")[1]
        self.pos += len(b)
        return b

    def readinto(self, buf):
        b = self.read(len(buf))
        buf[:len(b)] = b
        return len(b)


def registrations(path):
    import pyarrow.parquet as pq
    t = pq.read_table(RangeFile(f"{SRC}/{urllib.request.quote(path)}"), columns=["cnr", "date_of_registration"])
    ks, ds = [], []
    for cnr, s in zip(t.column(0).to_pylist(), t.column(1).to_pylist()):
        m = re.match(r"(\d\d)-(\d\d)-(\d{4})$", s or "")
        d = day(f"{m[3]}-{m[2]}-{m[1]}" if m else s)
        if cnr and d is not None:
            ks.append(key(cnr)); ds.append(d)
    return np.array(ks, "u8"), np.array(ds, "i4")


def registrations_many(paths):
    with cf.ThreadPoolExecutor(6) as ex:
        got = list(ex.map(registrations, paths))
    return np.concatenate([k for k, _ in got]), np.concatenate([d for _, d in got])


def standings(cases, app, names, recent_year):
    """cases: k(days) kind court code year outcome; app: case, slug, side. Returns {(court, kind): (listed, rows)}."""
    c = cases
    grp = c.groupby(["court", "code", "year"], sort=False)["days"]
    size = grp.transform("size").to_numpy()
    longer = (100 * (1 - (grp.rank(method="average").to_numpy() - 0.5) / size)).astype("f4")
    longer[size < MIN_COHORT] = np.nan
    longer[c["no_show"].to_numpy()] = np.nan          # a case closed because nobody came is not a quick case
    i = app["case"].to_numpy()
    a = pd.DataFrame({"slug": app["slug"].to_numpy(), "court": c["court"].to_numpy()[i], "kind": c["kind"].to_numpy()[i],
                      "code": c["code"].to_numpy()[i], "side": app["side"].to_numpy(), "year": c["year"].to_numpy()[i],
                      "longer": longer[i]})
    # usual result for the side: over cases, not over advocates, so a crowded bench of counsel does not weigh more
    # LAPSED: closed because the side that filed did not pursue it. Unfavourable for that side; says nothing about the other side.
    oc = np.where((c["outcome"].to_numpy() == 0) & c["no_show"].to_numpy(), LAPSED, c["outcome"].to_numpy())
    a["o"] = oc[i]
    s = c.assign(v=np.select([oc == 1, oc == 3], [1.0, 0.5], 0.0))[["court", "code", "v"]]
    for col, rows in (("base_p", oc > 0), ("base_r", (oc > 0) & (oc != LAPSED))):
        b = s[rows].groupby(["court", "code"])["v"].agg(["mean", "size"])
        a = a.merge(b[b["size"] >= MIN_COHORT]["mean"].rename(col).reset_index(), on=["court", "code"], how="left")
    a["base"] = np.where(a["side"] == 1, a["base_p"], a["base_r"])
    scored = (a["o"].to_numpy() > 0) & (a["side"].to_numpy() > 0) & ~((a["o"] == LAPSED) & (a["side"] == 2)).to_numpy() & a["base"].notna().to_numpy()
    side_p = a["side"].to_numpy() == 1
    o = a["o"].to_numpy()
    got = np.select([o == 3, o == 1], [0.5, side_p.astype(float)], (~side_p).astype(float))
    exp = np.where(side_p, a["base"], 1 - a["base"])
    a["scored"] = scored
    a["got"] = np.where(scored, got, 0.0)
    a["diff"] = np.where(scored, got - exp, 0.0)
    a["timed"] = a["longer"].notna()
    a["longer"] = a["longer"].fillna(0)
    a["p"], a["r"] = side_p, a["side"].to_numpy() == 2
    out = {}
    for kind in ("all", *KINDS):
        part = a if kind == "all" else a[a["kind"] == kind]
        if not len(part):
            continue
        g = part.groupby(["court", "slug"], sort=False).agg(n=("year", "size"), p=("p", "sum"), r=("r", "sum"), timed=("timed", "sum"),
                                                            longer=("longer", "sum"), scored=("scored", "sum"), got=("got", "sum"),
                                                            diff=("diff", "sum"), first=("year", "min"), last=("year", "max")).reset_index()
        g = g[(g["timed"] >= MIN_TIME) & (g["scored"] >= MIN_RESULT) & (g["last"] >= recent_year)]
        for court, x in g.groupby("court"):
            eligible = len(x)
            x = x.nlargest(MAX_ROWS, "n").copy()
            x["time"] = (x["longer"] + 50 * K_TIME) / (x["timed"] + K_TIME)
            x["rel"] = 100 * x["diff"] / (x["scored"] + K_RESULT)
            x["score"] = x["time"].rank(ascending=False) + x["rel"].rank(ascending=False)
            x = x.sort_values(["score", "n"], ascending=[True, False])
            out[court, kind] = (eligible, [[*names[r.slug], int(r.n), int(r.p), int(r.r), int(r.scored), round(100 * r.got / r.scored),
                                            round(r.rel, 1), int(r.timed), round(r.time, 1), int(r.first), int(r.last)] for r in x.itertuples()])
    return out


def durations(cases, codes, recent_year):
    """{court: {kind: how long cases decided since recent_year took}}, with 5% steps so a page can place one case among them."""
    out = collections.defaultdict(dict)

    def one(d):
        q = np.percentile(d, range(0, 101, 5))
        return {"n": int(len(d)), "q": [int(round(v)) for v in q]}

    for kind in ("all", *KINDS):
        x = cases if kind == "all" else cases[cases["kind"] == kind]
        rec = x[x["year"] >= recent_year]
        by_year = x[x["year"] >= recent_year - 12].groupby(["court", "year"])["days"].agg(["median", "size"])
        for court, g in rec.groupby("court"):
            if len(g) < MIN_COHORT:
                continue
            e = one(g["days"].to_numpy())
            e["no_show"] = int(g["no_show"].sum())
            e["years"] = [[int(y), int(v["median"]), int(v["size"])] for y, v in by_year.loc[court].iterrows() if v["size"] >= MIN_COHORT]
            if kind != "all":
                e["types"] = [[codes[t], *(lambda o: (o["n"], o["q"][10], o["q"][18]))(one(t_g["days"].to_numpy()))]
                              for t, t_g in sorted(g.groupby("code"), key=lambda kv: -len(kv[1]))[:8] if len(t_g) >= MIN_COHORT]
            out[court][kind] = e
    return out


def test():
    rng = np.random.default_rng(1)
    n = 6000
    # two case types in one court: "A" is slow, "B" is quick. Slug 0 does only A at the usual speed, slug 1 only A but quickly and
    # with better results, slug 2 only B at the usual speed.
    who = rng.integers(0, 3, n)
    code = np.where(who == 2, 1, 0)
    days = np.where(code == 0, rng.integers(1000, 3000, n), rng.integers(10, 60, n))
    days = np.where((who == 1), days * 0.6, days).astype(int)
    out = np.where(rng.random(n) < np.where(who == 1, 0.8, 0.5), 1, 2)
    cases = pd.DataFrame({"court": 0, "code": code, "year": 2025, "kind": "criminal", "days": days, "outcome": out, "no_show": False})
    app = pd.DataFrame({"case": np.arange(n), "slug": who, "side": 1})
    el, rows = standings(cases, app, [("a", "A"), ("b", "B"), ("c", "C")], 2023)[0, "criminal"]
    assert el == 3 and rows[0][0] == "b", rows
    r = {x[0]: x for x in rows}
    assert abs(r["c"][9] - 50) < 1 and abs(r["c"][7]) < 1, r["c"]          # quick case type earns nothing by itself
    assert r["b"][9] > 60 > 50 > r["a"][9] and r["b"][7] > 5 > -5 > r["a"][7], (r["a"], r["b"])
    # losing side: a respondent's advocate is favourable when the petition is dismissed
    app2 = app.assign(side=2)
    r2 = {x[0]: x for x in standings(cases, app2, [("a", "A"), ("b", "B"), ("c", "C")], 2023)[0, "all"][1]}
    assert r2["b"][7] < 0 < r2["a"][7]
    # cases closed for non-appearance earn no credit for time
    early = cases.assign(no_show=(who == 1) & (days < 1200))
    r3 = {x[0]: x for x in standings(early, app, [("a", "A"), ("b", "B"), ("c", "C")], 2023)[0, "all"][1]}
    assert r3["b"][8] < r["b"][8] and r3["b"][9] < r["b"][9], (r3["b"], r["b"])
    # lapsed cases: a loss for the filing side, no score for the other
    lap = cases.assign(no_show=(who == 0) & (out == 1), outcome=np.where((who == 0) & (out == 1), 0, out))
    lp = {x[0]: x for x in standings(lap, app, [("a", "A"), ("b", "B"), ("c", "C")], 2023)[0, "all"][1]}
    lr = {x[0]: x for x in standings(lap, app2, [("a", "A"), ("b", "B"), ("c", "C")], 2023)[0, "all"][1]}
    assert lp["a"][6] == 0 and lp["a"][5] == (who == 0).sum() and lr["a"][5] == ((who == 0) & (out == 2)).sum(), (lp["a"], lr["a"])
    cases["no_show"] = who == 0
    d = durations(cases, ["A", "B"], 2023)[0]["criminal"]
    assert d["n"] == n and d["no_show"] == (who == 0).sum() and len(d["q"]) == 21 and d["q"] == sorted(d["q"]) and {t[0] for t in d["types"]} == {"A", "B"}
    assert day("2047-01-01") is None and day("1212-12-12") is None and day("1970-01-02") == 1 and day("") is None
    assert type_code("W.P.(C)/617/2026 of A Vs B") == "WPC" and type_code("no number") == ""
    for x, want in (("Disposed off/Dismissed for default", 0), ("Dispossed Off/Dismiss for Default", 0), ("DISMISSED FOR DEFAULT", 1), ("Dismiss For Default/Want of Prosecution", 1), ("DISMISSED FOR NON-PROSECUTION", 1),
                    ("D.F.D. FOR NON APPEARANCE", 1), ("DISMISSED", 0), ("WITHDRAWN BY PROSECUTION", 0)):
        assert bool(NO_SHOW.search(x)) == bool(want), x
    for x, want in (("Desai Associates", 1), ("Live Law", 1), ("Sr. Cgc", 1), ("Sr. -Iii", 1), ("J. Today", 1), ("Ag Joshi", 0), ("S. K. Law", 0),
                    ("C. N. Prabhakaran Sr", 0), ("Sr. V. Tekchand", 0)):
        assert bool(NOT_LISTED.search(x)) == bool(want), x
    print("ok")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out", nargs="?")
    ap.add_argument("--shards", type=int, default=16384)
    ap.add_argument("--workers", type=int, default=os.cpu_count())
    ap.add_argument("--test", action="store_true")
    a = ap.parse_args()
    if a.test:
        return test()
    manifest = json.loads(fetch(BASE + "manifest.json"))
    courts = json.loads(fetch(BASE + "courts.json"))
    n_shards = min(a.shards, 1 << manifest["cnr_bits"])
    chunks = [list(range(i, min(i + 64, n_shards))) for i in range(0, n_shards, 64)]
    ctid, slugid, names, codes = {}, {}, [], []
    K, D, T, O, NS, AI, AS, AD = [], [], [], [], [], [], [], []
    base = 0
    with cf.ProcessPoolExecutor(a.workers) as ex:
        for j, (k, d, t, o, no, tl, ai, asl, asd, sl) in enumerate(ex.map(shard_cases, chunks)):
            tm = np.array([ctid.setdefault(x, len(ctid)) for x in tl] or [0], "i4")
            for s, nm in sl:
                if s not in slugid:
                    slugid[s] = len(names); names.append((s, nm))
            sm = np.array([slugid[s] for s, _ in sl] or [0], "i4")
            K.append(k); D.append(d); T.append(tm[t]); O.append(o); NS.append(no); AI.append(ai + base); AS.append(sm[asl]); AD.append(asd)
            base += len(k)
            if j % 32 == 0:
                log(f"case shards {(j + 1) * 64}/{n_shards}: {base:,} decided cases")
        K, D, T, O, NS = map(np.concatenate, (K, D, T, O, NS))
        log(f"{len(K):,} decided cases, {len(names):,} advocates; reading registration dates")
        rk, rd = [], []
        files = metadata_files()
        random.Random(1).shuffle(files)                # large and small files evenly over the workers
        batches = [files[i:i + 12] for i in range(0, len(files), 12)]
        for j, (k, d) in enumerate(ex.map(registrations_many, batches)):
            keep = np.isin(k, K) if n_shards < 4096 else slice(None)
            rk.append(k[keep]); rd.append(d[keep])
            if j % 20 == 0:
                log(f"metadata {min(len(files), 12 * (j + 1))}/{len(files)}")
    rk, rd = np.concatenate(rk), np.concatenate(rd)
    order = np.lexsort((rd, rk))                      # earliest registration first for each case
    rk, rd = rk[order], rd[order]
    at = np.searchsorted(rk, K)
    at[at == len(rk)] = 0
    found = rk[at] == K
    days = np.where(found, D - rd[at], -1)
    ok = days >= 0
    log(f"registration found for {found.mean():.1%}; usable time for {ok.mean():.1%}")
    tl = list(ctid)
    court_codes = [c["code"] for c in courts]
    cidx = np.array([court_codes.index(t[0]) if t[0] in court_codes else -1 for t in tl], "i2")
    codes = [t[1] for t in tl]
    kinds = pd.Categorical([t[2] for t in tl], categories=["", *KINDS])
    year = (D.astype("datetime64[D]").astype("datetime64[Y]").astype("i4") + 1970).astype("i2")
    cases = pd.DataFrame({"court": cidx[T], "code": T, "year": year, "kind": pd.Categorical.from_codes(kinds.codes[T], categories=kinds.categories),
                          "days": days.astype("i4"), "outcome": O, "no_show": NS})
    new = np.cumsum(ok) - 1
    AI, AS, AD = np.concatenate(AI), np.concatenate(AS), np.concatenate(AD)
    keep = ok[AI]
    app = pd.DataFrame({"case": new[AI[keep]], "slug": AS[keep], "side": AD[keep]})
    cases = cases[ok].reset_index(drop=True)
    del AI, AS, AD, K, D, T, O, rk, rd, days, order, at, found, new
    recent = int(manifest["generated"][:4]) - RECENT
    dur = durations(cases, codes, recent)
    log("durations done")
    st = standings(cases, app, names, recent)
    log("standings done")
    os.makedirs(a.out, exist_ok=True)

    def write(name, obj):
        with open(os.path.join(a.out, name), "w") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

    index = {"record": manifest["generated"], "since": recent, "min_time": MIN_TIME, "min_result": MIN_RESULT, "timed_cases": len(cases), "courts": []}
    for i, c in enumerate(courts):
        have = {}
        for kind in ("all", *KINDS):
            if (i, kind) in st:
                n, rows = st[i, kind]
                have[kind] = n
                write(f"standings-{c['slug']}-{kind}.json", {"court": c["code"], "kind": kind, "eligible": n, "rows": rows})
        index["courts"].append({"code": c["code"], "name": c["name"], "slug": c["slug"], "standings": have, "time": dur.get(i, {})})
    write("index.json", index)
    size = sum(os.path.getsize(os.path.join(a.out, f)) for f in os.listdir(a.out))
    log(f"wrote {len(os.listdir(a.out))} files, {size / 1e6:.1f} MB")
    if a.shards >= 16384 and (len(cases) < 5_000_000 or sum(bool(c["standings"]) for c in index["courts"]) < 20):
        raise SystemExit("too few timed cases or courts; not publishing")


if __name__ == "__main__":
    main()
