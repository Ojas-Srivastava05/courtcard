"""Parser for the PDF daily cause list printed by the NIC "CIS" software, used by several High Courts
(Gauhati and Sikkim among them). Each bench section has a header row

    Sr.No.  Case Number   Main Parties   Petitioner Advocate   Respondent Advocate

and every item starts with its serial number in the first column. Columns are found from the header words'
x positions. Later pages of a bench sometimes omit the header and print the same table a few points to the
left; on those pages the columns are inferred from the first item row.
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


def _case_span(line):
    """Words of an item row after the serial number, split into case-number words and the rest."""
    rest = line[1:]
    if not rest:
        return [], []
    taken = []
    for i, w in enumerate(rest):
        taken.append(w[3])
        if case_numbers(" ".join(taken)):
            return rest[: i + 1], rest[i + 1 :]
        if i >= 3:
            break
    return rest[:1], rest[1:]


def _infer_cols(line):
    """Column starts from an item row, used when a continuation page omits the header."""
    if not line or not SERIAL.match(line[0][3]) or len(line) < 4:
        return None
    case_words, after = _case_span(line)
    if not case_words or not after:
        return None
    clusters = [[after[0]]]
    for w in after[1:]:
        if w[0] - clusters[-1][-1][2] > 22:
            clusters.append([w])
        else:
            clusters[-1].append(w)
    if len(clusters) < 2:
        return None
    starts = [case_words[0][0] - 8, clusters[0][0][0] - 8, clusters[1][0][0] - 8]
    starts.append(clusters[2][0][0] - 8 if len(clusters) >= 3 else starts[-1] + 110)
    return starts


def _item_line(line) -> bool:
    """A real cause-list item row: serial number plus a case number, not a leave-note '12)'."""
    return bool(line) and bool(SERIAL.match(line[0][3])) and bool(case_numbers(" ".join(w[3] for w in line)))


ADV_START = re.compile(r"^(?:MR|MRS|MS|MISS|DR|SHRI|SRI|SMT|GA|SC|PP|GP)\b", re.I)


def _cols_fit_item(line, cols) -> bool:
    """True when this item row's parties and first advocate land in the expected columns."""
    if not cols:
        return False
    _, after = _case_span(line)
    if not after or after[0][0] < cols[1]:
        return False
    seen_adv = False
    for w in after:
        if ADV_START.match(w[3]):
            seen_adv = True
            if w[0] < cols[2]:
                return False
        elif not seen_adv and w[0] >= cols[2]:
            return False  # a party fragment sitting in the advocates' columns
    return True


def _page_fits(lines, cols) -> bool:
    """False when a wrapped party fragment is sitting in the advocates' columns."""
    if not cols:
        return False
    for line in lines:
        if not line or _item_line(line):
            continue
        text = clean(" ".join(w[3] for w in line))
        if not text or PAGE_NO.match(text) or VERSUS.match(text):
            continue
        x = line[0][0]
        if cols[2] <= x < cols[2] + 16 and not ADV_START.match(line[0][3]) and not text.startswith("FIXED"):
            return False
    return True


def _cols_for_page(lines, cols):
    """Use this page's header when it has one. On a headerless continuation page, keep the last
    columns unless they no longer fit this page's item rows."""
    header = next((c for line in lines if (c := _cols(line))), None)
    if header:
        return header
    item = next((line for line in lines if _item_line(line)), None)
    inferred = _infer_cols(item) if item is not None else None
    if cols is None:
        return inferred
    items = [line for line in lines if _item_line(line)]
    if inferred and items and all(_cols_fit_item(line, inferred) for line in items) and (
            not all(_cols_fit_item(line, cols) for line in items) or not _page_fits(lines, cols)):
        return inferred
    return cols


def _has_respondent_party(cells) -> bool:
    seen_vs = False
    for x in cells[1]:
        if VERSUS.match(x):
            seen_vs = True
        elif seen_vs and clean(x):
            return True
    return False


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
        lines = lines_of(page)
        cols = _cols_for_page(lines, cols)
        for line in lines:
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
            # Do not start that skip until the main case already has a respondent party: some items print
            # "WITH OFFICE NOTE" and another case number above the main respondent.
            if 0 in seg and cur[1][0] and case_numbers(seg[0][0]) and re.match(r"^[A-Z]", seg[0][0]) and \
                    not re.match(r"^(?:WITH|IN|FIXED)\b", seg[0][0], re.I) and _has_respondent_party(cur[1]):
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
    # Header-derived starts sit 8 points left of the printed words; inferred starts can be a little
    # further off when a continuation page shifts. Wrapped advocate lines often start ~15 points
    # right of the column's first word.
    return any(abs(x - (s + 8)) < 20 for s in cols)


def _looks_like_stage(text: str) -> bool:
    t = text.strip("- ").strip()
    if not t or len(t) >= 60 or re.search(r"\d+/\d{4}", t):
        return False
    # Wrapped advocate lines are upper case too, but they are not hearing-stage headings.
    if re.match(r"^(?:MR|MRS|MS|MISS|DR|SHRI|SRI|SMT|GA|SC|PP|GP)\b", t, re.I):
        return False
    return True
