"""Parser for the PDF daily cause list printed by the NIC "CIS" software, used by several High Courts
(Gauhati and Sikkim among them). Each bench section has a header row

    Sr.No.  Case Number   Main Parties   Petitioner Advocate   Respondent Advocate

and every item starts with its serial number in the first column. Columns are found from the header words'
x positions (they stay put across pages), so wrapped text is assigned to the right column.
"""
from __future__ import annotations

import re

from .common import Bench, Item, case_numbers, clean, lines_of, pdf_words, split_advocates

HEAD_WORDS = ("Case", "Main", "Petitioner", "Respondent")
SERIAL = re.compile(r"^(\d{1,4})[).]?$")
PAGE_NO = re.compile(r"^(?:\d+\s*/\s*\d+|Page\s+\d+\s+of\s+\d+)$", re.I)
BENCH_START = re.compile(r"^(?:BEFORE\b|HON'?BLE|HONOURABLE|COURT\s*NO|\[?\s*DIVISION BENCH|\[?\s*SINGLE BENCH|DAILY CAUSE ?LIST)", re.I)
# Printed above the first bench: court name, publication note, date banner. Never part of an item.
PREAMBLE = re.compile(r"^(?:THE .*HIGH COURT|\(The High Court|\[|Web:|VC\s*/|GANGTOK|\d{1,2}:\d{2}\s*[AP]M)", re.I)
VERSUS = re.compile(r"^(?:versus|vs\.?|v/s)$", re.I)


def _cols(line):
    """Column starts if this line is the table header, else None."""
    xs = {w[3]: w[0] for w in line}
    if all(h in xs for h in HEAD_WORDS):
        # Data is printed a few points left of the header words: start each column a little earlier.
        return [xs["Case"] - 8, xs["Main"] - 8, xs["Petitioner"] - 8, xs["Respondent"] - 8]
    return None


def parse(pdf: bytes, wrap: bool = False) -> tuple[list[Bench], list[Item]]:
    """wrap: advocates' names wrap onto several lines (see split_advocates)."""
    benches: list[Bench] = []
    items: list[Item] = []
    cols = None
    judges: list[str] = []
    court_no = ""
    stage = ""
    cur = None   # (item, {col: [lines]})

    def close():
        nonlocal cur
        if not cur:
            return
        it, cells, _ = cur
        cur = None
        if not case_numbers(it.case):
            return   # a numbered note printed after the list, not an item
        case_lines = cells[0]
        it.linked = [c for c in case_numbers(" ".join(case_lines[1:])) if c != it.case]
        parts = []
        for x in cells[1]:
            parts.append(" vs " if VERSUS.match(x) else x)
        it.parties = clean(" ".join(parts)).replace(" vs  ", " vs ")
        it.pet = split_advocates(cells[2], wrap)
        it.res = split_advocates(cells[3], wrap)
        items.append(it)

    def bench_index():
        key = (court_no, tuple(judges))
        if not benches or (benches[-1].court_no, tuple(benches[-1].judges)) != key:
            benches.append(Bench(court_no=court_no, judges=list(judges)))
        return len(benches) - 1

    in_header = False
    open_stage = False
    for page in pdf_words(pdf):
        for line in lines_of(page):
            text = clean(" ".join(w[3] for w in line))
            if not text or PAGE_NO.match(text):
                continue
            c = _cols(line)
            if c:
                cols = c
                in_header = False
                continue
            if text.startswith("Sr.No") or set(text) <= set("-_= "):
                continue
            if BENCH_START.match(text) or (cols is None and PREAMBLE.match(text)):
                close()
                if re.match(r"^BEFORE\b", text, re.I) or not in_header:
                    if not in_header:
                        judges, court_no, stage = [], "", ""
                    in_header = True
                m = re.search(r"COURT\s*NO\.?\s*[:\-]?\s*(\S+)", text, re.I)
                if m:
                    court_no = f"Court No. {m.group(1)}"
                elif re.search(r"JUSTICE", text, re.I) and not re.search(r"PUBLISHED|AUTHORITY", text, re.I):
                    judges.append(text)
                continue
            if cols is None:
                continue
            first = line[0]
            # Headings between items are centred and framed by dashes, and may wrap: "- FOR FRESH ADMISSION
            # WITHOUT" / "STAY/BAIL -".
            if text.startswith("- ") or open_stage:
                close()
                stage = clean((stage + " " if open_stage else "") + text.strip("- "))
                open_stage = not text.endswith("-")
                continue
            m = SERIAL.match(first[3])
            if m and first[0] < cols[0]:
                close()
                in_header = False
                it = Item(bench=bench_index(), no=m.group(1), case="", stage=stage)
                cur = (it, {0: [], 1: [], 2: [], 3: []}, [False])
                line = line[1:]
            elif cur is None or (first[0] > cols[0] + 15 and not _in_column(first[0], cols) and len(line) <= 12
                                 and text.upper() == text and not VERSUS.match(text)):
                # A heading between items (centred, upper case), e.g. "- FOR ORDERS -" or "ORDERS".
                if cur is None or _looks_like_stage(text):
                    close()
                    stage = clean(text.strip("- "))
                    continue
            if cur is None:
                continue
            # Assign each word to a column and rebuild the per-column text of this line.
            seg: dict[int, list[str]] = {}
            for w in line:
                k = sum(1 for s in cols if w[0] >= s) - 1
                seg.setdefault(max(k, 0), []).append(w[3])
            # A connected matter printed as its own row ("WITH" then "WA/1/2026  X vs Y ..."): keep its
            # number and advocates with the item, but keep the parties of the main case only.
            if 0 in seg and cur[1][0] and case_numbers(seg[0][0]) and re.match(r"^[A-Z]", seg[0][0]) and \
                    not re.match(r"^(?:WITH|IN|FIXED)\b", seg[0][0], re.I):
                cur[2][0] = True
            for k, ws in seg.items():
                if k == 1 and cur[2][0]:
                    continue
                cur[1][k].append(" ".join(ws))
            if not cur[0].case and cur[1][0]:
                found = case_numbers(cur[1][0][0])
                cur[0].case = found[0] if found else clean(cur[1][0][0])
    close()
    return benches, items


def _in_column(x, cols):
    return any(abs(x - (s + 8)) < 12 for s in cols)


def _looks_like_stage(text: str) -> bool:
    t = text.strip("- ").strip()
    return bool(t) and len(t) < 60 and not re.search(r"\d+/\d{4}", t)
