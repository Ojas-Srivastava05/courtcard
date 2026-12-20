"""High Court advocates from the structured e-Courts case details in the open High Court dataset.

    .venv/bin/python pipeline/hc.py            # download (if changed) + build
    .venv/bin/python pipeline/hc.py --local D  # use parquets already in directory D

Source: s3://indian-high-court-judgments/metadata/parquet_case_details/ (CC-BY-4.0). Unlike the Supreme Court
reports these rows already name the advocate for each side (pet_advocate / res_advocate) and the registry's
disposal, so no text parsing is needed. New courts and benches published upstream are picked up automatically.

Writes web/data/hc_summary.json, web/public/data/hc/index.json and web/public/data/hc/adv/<slug>.json
"""
import argparse, collections, glob, json, math, os, re, shutil, sys, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
BUCKET = "https://indian-high-court-judgments.s3.amazonaws.com"
PREFIX = "metadata/parquet_case_details/"
CACHE = os.path.join(ROOT, "data/hc")

SHRINK_K = 15
MIN_RANKED = 30      # High Court lists are long and noisy: need more scored outcomes before ranking
MIN_PROFILE = 10     # appearances needed for a profile file
CASES_PER_PROFILE = 100

BENCH_NAME = {"High Court cisdb_16012018": "Allahabad", "High Court cishclko": "Lucknow", "High Court Gwalior Bench MP": "Gwalior", "Principal Bench at Bombay AS": "Bombay (Appellate)", "Principal Bench at Bombay OS": "Bombay (Original)", "Bombay High Court, Kolhapur Bench": "Kolhapur", "High Court Of Bombay at Goa": "Goa"}

COURT_SLUG = {
    "Allahabad High Court": "allahabad", "Bombay High Court": "bombay",
    "High Court of Madhya Pradesh": "mp", "High Court of Himachal Pradesh": "hp",
}

# --- outcome ---------------------------------------------------------------------------------------
NOT_SCORED = re.compile(
    r"withdraw|not\s+press|infructuous|default|prosec|abat|transfer|consign|lok\s+adalat|compromise|"
    r"non[-\s]?compl|peremptory|other\s+than\s+merit|grant\s+issued|settled|in\s+terms", re.I)
PARTIAL = re.compile(r"^\s*partly\s+allowed(\s+and\s+partly\s+dismissed)?\s*$", re.I)
PET_WIN = re.compile(r"allow|granted|absolute|quash", re.I)
RES_WIN = re.compile(r"dismiss|reject", re.I)


def hc_outcome(disposal):
    d = disposal if isinstance(disposal, str) else ""
    if NOT_SCORED.search(d):
        return "other"
    if PARTIAL.search(d):
        return "partial"
    if PET_WIN.search(d):
        return "pet_win"
    if RES_WIN.search(d):
        return "res_win"
    return "other"


def side_score(o, side):
    if o == "partial":
        return 0.5
    if o == "pet_win":
        return 1.0 if side == "pet" else 0.0
    if o == "res_win":
        return 0.0 if side == "pet" else 1.0
    return None


# --- names -----------------------------------------------------------------------------------------
NOT_PERSON = re.compile(
    r"\b(G\.?\s?A|C\.?\s?S\.?\s?C|A\.?\s?G\.?\s?A|S\.?\s?C\.?\s?C|A\.?\s?P\.?\s?P|APP|GP|AGP|A\.?\s?G|"
    r"ADVOCATE\s+GENERAL|PUBLIC\s+PROSECUTOR|GOVERNMENT\s+PLEADER|STANDING\s+COUNSEL|IN\s+PERSON|PARTY\s+IN\s+PERSON|"
    r"SELF|COPY|SERVED|CAVEAT|NOTICE|STATE|UNION|NONE|N\.?A|NIL|NOT\s+GIVEN|FOR\s+R|FOR\s+THE|INTERVENOR|APPLICANT|"
    r"RESPONDENT|PETITIONER|AMICUS|LEGAL\s+AID|COURT|OFFICE|DEPARTMENT|ASSOCIATES|PARTNERS|LEGAL|LAW|ADVISORY|"
    r"CHAMBERS?|SOLICITORS?|AND\s+CO|&\s*CO|LLP|FIRM|ADVOCATES)\b", re.I)


def split_names(raw):
    if not raw or not isinstance(raw, str):
        return []
    s = re.sub(r"\[[^\]]*\]|\([^)]*\)", " ", raw)                     # "[R-1]", "(APPOINTED ADV ...)"
    s = re.sub(r"\b(Adv(ocate)?s?|Sr\.?|Senior|Mr|Mrs|Ms|Smt|Shri|Sri|Dr)\b\.?", " ", s, flags=re.I)
    out = []
    for p in re.split(r",|;|/|\s&\s|\s+and\s+|\s+AND\s+", s):
        p = re.sub(r"\s+", " ", p).strip(" .-:")
        if not p or NOT_PERSON.search(p):
            continue
        toks = p.split()
        letters = re.sub(r"[^A-Za-z]", "", p)
        if not (2 <= len(toks) <= 6 and 5 <= len(p) <= 40 and len(letters) >= 4) or re.search(r"\d", p):
            continue
        out.append(" ".join(t.title() if t.isupper() or t.islower() else t for t in toks))
    return out


def name_key(n):
    return re.sub(r"[^a-z]", "", n.lower())


def slugify(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-")


# --- download --------------------------------------------------------------------------------------
def list_keys():
    keys, token = [], None
    while True:
        q = {"list-type": "2", "prefix": PREFIX}
        if token:
            q["continuation-token"] = token
        with urllib.request.urlopen(f"{BUCKET}/?{urllib.parse.urlencode(q)}", timeout=60) as r:
            root = ET.fromstring(r.read())
        ns = {"s": root.tag.split("}")[0].strip("{")}
        for c in root.findall("s:Contents", ns):
            k = c.find("s:Key", ns).text
            if k.endswith(".parquet"):
                keys.append((k, c.find("s:ETag", ns).text.strip('"')))
        if root.findtext("s:IsTruncated", namespaces=ns) != "true":
            return keys
        token = root.findtext("s:NextContinuationToken", namespaces=ns)


def sync():
    os.makedirs(CACHE, exist_ok=True)
    state_p = os.path.join(CACHE, "etags.json")
    state = json.load(open(state_p)) if os.path.exists(state_p) else {}
    keys = list_keys()
    for k, etag in keys:
        dst = os.path.join(CACHE, k[len(PREFIX):].replace("/", "__"))
        if state.get(k) == etag and os.path.exists(dst):
            continue
        print("download", k)
        tmp = dst + ".part"
        urllib.request.urlretrieve(f"{BUCKET}/{urllib.parse.quote(k)}", tmp)
        os.replace(tmp, dst)
        state[k] = etag
    json.dump(state, open(state_p, "w"), indent=1)
    return CACHE, {k: e for k, e in keys}


# --- build -----------------------------------------------------------------------------------------
def _date(v):
    s = str(v or "")[:10]
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return ""


def wilson(k, n, z=1.645):
    if not n:
        return [0, 0]
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(max(0, c - h), 3), round(min(1, c + h), 3)]


def record(apps):
    w = sum(1 for a in apps if a["score"] == 1)
    l = sum(1 for a in apps if a["score"] == 0)
    p = sum(1 for a in apps if a["score"] == 0.5)
    dec = w + l + p
    exp = sum(a["exp"] for a in apps if a["score"] is not None)
    fav = w + 0.5 * p
    return {"apps": len(apps), "w": w, "l": l, "p": p, "dec": dec,
            "win": round(fav / dec, 3) if dec else None,
            "exp": round(exp / dec, 3) if dec else None,
            "wae_shrunk": round((fav - exp) / (dec + SHRINK_K), 4) if dec else None,
            "ci": wilson(fav, dec)}


def build(src_dir):
    cols = ["cnr", "case_no", "case_type", "court", "bench", "bench_name", "petitioner", "respondent",
            "pet_advocate", "res_advocate", "date_of_decision", "disposal_nature"]
    files = sorted(glob.glob(os.path.join(src_dir, "**/*.parquet"), recursive=True))
    if not files:
        sys.exit("no High Court parquet files")
    df = pd.concat([pd.read_parquet(f, columns=cols) for f in files], ignore_index=True)
    df = df.drop_duplicates("cnr")
    for c in ("case_no", "case_type", "court", "bench", "bench_name", "petitioner", "respondent", "disposal_nature"):
        df[c] = df[c].fillna("").astype(str)
    df["court_slug"] = df["court"].map(lambda c: COURT_SLUG.get(c) or slugify(re.sub(r"high court( of)?", "", str(c), flags=re.I)))
    df["o"] = df["disposal_nature"].map(hc_outcome)
    df["d"] = df["date_of_decision"].map(_date).map(lambda d: d if d >= "1950" else "")
    df["bench"] = df["bench"].map(lambda b: BENCH_NAME.get(b, b))
    print(f"{len(df)} High Court cases from {len(files)} files")

    # baseline: P(favourable | court, side, case type), shrunk toward (court, side)
    tot = collections.defaultdict(lambda: [0.0, 0])
    for court, ct, o in zip(df["court_slug"], df["case_type"], df["o"]):
        for side in ("pet", "res"):
            sc = side_score(o, side)
            if sc is None:
                continue
            for key in ((court, side), (court, side, ct)):
                tot[key][0] += sc
                tot[key][1] += 1

    def expect(court, side, ct):
        s0, n0 = tot.get((court, side), [0.5, 1])
        prior = s0 / n0
        s, n = tot.get((court, side, ct), [0, 0])
        return (s + 20 * prior) / (n + 20)

    adv, names = {}, collections.defaultdict(collections.Counter)
    for r in df.itertuples(index=False):
        sc_side = {}
        for side, raw in (("pet", r.pet_advocate), ("res", r.res_advocate)):
            for n in split_names(raw):
                k = (r.court_slug, name_key(n))
                if len(k[1]) < 6 or k in sc_side:
                    continue
                sc_side[k] = side
                names[k][n] += 1
                score = side_score(r.o, side)
                adv.setdefault(k, []).append({
                    "score": score, "exp": expect(r.court_slug, side, r.case_type) if score is not None else None,
                    "side": side, "row": r,
                })

    out_dir = os.path.join(WEB, "public/data/hc/adv")
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    index, used = [], set()
    for k, apps in sorted(adv.items(), key=lambda kv: -len(kv[1])):
        if len(apps) < MIN_PROFILE:
            continue
        name = names[k].most_common(1)[0][0]
        slug = f"{k[0]}-{slugify(name)}"
        if slug in used:
            continue
        used.add(slug)
        apps.sort(key=lambda a: a["row"].d, reverse=True)
        rec = record(apps)
        by_type = collections.defaultdict(list)
        for a in apps:
            by_type[a["row"].case_type or "Other"].append(a)
        years = sorted({a["row"].d[:4] for a in apps if a["row"].d})
        court_name = apps[0]["row"].court
        prof = {
            "slug": slug, "name": name, "court": court_name, "court_slug": k[0],
            "variants": [n for n, _ in names[k].most_common(4)], "record": rec,
            "first_year": years[0] if years else None, "last_year": years[-1] if years else None,
            "by_side": {s: record([a for a in apps if a["side"] == s]) for s in ("pet", "res")},
            "by_type": sorted(({"type": t, **record(v)} for t, v in by_type.items()), key=lambda x: -x["apps"])[:12],
            "benches": collections.Counter(a["row"].bench for a in apps).most_common(4),
            "cases": [{
                "d": a["row"].d, "no": a["row"].case_no, "type": a["row"].case_type,
                "t": f"{(a['row'].petitioner or '').strip()[:60]} v. {(a['row'].respondent or '').strip()[:60]}",
                "side": a["side"], "r": {1: "W", 0: "L", 0.5: "P"}.get(a["score"], "-"),
                "disp": a["row"].disposal_nature, "bench": a["row"].bench_name, "cnr": a["row"].cnr,
            } for a in apps[:CASES_PER_PROFILE]],
            "cases_total": len(apps),
        }
        with open(os.path.join(out_dir, f"{slug}.json"), "w") as fh:
            json.dump(prof, fh, separators=(",", ":"), default=str)
        index.append([slug, name, k[0], rec["apps"], rec["w"], rec["l"], rec["p"], rec["wae_shrunk"], rec["win"],
                      prof["last_year"]])

    courts = {}
    for slug_c, g in df.groupby("court_slug"):
        courts[slug_c] = {"name": g["court"].iloc[0], "cases": int(len(g)),
                          "benches": sorted(g["bench"].dropna().unique().tolist()),
                          "from": min((d for d in g["d"] if d), default=""), "to": max((d for d in g["d"] if d), default=""),
                          "advocates": sum(1 for i in index if i[2] == slug_c)}
    summary = {
        "generated": datetime.now().strftime("%Y-%m-%d"), "cases": int(len(df)),
        "with_advocate": int(df["pet_advocate"].notna().sum()),
        "profiles": len(index), "courts": courts, "min_ranked": MIN_RANKED, "min_profile": MIN_PROFILE,
        "outcomes": df["o"].value_counts().to_dict(),
    }
    os.makedirs(os.path.join(WEB, "data"), exist_ok=True)
    json.dump(summary, open(os.path.join(WEB, "data/hc_summary.json"), "w"), indent=1)
    json.dump(index, open(os.path.join(WEB, "public/data/hc/index.json"), "w"), separators=(",", ":"))
    print(json.dumps({k: summary[k] for k in ("cases", "profiles", "outcomes")}))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", help="directory with already-downloaded parquet files")
    a = ap.parse_args()
    build(a.local if a.local else sync()[0])
