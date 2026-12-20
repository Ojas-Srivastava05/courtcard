"""Decide which Supreme Court years need (re)parsing: new year, changed upstream files, or a new parser.

    python pipeline/plan.py [--force] [--years 1950-1960]

Prints a JSON list of chunks (space-separated years, sized so each CI job downloads < ~1.2 GB) and, under
GitHub Actions, writes `chunks` and `any` to $GITHUB_OUTPUT.
"""
import argparse, json, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

sys.path.insert(0, os.path.dirname(__file__))
from extract import PARSER_VERSION  # noqa: E402
from sc_parse import BASE, load_manifest, years_arg  # noqa: E402

FIRST_YEAR = 1950
CHUNK_BYTES = 1_200_000_000


def head(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60) as r:
                return r.headers.get("ETag", "").strip('"'), int(r.headers.get("Content-Length", 0))
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):      # the year does not exist (yet)
                return None, 0
        except Exception:  # noqa: BLE001  network hiccup: retry
            pass
        time.sleep(2 * (i + 1))
    return None, 0


def probe(y):
    tar = head(f"{BASE}/data/tar/year={y}/english/english.tar")
    meta = head(f"{BASE}/metadata/parquet/year={y}/metadata.parquet")
    return y, tar, meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--years", default="")
    a = ap.parse_args()
    years = years_arg(a.years.split()) if a.years.strip() else list(range(FIRST_YEAR, date.today().year + 1))
    have = load_manifest()
    todo = []
    with ThreadPoolExecutor(16) as ex:
        for y, (tar_e, size), (meta_e, _) in ex.map(probe, years):
            if not tar_e or not meta_e:
                continue
            info = have.get(str(y), {})
            reason = ("forced" if a.force else "new" if not info else
                      "parser" if info.get("parser") != PARSER_VERSION else
                      "upstream" if (info.get("etag_tar"), info.get("etag_meta")) != (tar_e, meta_e) else None)
            if reason:
                todo.append((y, size, reason))
    chunks, cur, cur_b = [], [], 0
    for y, size, _ in sorted(todo):
        if cur and cur_b + size > CHUNK_BYTES:
            chunks.append(" ".join(map(str, cur))); cur, cur_b = [], 0
        cur.append(y); cur_b += size
    if cur:
        chunks.append(" ".join(map(str, cur)))
    for y, size, why in todo:
        print(f"{y}: {why} ({size / 1e6:.0f} MB)", file=sys.stderr)
    print(json.dumps(chunks))
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as fh:
            fh.write(f"chunks={json.dumps(chunks)}\nany={'true' if chunks else 'false'}\n")


if __name__ == "__main__":
    main()
