"""Build the Courtcard dataset: judgments -> appearances -> advocate stats -> JSON for the site.

usage: .venv/bin/python pipeline/build.py [--min-apps 2]
Reads  data/meta/<year>.parquet and data/text/<year>/*.txt (see fetch.sh)
Writes web/data/*.json and web/public/data/adv/<slug>.json
"""
import argparse, collections, glob, json, math, os, re, shutil, sys
from datetime import datetime

import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
from extract import parse_counsel, mark_arguing, jurisdiction, subject_area, outcome, name_key  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
PDF_URL = "https://indian-supreme-court-judgments.s3.amazonaws.com/data/pdf/year={y}/english/{p}_EN.pdf"

GOVT_RE = re.compile(
    r"\bState\s+of\b|Union\s+of\s+India|Government|Commissioner|Municipal|Corporation\s+of|Authority|"
    r"Director|Collector|C\.?B\.?I\b|Central\s+Bureau|Enforcement|Revenue|Customs|Income\s+Tax|"
    r"National\s+Investigation|N\.?C\.?B\b|Secretary|Registrar|Board\b|Police|Delhi\s+Development",
    re.I,
)
SHRINK_K = 15        # pseudo-cases pulling a rate toward its expectation
MIN_RANKED = 15      # decisive cases needed for a ranked "vs expected" score
MIN_AREA_RANKED = 8


def load_cases():
    cases = []
    for meta_path in sorted(glob.glob(os.path.join(ROOT, "data/meta/*.parquet"))):
        year = int(os.path.basename(meta_path).split(".")[0])
        tdir = os.path.join(ROOT, "data/text", str(year))
        if not os.path.exists(os.path.join(tdir, ".done")):
            print(f"skip {year}: text not ready")
            continue
        meta = pd.read_parquet(meta_path)
        meta = meta.drop_duplicates("path").set_index("path")
        for f in sorted(glob.glob(os.path.join(tdir, "*.txt"))):
            path = os.path.basename(f)[:-len("_EN.txt")]
            if path not in meta.index:
                continue
            row = meta.loc[path]
            text = open(f, errors="ignore").read()
            code, src = outcome(row.get("disposal_nature"), text)
            try:
                date = datetime.strptime(str(row["decision_date"]), "%d-%m-%Y").strftime("%Y-%m-%d")
            except ValueError:
                date = f"{year}-01-01"
            cases.append({
                "id": path,
                "year": year,
                "date": date,
                "title": re.sub(r"\s+", " ", str(row["title"] or "")).strip(),
                "pet": str(row["petitioner"] or ""),
                "res": str(row["respondent"] or ""),
                "cite": str(row["citation"] or ""),
                "nc": str(row["nc_display"] or row["case_id"] or ""),
                "judge": str(row["judge"] or "").title(),
                "disposal": str(row["disposal_nature"] or "").strip(),
                "outcome": code,
                "outcome_src": src,
                "juris": jurisdiction(text),
                "area": subject_area(text),
                "counsel": mark_arguing(text, parse_counsel(text)),
                "pdf": PDF_URL.format(y=year, p=path),
            })
        print(f"{year}: {sum(1 for c in cases if c['year'] == year)} judgments")
    return cases


def side_score(outcome_code, side):
    """Share of the result won by `side` (1 win, 0 loss, .5 partial), None if not decisive."""
    if side not in ("pet", "res"):
        return None
    if outcome_code == "pet_win":
        return 1.0 if side == "pet" else 0.0
    if outcome_code == "res_win":
        return 0.0 if side == "pet" else 1.0
    if outcome_code == "partial":
        return 0.5
    return None


def baselines(cases):
    """P(win | side, jurisdiction), estimated per judgment-side (not per lawyer), shrunk to the side mean."""
    by_side = collections.defaultdict(list)
    by_cell = collections.defaultdict(list)
    for c in cases:
        for side in ("pet", "res"):
            s = side_score(c["outcome"], side)
            if s is None:
                continue
            by_side[side].append(s)
            by_cell[(side, c["juris"])].append(s)
    side_mean = {k: sum(v) / len(v) for k, v in by_side.items()}
    cell = {}
    for (side, juris), v in by_cell.items():
        k = 20
        cell[(side, juris)] = (sum(v) + k * side_mean[side]) / (len(v) + k)
    return side_mean, cell, {f"{s}|{j}": [round(p, 4), len(by_cell[(s, j)])] for (s, j), p in cell.items()}


def wilson(k, n, z=1.645):
    if n == 0:
        return [0, 0]
    p = k / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    a = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [round(max(0, (c - a) / d), 3), round(min(1, (c + a) / d), 3)]


def slugify(name):
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "advocate"


def build(min_apps):
    cases = load_cases()
    if not cases:
        sys.exit("no cases")
    side_mean, cell, base_table = baselines(cases)

    # ---------------- appearances
    adv = {}
    names_seen = collections.defaultdict(collections.Counter)
    for c in cases:
        lead = {}
        for i, a in enumerate(c["counsel"]):
            lead.setdefault(a["side"], i)
        for i, a in enumerate(c["counsel"]):
            k = name_key(a["name"])
            if len(k) < 5:
                continue
            names_seen[k][a["name"]] += 1
            d = adv.setdefault(k, {"apps": [], "officer": collections.Counter(), "senior_cases": 0, "aor_cases": 0})
            role = (
                "Law officer" if a["officer"] else
                "Senior" if a["senior"] else
                "Lead" if lead.get(a["side"]) == i else
                "On brief"
            )
            score = side_score(c["outcome"], a["side"])
            exp = cell.get((a["side"], c["juris"]), side_mean.get(a["side"])) if score is not None else None
            party = c["pet"] if a["side"] == "pet" else c["res"] if a["side"] == "res" else ""
            d["apps"].append({
                "case": c, "side": a["side"], "role": role, "score": score, "exp": exp,
                "govt": bool(GOVT_RE.search(party)), "is_key": role in ("Law officer", "Senior", "Lead"),
                "argued": a.get("argued", False), "inferred": a.get("side_inferred", False),
            })
            if a["officer"]:
                d["officer"][a["officer"]] += 1
            d["senior_cases"] += a["senior"]
            d["aor_cases"] += a["aor"]

    # ---------------- identity + slugs
    keys = [k for k, d in adv.items() if len(d["apps"]) >= min_apps]
    keys.sort(key=lambda k: -len(adv[k]["apps"]))
    slug_of, used = {}, set()
    for k in keys:
        name = names_seen[k].most_common(1)[0][0]
        s = slugify(name)
        base, n = s, 2
        while s in used:
            s, n = f"{base}-{n}", n + 1
        used.add(s)
        slug_of[k] = s
        adv[k]["name"] = name

    # ---------------- head-to-head + co-counsel (key counsel only for H2H)
    h2h = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0, 0]))  # w,l,p
    cocounsel = collections.defaultdict(collections.Counter)
    for c in cases:
        ks = {}
        for i, a in enumerate(c["counsel"]):
            k = name_key(a["name"])
            if k in slug_of:
                ks.setdefault(a["side"], []).append((k, i, a))
        for side, lst in ks.items():
            for k1, _, _ in lst:
                for k2, _, _ in lst:
                    if k1 != k2:
                        cocounsel[k1][k2] += 1
        sc = side_score(c["outcome"], "pet")
        if sc is None:
            continue
        lead_idx = {}
        for i, a in enumerate(c["counsel"]):
            lead_idx.setdefault(a["side"], i)

        def key_counsel(side):
            return [k for k, i, a in ks.get(side, []) if a["senior"] or a["officer"] or a.get("argued") or lead_idx.get(side) == i]

        for kp in key_counsel("pet"):
            for kr in key_counsel("res"):
                if kp == kr:
                    continue
                if sc == 1:
                    h2h[kp][kr][0] += 1; h2h[kr][kp][1] += 1
                elif sc == 0:
                    h2h[kp][kr][1] += 1; h2h[kr][kp][0] += 1
                else:
                    h2h[kp][kr][2] += 1; h2h[kr][kp][2] += 1

    # ---------------- per-advocate stats
    out_dir = os.path.join(WEB, "public/data/adv")
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir, exist_ok=True)
    index = []
    for k in keys:
        d = adv[k]
        apps = sorted(d["apps"], key=lambda a: a["case"]["date"])
        rec = record(apps)
        govt_share = sum(a["govt"] for a in apps if a["side"] in ("pet", "res")) / max(1, sum(a["side"] in ("pet", "res") for a in apps))
        by_area = group(apps, lambda a: a["case"]["area"])
        by_juris = group(apps, lambda a: a["case"]["juris"])
        by_side = group(apps, lambda a: {"pet": "Appellant / Petitioner", "res": "Respondent", "unk": "Unspecified side"}[a["side"]])
        by_role = group(apps, lambda a: a["role"])
        by_year = group(apps, lambda a: str(a["case"]["year"]))
        by_argued = group(apps, lambda a: "Named as arguing in the judgment" if a["argued"] else "Listed in appearances only")
        rec_argued = record([a for a in apps if a["argued"]])
        dec = [a for a in apps if a["score"] is not None]
        form = [res_letter(a["score"]) for a in dec[-10:]]
        streak = current_streak(dec)
        opp = sorted(
            ({"slug": slug_of[o], "name": adv[o]["name"], "apps": len(adv[o]["apps"]), "w": v[0], "l": v[1], "p": v[2]} for o, v in h2h[k].items()),
            key=lambda x: -(x["w"] + x["l"] + x["p"]),
        )[:12]
        cc = [{"slug": slug_of[o], "name": adv[o]["name"], "apps": len(adv[o]["apps"]), "n": n} for o, n in cocounsel[k].most_common(8)]
        officer = None
        if d["officer"]:
            title, n_off = d["officer"].most_common(1)[0]
            if n_off >= 2 and n_off >= 0.1 * len(apps):  # one stray title is usually a parsing slip
                officer = title
        tags = []
        if officer:
            tags.append(officer)
        if d["senior_cases"] >= max(2, 0.5 * len(apps)):
            tags.append("Senior Advocate")
        if d["aor_cases"]:
            tags.append("Advocate-on-Record")
        if govt_share >= 0.6 and len(apps) >= 5:
            tags.append("Mostly for government")
        if common_name(d["name"]):
            tags.append("Common name: may merge several advocates")
        if len(re.sub(r"[^A-Za-z ]", " ", d["name"]).split()) < 2:
            tags.append("Name may be incomplete")
        years = sorted({a["case"]["year"] for a in apps})
        profile = {
            "slug": slug_of[k], "name": d["name"], "variants": [n for n, _ in names_seen[k].most_common(5)],
            "tags": tags, "record": rec, "govt_share": round(govt_share, 3),
            "first_year": years[0], "last_year": years[-1],
            "form": form, "streak": streak,
            "by_area": by_area, "by_juris": by_juris, "by_side": by_side, "by_role": by_role, "by_year": by_year, "by_argued": by_argued,
            "opponents": opp, "cocounsel": cc,
            "cases": [case_row(a) for a in reversed(apps)],
        }
        with open(os.path.join(out_dir, f"{profile['slug']}.json"), "w") as fh:
            json.dump(profile, fh, separators=(",", ":"))
        index.append({
            "slug": profile["slug"], "name": d["name"], "tags": tags,
            "apps": rec["apps"], "w": rec["w"], "l": rec["l"], "p": rec["p"], "n": rec["dec"],
            "wae": rec["wae"], "wae_shrunk": rec["wae_shrunk"], "win": rec["win"], "ci": rec["ci"],
            "senior": "Senior Advocate" in tags, "govt": "Mostly for government" in tags,
            "partial_name": "Name may be incomplete" in tags,
            "areas": {a: {"n": v["dec"], "wae_shrunk": v["wae_shrunk"], "w": v["w"], "l": v["l"], "p": v["p"]} for a, v in by_area.items() if v["dec"] >= MIN_AREA_RANKED},
            "last": profile["last_year"], "first": profile["first_year"],
            "arg": {"apps": rec_argued["apps"], "n": rec_argued["dec"], "w": rec_argued["w"], "l": rec_argued["l"], "p": rec_argued["p"], "wae_shrunk": rec_argued["wae_shrunk"]},
        })

    # ---------------- site summary
    oc = collections.Counter(c["outcome"] for c in cases)
    years = collections.Counter(c["year"] for c in cases)
    summary = {
        "generated": datetime.now().strftime("%Y-%m-%d"),
        "judgments": len(cases),
        "with_counsel": sum(1 for c in cases if c["counsel"]),
        "appearances": sum(len(c["counsel"]) for c in cases),
        "advocates_total": len(adv),
        "advocates_profiled": len(keys),
        "years": [min(years), max(years)],
        "by_year": {str(y): years[y] for y in sorted(years)},
        "outcomes": dict(oc),
        "outcome_sources": dict(collections.Counter(c["outcome_src"] for c in cases)),
        "side_mean": {k: round(v, 4) for k, v in side_mean.items()},
        "baselines": base_table,
        "areas": sorted({c["area"] for c in cases}),
        "juris": dict(collections.Counter(c["juris"] for c in cases)),
        "min_ranked": MIN_RANKED, "min_area_ranked": MIN_AREA_RANKED, "shrink_k": SHRINK_K,
        "sides": dict(collections.Counter(a["side"] for c in cases for a in c["counsel"])),
        "sides_inferred": sum(1 for c in cases for a in c["counsel"] if a.get("side_inferred")),
        "argued": sum(1 for c in cases for a in c["counsel"] if a.get("argued")),
    }
    os.makedirs(os.path.join(WEB, "data"), exist_ok=True)
    json.dump(summary, open(os.path.join(WEB, "data/summary.json"), "w"), indent=1)
    json.dump(index, open(os.path.join(WEB, "data/index.json"), "w"), separators=(",", ":"))
    # compact search index for the browser
    json.dump([[i["slug"], i["name"], i["apps"]] for i in index], open(os.path.join(WEB, "public/data/search.json"), "w"), separators=(",", ":"))
    print(json.dumps({k: summary[k] for k in ("judgments", "with_counsel", "appearances", "advocates_total", "advocates_profiled", "outcomes", "side_mean")}, indent=1))


def record(apps):
    w = sum(1 for a in apps if a["score"] == 1)
    l = sum(1 for a in apps if a["score"] == 0)
    p = sum(1 for a in apps if a["score"] == 0.5)
    dec = w + l + p
    actual = w + 0.5 * p
    exp = sum(a["exp"] for a in apps if a["score"] is not None)
    return {
        "apps": len(apps), "w": w, "l": l, "p": p, "other": len(apps) - dec, "dec": dec,
        "win": round(actual / dec, 3) if dec else None,
        "exp": round(exp / dec, 3) if dec else None,
        "wae": round((actual - exp) / dec, 3) if dec else None,
        "wae_shrunk": round((actual - exp) / (dec + SHRINK_K), 3) if dec else None,
        "ci": wilson(actual, dec) if dec else None,
    }


def group(apps, keyf):
    g = collections.defaultdict(list)
    for a in apps:
        g[keyf(a)].append(a)
    return {k: record(v) for k, v in sorted(g.items(), key=lambda kv: -len(kv[1]))}


def res_letter(s):
    return "W" if s == 1 else "L" if s == 0 else "D"


def current_streak(dec):
    if not dec:
        return None
    last = res_letter(dec[-1]["score"])
    n = 0
    for a in reversed(dec):
        if res_letter(a["score"]) != last:
            break
        n += 1
    return f"{last}{n}"


COMMON = {"kumar", "singh", "sharma", "gupta", "verma", "yadav", "jain", "mishra", "pandey", "agarwal", "aggarwal", "rao", "reddy", "khan", "das", "shah", "patel"}
COMMON_FIRST = {"rajesh", "sunil", "anil", "sanjay", "vijay", "ajay", "rakesh", "ravi", "amit", "ashok", "manoj", "santosh", "vinod", "sanjeev", "pankaj", "rahul", "deepak", "ashish", "abhishek", "vikas", "mukesh", "praveen", "pradeep", "dinesh", "suresh", "ramesh"}


def common_name(name):
    t = re.sub(r"[^a-z ]", " ", name.lower()).split()
    return len(t) <= 2 and len(t) >= 1 and t[-1] in COMMON and (t[0] in COMMON_FIRST or len(t) == 1)


def case_row(a):
    c = a["case"]
    return {
        "id": c["id"], "d": c["date"], "t": c["title"][:140], "cite": c["cite"], "nc": c["nc"],
        "side": a["side"], "role": a["role"], "r": res_letter(a["score"]) if a["score"] is not None else "-",
        "o": c["outcome"], "disp": c["disposal"], "area": c["area"], "juris": c["juris"], "judge": c["judge"],
        "exp": round(a["exp"], 2) if a["exp"] is not None else None, "pdf": c["pdf"],
        "argued": a["argued"], "inferred": a["inferred"],
    }


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-apps", type=int, default=2)
    build(ap.parse_args().min_apps)
