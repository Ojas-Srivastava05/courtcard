"""Copy the published cause lists into the site build: python -m pipeline.causelists.copy BASE_URL OUT_DIR"""
import json
import os
import re
import sys
import urllib.request


def main(base, out):
    def get(rel):
        return urllib.request.urlopen(base + rel, timeout=60).read()
    raw = get("index.json")
    files = {"index.json": raw}
    for c in json.loads(raw)["courts"]:
        for d in c["dates"]:
            rel = f"{c['id']}/{d['date']}.json"
            if not re.fullmatch(r"[a-z]+/\d{4}-\d\d-\d\d\.json", rel):
                raise ValueError(rel)
            files[rel] = get(rel)
            json.loads(files[rel])
    for rel, body in files.items():        # written only once everything has arrived
        os.makedirs(os.path.dirname(os.path.join(out, rel)), exist_ok=True)
        with open(os.path.join(out, rel), "wb") as f:
            f.write(body)
    print(f"copied {len(files) - 1} cause lists")


if __name__ == "__main__":
    main(*sys.argv[1:3])
