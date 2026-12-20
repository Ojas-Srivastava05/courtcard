"""Download a random sample of judgments per year (single PDFs, not the yearly tar) for parser work.

usage: .venv/bin/python pipeline/sample.py 1950 1960 1970 ... [--n 25]
Writes data/sample/<year>/<path>_EN.txt and data/sample/<year>.parquet
"""
import argparse, os, random, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://indian-supreme-court-judgments.s3.amazonaws.com"


def fetch_one(year, path, out):
    txt = os.path.join(out, f"{path}_EN.txt")
    if os.path.exists(txt):
        return
    pdf = txt[:-4] + ".pdf"
    try:
        urllib.request.urlretrieve(f"{BASE}/data/pdf/year={year}/english/{path}_EN.pdf", pdf)
        subprocess.run(["pdftotext", pdf, txt], check=False, stderr=subprocess.DEVNULL)
    except Exception as e:  # noqa: BLE001
        print(year, path, e, file=sys.stderr)
    finally:
        if os.path.exists(pdf):
            os.remove(pdf)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("years", nargs="+", type=int)
    ap.add_argument("--n", type=int, default=25)
    a = ap.parse_args()
    jobs = []
    for y in a.years:
        out = os.path.join(ROOT, "data/sample", str(y))
        os.makedirs(out, exist_ok=True)
        meta = os.path.join(ROOT, "data/sample", f"{y}.parquet")
        if not os.path.exists(meta):
            urllib.request.urlretrieve(f"{BASE}/metadata/parquet/year={y}/metadata.parquet", meta)
        paths = pd.read_parquet(meta, columns=["path"])["path"].dropna().unique().tolist()
        random.Random(y).shuffle(paths)
        jobs += [(y, p, out) for p in paths[: a.n]]
    with ThreadPoolExecutor(16) as ex:
        list(ex.map(lambda j: fetch_one(*j), jobs))
    print("sampled", len(jobs))


if __name__ == "__main__":
    main()
