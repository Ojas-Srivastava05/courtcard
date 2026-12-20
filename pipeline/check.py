"""Sanity gate before deploying: refuse a build that silently lost data.

    python pipeline/check.py PREVIOUS_DIR

Compares web/data/summary.json and hc_summary.json with the copies saved by the last good build in
PREVIOUS_DIR (the data branch). Exits non-zero, so the deploy step never runs, if:
  * Supreme Court judgments fall by more than 2 %, or the share with counsel by more than 5 points;
  * High Court cases fall by more than 10 % (upstream occasionally republishes a court).
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(p):
    return json.load(open(p)) if os.path.exists(p) else None


def main(prev_dir):
    errs = []
    new, old = load(os.path.join(ROOT, "web/data/summary.json")), load(os.path.join(prev_dir, "summary.json"))
    if not new or new["judgments"] < 1000:
        errs.append("Supreme Court summary missing or implausibly small")
    elif old:
        if new["judgments"] < 0.98 * old["judgments"]:
            errs.append(f"judgments fell {old['judgments']} -> {new['judgments']}")
        r_new, r_old = new["with_counsel"] / new["judgments"], old["with_counsel"] / old["judgments"]
        if r_new < r_old - 0.05:
            errs.append(f"counsel coverage fell {r_old:.1%} -> {r_new:.1%}")
    hn, ho = load(os.path.join(ROOT, "web/data/hc_summary.json")), load(os.path.join(prev_dir, "hc_summary.json"))
    if hn and ho and hn["cases"] < 0.9 * ho["cases"]:
        errs.append(f"High Court cases fell {ho['cases']} -> {hn['cases']}")
    if errs:
        print("SANITY CHECK FAILED:\n  " + "\n  ".join(errs))
        sys.exit(1)
    print("sanity check passed:", new["judgments"], "SC judgments;", hn["cases"] if hn else 0, "HC cases")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data/parsed"))
