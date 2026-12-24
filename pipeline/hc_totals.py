"""Use the full High Court dataset's totals on the site: python pipeline/hc_totals.py BASE_URL web/data/hcdb_summary.json"""
import gzip
import json
import sys
import urllib.request


def get(url):
    r = urllib.request.urlopen(url, timeout=60)
    b = r.read()
    return json.loads(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b)


def main(base, path):
    m, courts = get(base + "manifest.json"), get(base + "courts.json")
    s = json.load(open(path))
    if m["totals"]["cases"] < s.get("cases", 0) or len(courts) < 25:
        raise SystemExit("the full dataset is smaller than the database; not used")
    s |= {"cases": m["totals"]["cases"], "advocates": m["totals"]["advocates_all"], "listed": m["totals"]["advocates"],
          "min_listed": m["min_listed"], "generated": m["generated"]}
    s["courts"] = [{k: c[k] for k in ("code", "name", "slug", "cases", "advocates", "from", "to")} for c in courts]
    json.dump(s, open(path, "w"), ensure_ascii=False)
    print(f"totals: {s['cases']} cases, {s['advocates']} advocates, {len(courts)} courts")


if __name__ == "__main__":
    main(*sys.argv[1:3])
