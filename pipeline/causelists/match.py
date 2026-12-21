"""Link cause-list items to what Courtcard already has: advocates (by exact name within the same High Court)
and cases (by case number, through the High Court database's case titles, which begin with the number).

Both links are best effort: a name is only linked when exactly one advocate of that court has it, and a case
only when exactly one CNR has that number. Unmatched items are kept unchanged.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.request

from .common import TITLES, USER_AGENT, case_key

HCDB_URL = "https://ojas-srivastava05.github.io/courtcard/data/hcdb/index.json"
ROLE = re.compile(r"\b(?:SR\.?|SENIOR|DEPUTY|DY\.?|ADDL\.?|ADDITIONAL|ASST\.?|ASSISTANT|SOLICITOR|GOVT\.?|GOVERNMENT|STANDING|"
                  r"COUNSEL|ADVOCATE|ADV\.?|SC|GP|PP|SPL|FOR|CGC|C\.G\.C\.?|DSGI|D\.S\.G\.I\.?|ASG|AG|GA|LEGAL AID)\b.*$", re.I)


def advocate_key(printed: str) -> str:
    """Key for an advocate as printed: titles, bracketed notes and role descriptions removed."""
    n = re.sub(r"\(.*?\)|\(.*$", " ", printed or "")
    n = n.split(",")[0]
    n = TITLES.sub("", n.strip())
    n = ROLE.sub("", n)
    return re.sub(r"[^a-z]", "", n.lower())


def _read(path):
    with open(path) as f:
        return json.load(f)


class Advocates:
    def __init__(self, src: str | None = None):
        self.by_court: dict[str, dict[str, str | None]] = {}
        rows = self._load(src)
        for r in rows:
            slug, name, court = r[0], r[1], r[2]
            k = advocate_key(name)
            if len(k) < 4:
                continue
            d = self.by_court.setdefault(court, {})
            d[k] = None if k in d and d[k] != slug else slug     # None marks an ambiguous name

    @staticmethod
    def _load(src):
        local = src or "web/public/data/hcdb/index.json"
        try:
            if os.path.exists(local):
                return _read(local)
            url = src if src and src.startswith("http") else HCDB_URL
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            return json.load(urllib.request.urlopen(req, timeout=120))
        except Exception as e:  # the list is still useful without links
            print(f"::warning::advocate index unavailable ({e}); publishing without advocate links", file=sys.stderr)
            return []

    def slug(self, court: str, printed: str) -> str | None:
        k = advocate_key(printed)
        return self.by_court.get(court, {}).get(k) if len(k) >= 4 else None


def cnrs_for(court: str, cases: list[str]) -> dict[str, str]:
    """case_key -> CNR for the given case numbers, from the High Court database (needs SUPABASE_DB_URL).
    Returns {} when the database is not configured or unreachable."""
    url = os.environ.get("SUPABASE_DB_URL")
    keys = {case_key(c) for c in cases} - {""}
    if not url or not keys:
        return {}
    try:
        import psycopg
        ny = sorted({k.split("/", 1)[1] for k in keys})
        found: dict[str, set[str]] = {}
        with psycopg.connect(url.replace(":5432/", ":6543/"), autocommit=True, prepare_threshold=None, connect_timeout=20) as con:
            for cnr, title in con.execute(
                    "select cnr, split_part(title, ' ', 1) from hc_cases where court = %s and "
                    "substring(split_part(title, ' ', 1) from '[0-9]+/[0-9]{4}$') = any(%s)", (court, ny)):
                k = case_key(title)
                if k in keys:
                    found.setdefault(k, set()).add(cnr)
        return {k: next(iter(v)) for k, v in found.items() if len(v) == 1}
    except Exception as e:
        print(f"::warning::case database unavailable for {court} ({type(e).__name__}); publishing without case links", file=sys.stderr)
        return {}
