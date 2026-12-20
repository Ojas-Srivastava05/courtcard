"""Fetch today's and tomorrow's cause lists (India time) from the covered High Courts and write compact JSON:

    <out>/index.json                 courts, their source pages and the dates on hand
    <out>/<court>/<YYYY-MM-DD>.json  one published list

Only a rolling window of recent days is kept (--keep-days), so the site stays small. Fails soft: a court that
cannot be reached is reported and skipped, and its earlier files stay as they are.

    python -m pipeline.causelists.run                          # all courts, today and tomorrow
    python -m pipeline.causelists.run --courts sikkim --days 0  # one court, today only
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import time
import traceback

from .common import Blocked, case_key
from .courts import COURTS
from .match import Advocates, cnrs_for

def _read(path):
    with open(path) as f:
        return json.load(f)


def _write(path, obj):
    with open(path, "w") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
SCHEMA = 1


def to_json(court, day: dt.date, benches, items, sources, adv: Advocates, cnr: dict[str, str]) -> dict:
    def advs(lst):
        out = []
        for a in lst:
            s = adv.slug(court.hc_code, a)
            out.append([a, s] if s else [a])
        return out

    rows = []
    for it in items:
        r = {"b": it.bench, "n": it.no, "c": it.case}
        if it.stage:
            r["s"] = it.stage
        if it.linked:
            r["x"] = it.linked
        if it.parties:
            r["p"] = it.parties
        if it.pet:
            r["pa"] = advs(it.pet)
        if it.res:
            r["ra"] = advs(it.res)
        k = case_key(it.case)
        if k in cnr:
            r["cnr"] = cnr[k]
        rows.append(r)
    return {
        "v": SCHEMA,
        "court": court.id,
        "name": court.name,
        "date": day.isoformat(),
        "fetched": dt.datetime.now(IST).isoformat(timespec="minutes"),
        "source": court.home,
        "files": sources,
        "benches": [{"court": b.court_no, "judges": b.judges} for b in benches],
        "items": rows,
    }


def write_index(out: str, keep_from: dt.date):
    courts = []
    for cid, cls in COURTS.items():
        d = os.path.join(out, cid)
        dates = []
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if not f.endswith(".json"):
                    continue
                day = f[:-5]
                if day < keep_from.isoformat():
                    os.remove(os.path.join(d, f))
                    continue
                try:
                    j = _read(os.path.join(d, f))
                except Exception:
                    continue
                dates.append({"date": day, "items": len(j["items"]), "benches": len(j["benches"]), "fetched": j.get("fetched", "")})
        courts.append({"id": cid, "name": cls.name, "hc_code": cls.hc_code, "source": cls.home, "note": cls.note, "dates": dates})
    idx = {"v": SCHEMA, "generated": dt.datetime.now(IST).isoformat(timespec="minutes"), "courts": courts}
    _write(os.path.join(out, "index.json"), idx)
    return idx


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--courts", default=",".join(COURTS), help="comma-separated: " + ", ".join(COURTS))
    ap.add_argument("--out", default="web/public/data/causelists")
    ap.add_argument("--days", default="0,1", help="offsets from today (India time), e.g. 0,1")
    ap.add_argument("--keep-days", type=int, default=7, help="drop lists older than this many days")
    ap.add_argument("--hcdb", default=None, help="advocate index (path or URL); default: the built site's copy")
    a = ap.parse_args(argv)

    today = dt.datetime.now(IST).date()
    days = [today + dt.timedelta(days=int(x)) for x in a.days.split(",") if x.strip()]
    os.makedirs(a.out, exist_ok=True)
    adv = Advocates(a.hcdb)
    report = []
    for cid in [c.strip() for c in a.courts.split(",") if c.strip()]:
        cls = COURTS[cid]
        t0 = time.time()
        try:
            court = cls()
        except Exception as e:
            report.append(f"{cid}: unreachable ({type(e).__name__})")
            continue
        for day in days:
            try:
                got = court.fetch(day)
            except Blocked as e:
                report.append(f"{cid} {day}: robots.txt disallows {e}; skipped")
                break
            except Exception as e:
                traceback.print_exc()
                report.append(f"{cid} {day}: failed ({type(e).__name__}: {str(e)[:120]})")
                continue
            if got is None:
                report.append(f"{cid} {day}: not published yet")
                continue
            benches, items, sources = got
            if not items:
                report.append(f"{cid} {day}: list found but no items parsed; earlier file (if any) kept")
                continue
            cnr = cnrs_for(cls.hc_code, [it.case for it in items])
            j = to_json(cls, day, benches, items, sources, adv, cnr)
            os.makedirs(os.path.join(a.out, cid), exist_ok=True)
            path = os.path.join(a.out, cid, f"{day.isoformat()}.json")
            _write(path, j)
            linked = sum(1 for r in j["items"] if "cnr" in r)
            named = sum(1 for r in j["items"] for x in r.get("pa", []) + r.get("ra", []) if len(x) > 1)
            report.append(f"{cid} {day}: {len(items)} items, {len(benches)} benches, {linked} case links, {named} advocate links "
                          f"({os.path.getsize(path) // 1024} KB, {time.time() - t0:.0f}s)")
    idx = write_index(a.out, today - dt.timedelta(days=a.keep_days))
    print("\n".join(report))
    print(f"index: {sum(len(c['dates']) for c in idx['courts'])} lists on hand")
    for line in report:
        if "failed" in line or "unreachable" in line or "robots" in line:
            print(f"::warning::{line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
