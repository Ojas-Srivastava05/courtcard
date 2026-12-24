"""Read-only lookups the guide model may call. Every advocate the guide shows comes from here.

Supreme Court: the site's own /data/rank.json (built nightly), cached in memory for a few hours.
High Courts: the full static dataset (docs/hc-data-v1.md); the public Supabase read function hc_search
(publishable key, SELECT-only) for name lookups and as the fallback.
Nothing here sorts by success rate: lists are ordered by how many recorded cases an advocate has."""
import gzip
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from datetime import datetime, timezone

SITE = os.environ.get("SITE_URL", "https://courtcard-ten.vercel.app").rstrip("/")
SUPABASE = "https://plsygxqcnedjjcirflkv.supabase.co/rest/v1"
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "sb_publishable_lOeJBX03q9aY6_VMNQc-vg_p6nQOXxR")  # publishable, read-only
TIMEOUT = 6
MAX_ROWS = 6

# High Court -> (case-database court code, states / UTs it covers). Codes are the eCourts "state_court" codes.
HIGH_COURTS = {
    "allahabad": ("9_13", "Allahabad High Court", "Uttar Pradesh"),
    "andhra-pradesh": ("28_2", "High Court of Andhra Pradesh", "Andhra Pradesh"),
    "bombay": ("27_1", "Bombay High Court", "Maharashtra, Goa, Dadra and Nagar Haveli and Daman and Diu"),
    "calcutta": ("19_16", "Calcutta High Court", "West Bengal, Andaman and Nicobar Islands"),
    "chhattisgarh": ("22_18", "High Court of Chhattisgarh", "Chhattisgarh"),
    "delhi": ("7_26", "High Court of Delhi", "Delhi"),
    "gauhati": ("18_6", "Gauhati High Court", "Assam, Arunachal Pradesh, Nagaland, Mizoram"),
    "gujarat": ("24_17", "High Court of Gujarat", "Gujarat"),
    "himachal-pradesh": ("2_5", "High Court of Himachal Pradesh", "Himachal Pradesh"),
    "jammu-and-kashmir": ("1_12", "High Court of Jammu and Kashmir and Ladakh", "Jammu and Kashmir, Ladakh"),
    "jharkhand": ("20_7", "High Court of Jharkhand", "Jharkhand"),
    "karnataka": ("29_3", "High Court of Karnataka", "Karnataka"),
    "kerala": ("32_4", "High Court of Kerala", "Kerala, Lakshadweep"),
    "madhya-pradesh": ("23_23", "High Court of Madhya Pradesh", "Madhya Pradesh"),
    "madras": ("33_10", "Madras High Court", "Tamil Nadu, Puducherry"),
    "manipur": ("14_25", "High Court of Manipur", "Manipur"),
    "meghalaya": ("17_21", "High Court of Meghalaya", "Meghalaya"),
    "orissa": ("21_11", "Orissa High Court", "Odisha"),
    "patna": ("10_8", "Patna High Court", "Bihar"),
    "punjab-and-haryana": ("3_22", "High Court of Punjab and Haryana", "Punjab, Haryana, Chandigarh"),
    "rajasthan": ("8_9", "High Court of Rajasthan", "Rajasthan"),
    "sikkim": ("11_24", "High Court of Sikkim", "Sikkim"),
    "telangana": ("36_29", "High Court for the State of Telangana", "Telangana"),
    "tripura": ("16_20", "High Court of Tripura", "Tripura"),
    "uttarakhand": ("5_15", "High Court of Uttarakhand", "Uttarakhand"),
}

SC_AREAS = ["Arbitration & commercial", "Constitutional", "Criminal law", "Electricity, environment & regulatory", "Family",
            "General", "Land & property", "Motor accidents", "Service & labour", "Tax"]

# kinds of High Court case in the dataset (pipeline/hc_kinds.py)
HC_KINDS = {"bail": "bail", "criminal": "criminal", "property": "property and tenancy", "family": "family", "service": "government service",
            "govt": "writ (challenge to a government decision)", "accident": "motor accident", "business": "business and arbitration", "tax": "tax"}

_hc = {}     # court -> (time, its kinds file)
_sc = {"t": 0.0, "rows": None}


def _get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method="POST" if data else "GET")
    req.add_header("User-Agent", "courtcard-guide/1")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        b = r.read()
    return json.loads(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b)  # the dataset is stored gzipped


def _sc_rows():
    if _sc["rows"] is None or time.time() - _sc["t"] > 6 * 3600:
        d = _get(f"{SITE}/data/rank.json")
        areas = d["areas"]
        rows = []
        for x in d["rows"]:
            per = {areas[a[0]]: a[1] for a in x[13]}  # area -> scored judgments in that area
            rows.append({"slug": x[0], "name": x[1], "senior": bool(x[3] & 1), "govt": bool(x[3] & 2),
                         "first": x[4], "last": x[5], "apps": x[6], "areas": per})
        _sc.update(t=time.time(), rows=rows)
    return _sc["rows"]


def _hc_kind(court, kind):
    """The dataset's list for one kind of case, or None when it is not available."""
    t, d = _hc.get(court, (0, None))
    if d is None or time.time() - t > 6 * 3600:
        try:
            slug = next(c["slug"] for c in _get(f"{SITE}/hc-data/v1/courts.json") if c["code"] == HIGH_COURTS[court][0])
            d = _get(f"{SITE}/hc-data/v1/kinds/{slug}.json")
        except Exception as e:
            print(json.dumps({"event": "hc_kinds_unavailable", "court": court, "error": type(e).__name__}))
            return None
        _hc[court] = (time.time(), d)
    k = d["kinds"].get(kind)
    return {**k, "since": d["active_since"]} if k and k["rows"] else None


def _hc_search(q, code, limit):
    return _get(f"{SUPABASE}/rpc/hc_search", data=json.dumps({"p_q": q, "p_court": code, "p_limit": limit}).encode(),
                headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"})


def _hc_top(code):
    """Most cases first in one court. An empty search over a large court hits the database's statement
    timeout, while a name search uses the trigram index, so ask for names containing common vowels and merge."""
    with ThreadPoolExecutor(3) as ex:
        parts = list(ex.map(lambda q: _try(lambda: _hc_search(q, code, MAX_ROWS)), ("a", "i", "e")))
    seen = {}
    for part in parts:
        for r in part or []:
            seen[r["slug"]] = r
    if not seen:
        raise RuntimeError("High Court database did not respond")
    return sorted(seen.values(), key=lambda r: r["apps"], reverse=True)[:MAX_ROWS]


def _try(f, attempts=3):
    for i in range(attempts):
        try:
            return f()
        except Exception:
            time.sleep(0.3 + i)  # a cold database can miss the first try
    return None


def find_advocates(court, area=None, kind=None):
    """Advocates with the most recorded cases in a court (and in a subject area or kind of case)."""
    year = datetime.now(timezone.utc).year
    if court == "supreme-court":
        if area not in SC_AREAS:
            area = None
        rows = [r for r in _sc_rows() if r["last"] >= year - 6]
        key = (lambda r: r["areas"].get(area, 0)) if area else (lambda r: r["apps"])
        rows = sorted((r for r in rows if key(r) > 0), key=key, reverse=True)[:MAX_ROWS]
        return {
            "court": "Supreme Court of India", "area": area,
            "basis": f"recorded Supreme Court judgments{' in ' + area if area else ''} (advocates active since {year - 6})",
            "advocates": [{
                "name": r["name"], "court": "Supreme Court of India", "href": f"/advocate/?id={r['slug']}",
                "cases": key(r), "cases_label": f"judgments in {area}" if area else "judgments",
                "total": r["apps"], "years": f"{r['first']}–{r['last']}",
                "tags": [t for t, on in (("Senior Advocate", r["senior"]), ("Often appears for government", r["govt"])) if on],
            } for r in rows],
        }
    if court not in HIGH_COURTS:
        return {"error": f"unknown court '{court}'"}
    code, name, _ = HIGH_COURTS[court]
    full = _hc_kind(court, kind) if kind in HC_KINDS else None
    if full:
        label = HC_KINDS[kind]
        return {
            "court": name, "area": label,
            "basis": f"all {full['cases']:,} {label} cases on record in the {name}; advocates seen since {full['since']}; may include government counsel",
            "advocates": [{
                "name": r[1], "court": name, "href": f"/high-courts/counsel/?id={r[0]}", "cases": r[2], "cases_label": f"{label} cases",
                "total": r[8], "years": f"{r[9]}–{r[10]}" if r[9] != r[10] else str(r[10]), "tags": [],
            } for r in full["rows"][:MAX_ROWS]],
        }
    rows = _hc_top(code)
    return {
        "court": name, "area": None,
        "basis": f"cases in the {name} case database so far (all kinds of case together; may include government counsel)",
        "advocates": [_hc_card(r, name) for r in rows],
    }


def lookup_advocate(name, court=None):
    """Find a named advocate's public record (to answer 'what is X's record'). Never invents a match."""
    name = (name or "").strip()[:80]
    if len(name) < 3:
        return {"error": "name too short"}
    out = []
    if court in (None, "supreme-court"):
        low = name.lower()
        for r in _sc_rows():
            if low in r["name"].lower():
                out.append({"name": r["name"], "court": "Supreme Court of India", "href": f"/advocate/?id={r['slug']}",
                            "cases": r["apps"], "cases_label": "judgments", "total": r["apps"],
                            "years": f"{r['first']}–{r['last']}", "tags": ["Senior Advocate"] if r["senior"] else []})
                if len(out) >= 4:
                    break
    if court != "supreme-court":
        code = HIGH_COURTS[court][0] if court in HIGH_COURTS else None
        names = {v[0]: v[1] for v in HIGH_COURTS.values()}
        for r in _hc_search(name, code, 4):
            out.append(_hc_card(r, names.get(r.get("court"), "High Court")))
    return {"advocates": out[:MAX_ROWS], "basis": "name search in Courtcard's records"}


def _hc_card(r, court_name):
    years = f"{r['first_year']}–{r['last_year']}" if r.get("first_year") != r.get("last_year") else str(r.get("last_year"))
    return {"name": r["name"], "court": court_name, "href": f"/high-courts/counsel/?id={r['slug']}",
            "cases": r["apps"], "cases_label": "cases on record", "total": r["apps"], "years": years, "tags": []}
