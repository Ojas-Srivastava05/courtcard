"""Parse one or more years of Supreme Court judgments into compact per-year records.

    .venv/bin/python pipeline/sc_parse.py 2024 2025            # use data/text/<year> if present, else download
    .venv/bin/python pipeline/sc_parse.py 1950-2026 --fetch    # always download (CI)

For each year writes data/parsed/sc/<year>.jsonl.gz (one judgment per line) and writes
data/parsed/sc/<year>.info.json with the source ETags and PARSER_VERSION, so later runs can skip
years whose source files and parser are unchanged.
"""
import argparse, gzip, json, os, re, shutil, subprocess, sys, tarfile, tempfile, urllib.request
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime

import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
from extract import PARSER_VERSION, parse_counsel, mark_arguing, jurisdiction, subject_area, outcome  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://indian-supreme-court-judgments.s3.amazonaws.com"
OUT = os.path.join(ROOT, "data/parsed/sc")


def years_arg(items):
    ys = []
    for it in items:
        if "-" in it:
            a, b = it.split("-")
            ys += list(range(int(a), int(b) + 1))
        else:
            ys.append(int(it))
    return sorted(set(ys))


def head(url):
    req = urllib.request.Request(url, method="HEAD")
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.headers.get("ETag", "").strip('"'), int(r.headers.get("Content-Length", 0))


def source_etags(year):
    out = {}
    for k, u in (("tar", f"{BASE}/data/tar/year={year}/english/english.tar"),
                 ("meta", f"{BASE}/metadata/parquet/year={year}/metadata.parquet")):
        try:
            out[k] = head(u)[0]
        except Exception:  # noqa: BLE001  (a year may have no tar yet)
            out[k] = None
    return out


def _pdftotext(pdf):
    txt = pdf[:-4] + ".txt"
    subprocess.run(["pdftotext", pdf, txt], stderr=subprocess.DEVNULL, check=False)
    os.remove(pdf)
    return txt


def fetch_texts(year, work, tries=3):
    for i in range(tries):
        try:
            return _fetch_texts(year, work)
        except Exception as e:  # noqa: BLE001
            print(f"{year}: download failed ({e}), retry {i + 1}")
            shutil.rmtree(os.path.join(work, str(year)), ignore_errors=True)
            if i == tries - 1:
                raise


def _fetch_texts(year, work):
    """Stream the year's tar, convert every PDF to text, keep only text."""
    tdir = os.path.join(work, str(year))
    os.makedirs(tdir, exist_ok=True)
    url = f"{BASE}/data/tar/year={year}/english/english.tar"
    with urllib.request.urlopen(url, timeout=600) as r, tarfile.open(fileobj=r, mode="r|") as tf:
        pdfs = []
        for m in tf:
            if not m.isfile() or not m.name.endswith(".pdf"):
                continue
            dst = os.path.join(tdir, os.path.basename(m.name))
            with tf.extractfile(m) as src, open(dst, "wb") as fh:
                shutil.copyfileobj(src, fh)
            pdfs.append(dst)
    with ProcessPoolExecutor() as ex:
        list(ex.map(_pdftotext, pdfs, chunksize=8))
    return tdir


def _date(raw, year):
    for fmt in ("%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(str(raw)[:10], fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return f"{year}-01-01"


def _s(v):
    return "" if v is None or (isinstance(v, float) and v != v) else str(v)


def parse_one(args):
    path, row, text, year = args
    code, src = outcome(row.get("disposal_nature"), text)
    return {
        "id": path,
        "year": year,
        "date": _date(row.get("decision_date"), year),
        "title": re.sub(r"\s+", " ", _s(row.get("title"))).strip(),
        "pet": _s(row.get("petitioner")),
        "res": _s(row.get("respondent")),
        "cite": _s(row.get("citation")),
        "nc": _s(row.get("nc_display")) or _s(row.get("case_id")),
        "judge": _s(row.get("judge")).title(),
        "disposal": _s(row.get("disposal_nature")).strip(),
        "outcome": code,
        "outcome_src": src,
        "juris": jurisdiction(text),
        "area": subject_area(text),
        "counsel": mark_arguing(text, parse_counsel(text)),
    }


def parse_year(year, text_dir, meta_path):
    meta = pd.read_parquet(meta_path).drop_duplicates("path").set_index("path")
    jobs = []
    for f in sorted(os.listdir(text_dir)):
        if not f.endswith("_EN.txt"):
            continue
        path = f[: -len("_EN.txt")]
        if path not in meta.index:
            continue
        text = open(os.path.join(text_dir, f), errors="ignore").read()
        jobs.append((path, meta.loc[path].to_dict(), text, year))
    with ProcessPoolExecutor() as ex:
        rows = list(ex.map(parse_one, jobs, chunksize=16))
    rows.sort(key=lambda r: (r["date"], r["id"]))
    return rows


def write_year(year, rows):
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(OUT, f".{year}.jsonl.gz")
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")
    os.replace(tmp, os.path.join(OUT, f"{year}.jsonl.gz"))


def load_manifest(out=OUT):
    """{year: info} from the per-year <year>.info.json files (parallel jobs never share a file)."""
    m = {}
    if os.path.isdir(out):
        for f in os.listdir(out):
            if f.endswith(".info.json"):
                m[f.split(".")[0]] = json.load(open(os.path.join(out, f)))
    return m


def save_info(year, info):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f"{year}.info.json"), "w") as fh:
        json.dump(info, fh, indent=1)


def run(year, fetch):
    etags = source_etags(year)
    if not etags["meta"]:
        print(f"{year}: no metadata upstream, skipped")
        return None
    work = tempfile.mkdtemp(prefix=f"sc{year}-")
    try:
        meta_path = os.path.join(work, "meta.parquet")
        urllib.request.urlretrieve(f"{BASE}/metadata/parquet/year={year}/metadata.parquet", meta_path)
        local = os.path.join(ROOT, "data/text", str(year))
        if not fetch and os.path.exists(os.path.join(local, ".done")):
            text_dir = local
        elif etags["tar"]:
            text_dir = fetch_texts(year, work)
        else:
            print(f"{year}: no tar upstream, skipped")
            return None
        rows = parse_year(year, text_dir, meta_path)
        write_year(year, rows)
        with_c = sum(1 for r in rows if r["counsel"])
        info = {"etag_tar": etags["tar"], "etag_meta": etags["meta"], "parser": PARSER_VERSION,
                "judgments": len(rows), "with_counsel": with_c,
                "parsed_at": datetime.now().strftime("%Y-%m-%dT%H:%M:%SZ")}
        print(f"{year}: {len(rows)} judgments, {with_c} with counsel")
        return info
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("years", nargs="+")
    ap.add_argument("--fetch", action="store_true", help="always download, ignore data/text")
    a = ap.parse_args()
    for y in years_arg(a.years):
        info = run(y, a.fetch)
        if info:
            save_info(y, info)


if __name__ == "__main__":
    main()
