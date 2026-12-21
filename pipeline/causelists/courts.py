"""The courts covered, one fetcher each. A fetcher returns the list for one date as (benches, items, sources),
or None when the court has not published a list for that date (yet).

Add a court only after checking it in docs/cause-lists.md: open list, no captcha or login, robots.txt allows
it, terms allow reuse with acknowledgement.
"""
from __future__ import annotations

import datetime as dt
import html as _html
import re
import urllib.error

from . import cis_pdf
from .common import Bench, Item, Polite, case_numbers, clean, split_advocates


# --------------------------------------------------------------------------------------------- Gauhati
class Gauhati:
    id = "gauhati"
    name = "Gauhati High Court"
    hc_code = "18_6"
    home = "https://ghconline.gov.in/index.php/consolidated-cause-list/"
    base = "https://ghconline.gov.in"
    note = "Daily cause list, principal seat at Guwahati (PDF)."

    def __init__(self):
        self.http = Polite(self.base)

    def fetch(self, day: dt.date):
        url = f"{self.base}/NewCList/dl-{day:%d-%m-%Y}.pdf"
        try:
            pdf = self.http.get(url)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise
        if not pdf.startswith(b"%PDF"):
            return None
        benches, items = cis_pdf.parse(pdf, wrap=False)
        return benches, items, [url]


# ---------------------------------------------------------------------------------------------- Sikkim
class Sikkim:
    id = "sikkim"
    name = "High Court of Sikkim"
    hc_code = "11_24"
    home = "https://hcs.gov.in/hcs/cause-list"
    base = "https://hcs.gov.in"
    note = "Daily cause list, one PDF per bench."

    def __init__(self):
        self.http = Polite(self.base)
        self._index = None

    def links(self, page: str) -> dict[str, list[str]]:
        """Date (YYYY-MM-DD) -> PDF links, from the cause-list page's table."""
        out: dict[str, list[str]] = {}
        for row in re.findall(r"<tr.*?</tr>", page, re.S):
            m = re.search(r"Cause List for (\d{2})/(\d{2})/(\d{4})", row)
            if m:
                d = f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
                out.setdefault(d, []).extend(_html.unescape(u) for u in re.findall(r'href="([^"]+\.pdf)"', row))
        return out

    def fetch(self, day: dt.date):
        if self._index is None:
            self._index = self.links(self.http.get(self.home).decode("utf8", "ignore"))
        urls = self._index.get(day.isoformat())
        if not urls:
            return None
        benches: list[Bench] = []
        items: list[Item] = []
        for u in urls:
            b, its = cis_pdf.parse(self.http.get(u), wrap=True)
            for it in its:
                it.bench += len(benches)
            benches += b
            items += its
        return benches, items, urls


# -------------------------------------------------------------------------------------------- Telangana
class Telangana:
    id = "telangana"
    name = "High Court for the State of Telangana"
    hc_code = "36_29"
    home = "https://causelist.tshc.gov.in/showDailyCauseList"
    base = "https://causelist.tshc.gov.in"
    note = "Daily list, court by court (HTML)."

    def __init__(self):
        self.http = Polite(self.base)
        self._dates = None

    def dates(self) -> set[str]:
        if self._dates is None:
            page = self.http.get("/showDailyCauseList").decode("utf8", "ignore")
            self._dates = {f"{y}-{m}-{d}" for d, m, y in re.findall(r'<option value="(\d{2})-(\d{2})-(\d{4})"', page)}
        return self._dates

    def fetch(self, day: dt.date):
        if day.isoformat() not in self.dates():
            return None
        ds = f"{day:%d-%m-%Y}"
        page = self.http.get("/courtCauseList", data={"hiddenInput": ds, "selectedDate": ds}).decode("utf8", "ignore")
        courts = courts_of(page)
        benches: list[Bench] = []
        items: list[Item] = []
        for c in courts:
            html = self.http.get("/courtWiseView", data={"listDate": ds, "court": c}).decode("utf8", "ignore")
            b, its = parse_telangana(html)
            for it in its:
                it.bench += len(benches)
            benches += b
            items += its
        return benches, items, [self.home]


def courts_of(page: str) -> list[str]:
    sel = re.search(r'<select[^>]*name="court".*?</select>', page, re.S)
    return [_html.unescape(v) for v in re.findall(r'<option value="([^"]+)"', sel.group(0))] if sel else []


def _cell_parts(cell: str) -> list[str]:
    """Text pieces of a table cell, one per <div>/<br>-separated block."""
    t = re.sub(r"<(?:div|br|/div|p|/p)[^>]*>", "\n", cell, flags=re.I)
    t = _html.unescape(re.sub(r"<[^>]+>", " ", t))
    return [clean(x) for x in t.split("\n") if clean(x)]


def parse_telangana(page: str) -> tuple[list[Bench], list[Item]]:
    page = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    benches: list[Bench] = []
    items: list[Item] = []
    stage = ""
    for row in re.findall(r"<tr\b.*?</tr>", page, re.S):
        cells = re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", row, re.S)
        if len(cells) == 1:
            parts = _cell_parts(cells[0])
            if parts and re.match(r"COURT\s*NO", parts[0], re.I):
                judges = [p for p in parts[1:] if re.search(r"JUSTICE", p, re.I)]
                benches.append(Bench(court_no=parts[0].title().replace("No.", "No."), judges=judges))
                stage = ""
            elif parts and not re.search(r"DAILY LIST|SUPPLEMENTARY|ADVANCE", parts[0], re.I):
                stage = parts[0]
            continue
        if len(cells) < 5 or not benches:
            continue
        no = clean(re.sub(r"<[^>]+>", " ", cells[0]))
        if not re.match(r"^\d+$", no):
            continue
        case_parts = _cell_parts(cells[1])
        nums = case_numbers(" ".join(case_parts))
        if not nums:
            continue
        party = " ".join(_cell_parts(cells[2]))
        party = re.sub(r"\s+vs\s+", " vs ", party, flags=re.I)
        items.append(Item(bench=len(benches) - 1, no=no, case=nums[0], stage=stage, linked=nums[1:], parties=party,
                          pet=split_advocates(_cell_parts(cells[3]), wrap=False),
                          res=split_advocates(_cell_parts(cells[4]), wrap=False)))
    return benches, items


COURTS = {c.id: c for c in (Telangana, Gauhati, Sikkim)}
