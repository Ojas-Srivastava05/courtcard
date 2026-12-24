"""Shared pieces for the cause-list fetchers: a polite HTTP client, the item record, and text helpers.

Rules every fetcher follows (see docs/cause-lists.md):
  * only courts that publish their daily list openly: no captcha, no login, robots.txt allows it, and the
    site's terms allow reuse with acknowledgement;
  * one request at a time per site, a pause between requests, a generic user agent naming the project;
  * store only what the published list says (bench, item number, case number, parties, advocates as printed),
    never notices, remarks or anything else printed around the list.
"""
from __future__ import annotations

import dataclasses
import os
import re
import shutil
import ssl
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

USER_AGENT = "courtcard-causelists/0.1 (+https://github.com/Ojas-Srivastava05/courtcard)"
PAUSE = 3.0  # seconds between requests to the same site


def tls_context() -> ssl.SSLContext:
    """System trust store plus the public intermediates some court servers forget to send (certs/README).
    Certificates and host names are always verified."""
    ctx = ssl.create_default_context()
    extra = os.path.join(os.path.dirname(__file__), "certs", "intermediates.pem")
    if os.path.exists(extra):
        ctx.load_verify_locations(cafile=extra)
    return ctx


class Blocked(Exception):
    """The site's robots.txt does not allow this path: skip the court, never work around it."""


class Polite:
    """One client per site: checks robots.txt once, waits PAUSE seconds between requests, retries gently."""

    def __init__(self, base: str, pause: float = PAUSE):
        self.base = base.rstrip("/")
        self.pause = pause
        self.last = 0.0
        self.cookies = urllib.request.HTTPCookieProcessor()
        self.opener = urllib.request.build_opener(self.cookies, urllib.request.HTTPSHandler(context=tls_context()))
        self.robots = urllib.robotparser.RobotFileParser()
        try:
            raw = self._raw(self.base + "/robots.txt", timeout=30).decode("utf8", "ignore")
            # Some servers answer robots.txt with an HTML page; that holds no rules.
            self.robots.parse([] if "<html" in raw[:500].lower() else raw.splitlines())
        except urllib.error.HTTPError as e:
            # 404 / 410: no robots.txt, everything allowed. 401 / 403: treat as disallowed (RFC 9309).
            self.robots.parse(["User-agent: *", "Disallow: /"] if e.code in (401, 403) else [])
        except Exception:
            self.robots.parse([])

    def _raw(self, url: str, data: bytes | None = None, timeout: int = 180, headers: dict | None = None) -> bytes:
        wait = self.pause - (time.time() - self.last)
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
        try:
            with self.opener.open(req, timeout=timeout) as r:
                return r.read()
        finally:
            self.last = time.time()

    def get(self, url: str, data: dict | None = None, tries: int = 3, **kw) -> bytes:
        url = urllib.parse.urljoin(self.base + "/", url)
        if not self.robots.can_fetch(USER_AGENT, url):
            raise Blocked(url)
        body = urllib.parse.urlencode(data).encode() if data is not None else None
        for i in range(tries):
            try:
                return self._raw(url, body, **kw)
            except urllib.error.HTTPError as e:
                if e.code in (403, 404, 410) or i == tries - 1:
                    raise
            except Exception:
                if i == tries - 1:
                    raise
            time.sleep(10 * (i + 1))
        raise RuntimeError("unreachable")


@dataclasses.dataclass
class Bench:
    court_no: str
    judges: list[str]


@dataclasses.dataclass
class Item:
    bench: int                    # index into the list's benches
    no: str                       # item number as printed
    case: str                     # main case number as printed, e.g. "WP(C)/6379/2026"
    stage: str = ""               # heading the item is listed under, e.g. "FOR ORDERS", "ADMISSION"
    linked: list[str] = dataclasses.field(default_factory=list)   # other case numbers printed with it
    parties: str = ""             # "X vs Y" as printed
    pet: list[str] = dataclasses.field(default_factory=list)      # petitioner-side advocates as printed
    res: list[str] = dataclasses.field(default_factory=list)      # respondent-side advocates as printed


# Case numbers in the TYPE/NUMBER/YEAR form used by CIS lists and by the High Court dataset titles.
CASE_RE = re.compile(r"\b([A-Z][A-Za-z.&\- ]{0,14}(?:\([A-Za-z.& ]{1,12}\))*(?:[A-Za-z.]{0,6})?)\s*/\s*(\d{1,7})\s*/\s*((?:19|20)\d{2})\b")


LEAD = re.compile(r"^(?:(?:WITH|IN|FIXED|AND|ALONG|TAGGED|C/W|CONNECTED)\b[\s,.]*)+", re.I)


def case_numbers(text: str) -> list[str]:
    """Case numbers printed in `text`, in order, without repeats ("WITH WP(C)/1/2024" gives "WP(C)/1/2024")."""
    out: list[str] = []
    for t, n, y in CASE_RE.findall(text or ""):
        c = f"{LEAD.sub('', t.strip()).strip()}/{n}/{y}"
        if c not in out:
            out.append(c)
    return out


def case_key(case: str) -> str:
    """Comparable form of a case number: type letters only, upper case, then number and year.
    "W.P.(C)/123/2024", "WP(C)/0123/2024" and "WP (C)/123/2024" all become "WPC/123/2024"."""
    m = CASE_RE.search(case or "")
    if not m:
        return ""
    t, n, y = m.groups()
    return f"{re.sub(r'[^A-Z]', '', t.upper())}/{int(n)}/{y}"


TITLES = re.compile(r"^(?:(?:MR|MRS|MS|MISS|DR|SHRI|SRI|SMT|KUM|KUMARI|M/S|ADV)\.?\s+)+", re.I)


def name_key(name: str) -> str:
    """Comparable form of an advocate's name: no titles, no role suffixes, letters only."""
    n = re.sub(r"\(.*?\)", " ", name or "")
    n = re.split(r",", n)[0]                      # "MR. X, GOVT. ADVOCATE" -> "MR. X"
    n = TITLES.sub("", n.strip())
    return re.sub(r"[^a-z]", "", n.lower())


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").replace("\xa0", " ")).strip()


ROLE_END = re.compile(r"(ADVOCATE|COUNSEL|D\.?S\.?G\.?I\.?|A\.?S\.?G\.?I?\.?|P\.?P\.?|G\.?P\.?)$", re.I)


def split_advocates(lines: list[str], wrap: bool = False) -> list[str]:
    """Join the wrapped lines of one advocate column into one entry per advocate, without repeats.

    wrap=True (lists that wrap long names onto several lines and always print a title): a line without a
    title continues the entry above, unless that entry is complete (ends with ")" or a role like ADVOCATE).
    wrap=False (one advocate per line): a line continues the one above only when that line is plainly
    unfinished (ends with "-", ",", "&", an open bracket) or it is the tail "SHARMA(R3)" of a titled name."""
    lines = [clean(x) for x in lines if clean(x)]
    out: list[str] = []
    for x in lines:
        if not out:
            out.append(x)
            continue
        prev = out[-1]
        open_br = prev.count("(") > prev.count(")")
        cont = open_br or prev.endswith(("-", ",", "&", "/")) or x[:1] in ")-," or x[:1].isdigit() or x[:1].islower()
        if not cont and not TITLES.match(x) and not prev.endswith(")"):
            if wrap:
                cont = not ROLE_END.search(prev)
            else:
                cont = bool(TITLES.match(prev)) and x.endswith(")") and "(" in x
        if cont:
            out[-1] = prev + ("" if prev.endswith("-") else " ") + x
        else:
            out.append(x)
    seen, uniq = set(), []
    for a in out:
        if a not in seen:
            seen.add(a)
            uniq.append(a)
    return uniq


def pdf_words(pdf: bytes) -> list[list[tuple[float, float, float, str]]]:
    """Words per page as (x, y, x2, text), from `pdftotext -bbox` (poppler-utils, as in the rest of the pipeline)."""
    if not shutil.which("pdftotext"):      # on AWS Lambda: PyMuPDF gives the same words and coordinates
        import pymupdf
        with pymupdf.open(stream=pdf, filetype="pdf") as doc:
            return [[(w[0], w[1], w[2], w[4]) for w in p.get_text("words")] for p in doc]
    html = subprocess.run(["pdftotext", "-bbox", "-", "-"], input=pdf, capture_output=True, timeout=600).stdout.decode("utf8", "ignore")
    pages = []
    for page in html.split("<page ")[1:]:
        ws = []
        for x, y, x2, w in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">([^<]*)<', page):
            ws.append((float(x), float(y), float(x2), unescape(w)))
        pages.append(ws)
    return pages


def unescape(s: str) -> str:
    import html as _h
    return _h.unescape(s)


def lines_of(words: list[tuple[float, float, float, str]], tol: float = 2.5) -> list[list[tuple[float, float, float, str]]]:
    """Group a page's words into lines (same baseline within `tol` points), left to right."""
    out: list[list] = []
    for w in sorted(words, key=lambda w: (w[1], w[0])):
        if out and abs(out[-1][0][1] - w[1]) <= tol:
            out[-1].append(w)
        else:
            out.append([w])
    return [sorted(line, key=lambda w: w[0]) for line in out]
