"""Portraits and short bios for advocates who have a free-licence photo on Wikimedia Commons.

    .venv/bin/python pipeline/photos.py        # writes data/wd/people.json (cache) and web/data/people.json

Only Wikidata people who are Indian lawyers, jurists, judges or law officers are considered, and a match needs:
  * the same normalised name (label or alias) as a Courtcard profile, with exactly one such Wikidata person;
  * dates that fit: born at least 21 years before the first appearance, not dead before the last one.
Everyone else gets an initials monogram on the site. Photos are shown with author and licence, as the licence
requires, and anyone can ask for theirs to be removed (pipeline/corrections.json -> "no_photo").
"""
import collections, json, os, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from extract import name_key  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {"User-Agent": "courtcard/1.0 (https://github.com/Ojas-Srivastava05/courtcard; open legal data)"}
SPARQL = "https://query.wikidata.org/sparql"
OCC = "wd:Q40348 wd:Q185351 wd:Q16533 wd:Q808967"          # lawyer, jurist, judge, barrister
POS = "wd:Q2724597 wd:Q7558329 wd:Q3242198"                  # Attorney General, Solicitor General, Advocate General (India)

Q_PEOPLE = f"""SELECT DISTINCT ?p ?label ?img ?birth ?death ?desc ?article WHERE {{
  ?p wdt:P27 wd:Q668.
  {{ ?p wdt:P106 ?o. VALUES ?o {{ {OCC} }} }} UNION {{ ?p wdt:P39 ?s. VALUES ?s {{ {POS} }} }}
  ?p rdfs:label ?label FILTER(LANG(?label) = "en")
  OPTIONAL {{ ?p wdt:P18 ?img }} OPTIONAL {{ ?p wdt:P569 ?birth }} OPTIONAL {{ ?p wdt:P570 ?death }}
  OPTIONAL {{ ?p schema:description ?desc FILTER(LANG(?desc) = "en") }}
  OPTIONAL {{ ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/> }}
}}"""
Q_BENCH = """SELECT ?p (MIN(?start) AS ?s) WHERE {
  ?p wdt:P27 wd:Q668; p:P39 ?st. ?st ps:P39 ?pos; pq:P580 ?start.
  ?pos rdfs:label ?l FILTER(LANG(?l) = "en" && (CONTAINS(LCASE(?l), "judge") || CONTAINS(LCASE(?l), "justice")) && !CONTAINS(LCASE(?l), "minister"))
} GROUP BY ?p"""
Q_ALIASES = f"""SELECT DISTINCT ?p ?alias WHERE {{
  ?p wdt:P27 wd:Q668.
  {{ ?p wdt:P106 ?o. VALUES ?o {{ {OCC} }} }} UNION {{ ?p wdt:P39 ?s. VALUES ?s {{ {POS} }} }}
  ?p skos:altLabel ?alias FILTER(LANG(?alias) = "en")
}}"""


def get_json(url, data=None, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={**UA, "Accept": "application/sparql-results+json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print("retry", i + 1, e)
            time.sleep(10 * (i + 1))
    raise RuntimeError(f"failed: {url[:80]}")


def sparql(q):
    return get_json(SPARQL, data=urllib.parse.urlencode({"query": q}).encode())["results"]["bindings"]


def wikidata_people():
    people = collections.defaultdict(lambda: {"names": set()})
    for r in sparql(Q_PEOPLE):
        d = people[r["p"]["value"].rsplit("/", 1)[1]]
        d["names"].add(r["label"]["value"])
        d["label"] = r["label"]["value"]
        for k in ("img", "birth", "death", "desc", "article"):
            if k in r:
                d[k] = r[k]["value"]
    for r in sparql(Q_ALIASES):
        q = r["p"]["value"].rsplit("/", 1)[1]
        if q in people:
            people[q]["names"].add(r["alias"]["value"])
    return people


def commons_info(files):
    """Thumbnail URL, author and licence for Commons files (batched 40 at a time)."""
    out = {}
    for i in range(0, len(files), 40):
        batch = files[i:i + 40]
        q = urllib.parse.urlencode({
            "action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata",
            "iiurlwidth": 320, "titles": "|".join("File:" + f for f in batch)})
        data = get_json(f"https://commons.wikimedia.org/w/api.php?{q}")
        for page in data.get("query", {}).get("pages", {}).values():
            ii = (page.get("imageinfo") or [{}])[0]
            meta = ii.get("extmetadata", {})
            strip = lambda s: __import__("re").sub(r"<[^>]+>", "", s or "").strip()  # noqa: E731
            lic = strip(meta.get("LicenseShortName", {}).get("value"))
            if not ii.get("thumburl") or not lic:
                continue
            out[page["title"][5:]] = {
                "src": ii["thumburl"].split("?")[0], "page": ii.get("descriptionurl"),
                "author": strip(meta.get("Artist", {}).get("value"))[:80] or "Unknown author", "license": lic,
            }
        time.sleep(1)
    return out


def year(v):
    try:
        return int(v[:4])
    except (TypeError, ValueError):
        return None


def main():
    """Write data/wd/wikidata.json: one entry per Wikidata person, keyed by every normalised name.
    The match against Courtcard profiles (with date checks) happens in build.py."""
    os.makedirs(os.path.join(ROOT, "data/wd"), exist_ok=True)
    people = wikidata_people()
    for r in sparql(Q_BENCH):
        q = r["p"]["value"].rsplit("/", 1)[1]
        if q in people:
            people[q]["bench"] = year(r["s"]["value"])
    files = sorted({urllib.parse.unquote(d["img"].rsplit("/", 1)[1]) for d in people.values() if "img" in d})
    info = commons_info(files)
    out = []
    for q, d in people.items():
        e = {"q": q, "label": d.get("label"), "keys": sorted({name_key(n) for n in d["names"] if len(name_key(n)) >= 6}),
             "born": year(d.get("birth")), "died": year(d.get("death")), "bench": d.get("bench"),
             "desc": (d.get("desc") or "")[:140], "wiki": d.get("article")}
        f = urllib.parse.unquote(d["img"].rsplit("/", 1)[1]) if "img" in d else None
        if f and f in info:
            e["photo"] = info[f]
        out.append(e)
    json.dump(out, open(os.path.join(ROOT, "data/wd/wikidata.json"), "w"), ensure_ascii=False)
    print(len(out), "Wikidata people;", sum("photo" in e for e in out), "with a usable photo;",
          sum(1 for e in out if e["bench"]), "with a judicial start date")


if __name__ == "__main__":
    main()
