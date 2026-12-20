"""Measure counsel extraction on data/sample (see sample.py). Prints per-year coverage and example names.

usage: .venv/bin/python pipeline/eval_sample.py [--show YEAR] [--names]
"""
import argparse, collections, os, random, sys

sys.path.insert(0, os.path.dirname(__file__))
from extract import parse_counsel, mark_arguing, counsel_block  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--show", type=int, help="print blocks + parse for one year")
    ap.add_argument("--names", action="store_true")
    a = ap.parse_args()
    base = os.path.join(ROOT, "data/sample")
    tot = collections.Counter()
    for y in sorted(int(d) for d in os.listdir(base) if d.isdigit()):
        files = sorted(f for f in os.listdir(os.path.join(base, str(y))) if f.endswith(".txt"))
        hit, names, sides = 0, [], collections.Counter()
        for f in files:
            text = open(os.path.join(base, str(y), f), errors="ignore").read()
            c = mark_arguing(text, parse_counsel(text))
            hit += bool(c)
            names += [x["name"] for x in c]
            sides.update(x["side"] for x in c)
            if a.show == y:
                print("=" * 100, f)
                print((counsel_block(text) or "<<NO BLOCK>>")[-1500:])
                print("->", [(x["name"], x["side"], "S" if x["senior"] else "") for x in c])
        tot["files"] += len(files); tot["hit"] += hit
        print(f"{y}: {hit}/{len(files)} with counsel, {len(names)} names, sides {dict(sides)}")
        if a.names:
            random.Random(y).shuffle(names)
            print("    ", names[:14])
    print(f"TOTAL {tot['hit']}/{tot['files']} = {tot['hit'] / max(1, tot['files']):.0%}")


if __name__ == "__main__":
    main()
