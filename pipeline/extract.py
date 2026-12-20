"""Extract counsel, jurisdiction, subject area and outcome from Supreme Court Reports text.

Handles two layouts:
  * Digital SCR (2024+): an explicit "Appearances for Parties" block.
  * Classic SCR (older): counsel lines sit just before
    "The Judgment of the Court was delivered by" / "JUDGMENT / ORDER OF THE SUPREME COURT".
"""
import re

# Bump when extraction logic changes: CI then re-parses every year from source.
PARSER_VERSION = "2026.12.20-3"

END_RE = re.compile(
    r"Judgment\s*/\s*Order\s+of\s+the\s+Supreme\s+Court"
    r"|(?:Judgment|Order)s?\s+of\s+[^.]{0,220}?(?:was|were)\s+delivered"       # "...of the Court / of X, Y JJ. was delivered by"
    r"|(?:The\s+)?(?:Court|following)\s+(?:delivered\s+the\s+following|(?:Judgment|Order)s?\s+(?:of\s+the\s+Court\s+)?(?:was|were)\s+delivered)"
    r"|\n\s*(?:JUDGMENT|ORDER)\s*\n"
    r"|\n\s*(?:19|20)\d\d\.\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|[A-Z][a-z]{2}\.?)\s+\d{1,2}\b",  # "1961. February 16."
    re.I,
)
START_RE = re.compile(r"Appearances\s+for\s+Parties", re.I)

SIDE_RE = re.compile(
    r"for\s*the\s*(appearing\s+part(?:y|ies)|appellants?|petitioners?|respondents?|"
    r"interven[eo]rs?|applicants?|complainants?|accused|caveators?|parties|"
    r"state|union\s+of\s+india|amicus(?:\s+curiae)?)"
    r"|for\s+(appellants?|petitioners?|respondents?|interveners?|interveners?)\b",   # older reports drop "the"
    re.I,
)
# 2026+ reports put the label first: "Advs. for the Appellant(s): A, B, C."
LABEL_FIRST_RE = re.compile(
    r"(?:Advs?|Advocates?|Counsel|Sr\.?\s*Advs?)\.?\s+for\s+the\s+"
    r"(appellants?|petitioners?|respondents?|interven[eo]rs?|applicants?|complainants?|accused|caveators?|amicus(?:\s+curiae)?)"
    r"\s*(?:\(\s*s\s*\))?\s*(?:Nos?\.?\s*[\d,\s&\-to and]+)?\s*:",
    re.I,
)
# Advocates-on-record lines ("Agent for the appellants: X.") at the top of an old PDF belong to the
# previous case on the same page, so they are removed before parsing.
AGENT_RE = re.compile(r"Agents?\s+for\s+(?:the\s+)?[\w .,()&]{0,80}?[:\-\u2013\u2014]+[^\n]*", re.I)
PET = ("appellant", "petitioner", "applicant", "complainant", "accused")
RES = ("respondent", "state", "union", "caveator")

TITLE_RE = re.compile(r"^(?:Mr|Ms|Mrs|Miss|Dr|Prof|Shri|Smt|Sh)\.?\s+", re.I)
SENIOR_RE = re.compile(r"\bS(?:r|enior)\.?\s*Adv(?:ocate)?s?\.?|\bSr\.?\s*Counsel", re.I)
OFFICER_RE = re.compile(
    r"\b(Additional\s+Solicitor[\s-]+General|Solicitor[\s-]+General|Attorney[\s-]+General|"
    r"Additional\s+Advocate[\s-]+General|Advocate[\s-]+General|Soli\.?\s*Genl?|Addl\.?\s*Sol(?:icitor)?\.?\s*Genl?|"
    r"ASG|SG|AG|AAG|A\.S\.G\.?|S\.G\.?|A\.A\.G\.?)\b\.?(?:\s+(?:for|of)\s+(?:India|the\s+State(?:\s+of\s+[A-Z][a-z]+)?|[A-Z][a-z]+(?:\s+Pradesh)?))?"
)
AOR_RE = re.compile(r"\(?\bA\.?O\.?R\.?\)?", re.I)
STOP_RE = re.compile(
    r"\d|Court|Judgment|Judgement|Order|Appeal|Petition|Tribunal|Jurisdiction|High|Bench|"
    r"dated|Hon|Case|Commission|Government|Ministry|Registrar|Department|Office|Law\s+Offices|"
    r"\bfor\b|\bof\b|\bin\b|\bthe\b|Associates|Chambers|Partners|\bLLP\b|\bM/s\b|"
    r"Supreme|Reports|Held|Section|Act\b|Rules?\b|None|\bAdvs?\b|appear|\bAgents?\b|Others?\b|Another|\bAnr\b|\bOrs\b|"
    r"Excise|Customs|Commissioner|Collector|Union|\bState\b|General\b|India\b|Delhi|Bombay|Calcutta|Madras|Bihar|Mysore|"
    r"Pradesh|Bengal|Punjab|Kerala|Rajasthan|Gujarat|Assam|Orissa|Odisha|Haryana|Karnataka|Maharashtra|Hyderabad|Lucknow|"
    r"Allahabad|Patna|Nagpur|Jammu|Kashmir|Tamil|Andhra|Telangana|Goa\b|Sikkim|Manipur|Tripura|Meghalaya|Uttar|Madhya|"
    r"\bwith\b|\bhim\b|(?-i:\bvs?\.?\s)|Ltd|Limited|Company|Corporation|Bank\b|Mills|Bench|\bC\.\s*J\b|\bJJ\b|Leave|Heard",
    re.I,
)
MARGIN_RE = re.compile(r"^\s*[A-H]\s*$", re.M)  # classic SCR margin letters
TRAIL_MARGIN_RE = re.compile(r"(?<=[a-z,.])\s+[A-H]$", re.M)


PAGE_HDR_RE = re.compile(
    r"\[\d{4}\]\s*\d+\s*S\.\s*C\.\s*R\.?|SUPREME\s+COURT\s+REPORTS|Digital\s+Supreme\s+Court\s+Reports", re.I
)


def _clean(text):
    text = re.sub(r"[\x00-\x08\x0b-\x1f]", " ", text)
    text = PAGE_HDR_RE.sub("\n", text)
    lines = []
    for ln in text.split("\n"):
        s = ln.strip()
        if re.fullmatch(r"\d{1,4}", s):  # page numbers
            continue
        if re.search(r"\sv(?:s)?\.?\s", s) and not re.search(r"\bAdvs?\b|for\s+the", s, re.I):
            continue  # running case-title header ("A v. State of B")
        lines.append(ln)
    text = "\n".join(lines)
    text = MARGIN_RE.sub("", text)
    text = TRAIL_MARGIN_RE.sub("", text)
    return text


def counsel_block(text):
    """Return the raw text that lists counsel, or None.

    Old reports start mid-way through the previous case on the same page, so the first
    end-of-headnote marker may belong to that case: take the first marker whose preceding
    window actually lists counsel ("... for the appellant")."""
    head = AGENT_RE.sub(" ", text[:60000])
    m_start = START_RE.search(head)
    if m_start:
        m_end = END_RE.search(head, m_start.end())
        if m_end and m_end.start() - m_start.end() < 4000:
            return _clean(head[m_start.end(): m_end.start()])
    for m_end in END_RE.finditer(head):
        blk = _window_block(head, m_end)
        if blk:
            return blk
    return None


def _window_block(head, m_end):
    window = head[max(0, m_end.start() - 3500): m_end.start()]
    # Counsel sentences end with "for the <side>." – the block starts after the last
    # non-counsel sentence ("...of 2012." / "...JURISDICTION : ..."), approximated by
    # the last line that ends with a 4-digit year.
    sides = list(SIDE_RE.finditer(window))
    if not sides:
        return None
    first = sides[0].start()
    pre = window[:first]
    cut = None
    for m in re.finditer(r"(?:\d{4}\s*[.)]?\s*\.?\s*\n)|JURISDICTION[^\n]*\n|Arising\s+From", pre):
        cut = m.end()
    return _clean(window[cut or 0:])


def _side(label):
    l = label.lower()
    if any(l.startswith(p) for p in PET):
        return "pet"
    if any(l.startswith(r) for r in RES):
        return "res"
    if "appearing" in l or l == "parties":
        return "unk"
    return "other"


def _names(seg):
    """Split a counsel segment into (name, is_senior, officer_title, is_aor)."""
    seg = re.sub(r"\(\s*for\s+[^)]*\)", "", seg, flags=re.I)  # "(for M/s X)" proxy notes
    seg = re.sub(r"\s+", " ", seg)
    # "A, B, C, Sr. Advs., D, E, Advs." -> A,B,C are senior. Split on the group labels first.
    groups = re.split(r"(\bS(?:r|enior)\.?\s*Adv(?:ocate)?s\.?)", seg, flags=re.I)
    out = []
    for gi in range(0, len(groups), 2):
        chunk = groups[gi]
        if gi + 1 < len(groups):  # chunk is followed by "Sr. Advs."
            cut = 0
            for m in re.finditer(r"\b(Sr\.?\s*|Senior\s+)?Adv(?:ocate)?s?\b\.?", chunk, flags=re.I):
                if not m.group(1):
                    cut = m.end()
            out.extend(_names_chunk(chunk[:cut]))
            seniors = _names_chunk(chunk[cut:])
            for g in seniors:
                g[1] = True
            out.extend(seniors)
        else:
            out.extend(_names_chunk(chunk))
    return out


PARTICLES = {"de", "da", "del", "di", "van", "von", "bin", "ud", "ul", "din", "al", "e", "y"}


def _looks_like_name(p):
    toks = p.split()
    if len(toks) < 2:            # single words are almost always headers, places or OCR debris
        return False
    if re.search(r"[{}!?;:_\"$%=<>@#\\]", p):   # OCR debris
        return False
    for t in toks:               # "As regards buffaloes", "Even otherwise": prose, not a name
        if t[0].islower() and t.strip(".") not in PARTICLES:
            return False
    for t in toks:
        letters = re.sub(r"[^A-Za-z]", "", t)
        # judges' names in the bench line are printed in capitals ("MUKHERJEA", "MuKHERJEA")
        if len(letters) >= 4 and sum(ch.isupper() for ch in letters) >= 3:
            return False
    return True


def _names_chunk(seg):
    seg = re.sub(r"[()\[\]•·*~|]", ",", seg)                       # "(B. Sen with him)" -> separate names
    seg = re.sub(r"\bwith\s+(?:him|her|them)\b", ",", seg, flags=re.I)
    seg = re.sub(r"(?<=[a-z])and(?=[A-Z])", ", ", seg)              # "MukherjeeandR. Gopal"
    seg = re.sub(r"(?<=[a-z]{3})\.\s+(?=[A-Z])", ", ", seg)    # "Nath Rath. Arundhati Katju" / "...of Bombay. M. C. Setalvad"
    # "Tushar Mehta, SG Kapil Sibal" (missing comma): the title closes the previous name.
    seg = re.sub(r"\b(A\.?S\.?G|S\.?G|A\.?A\.?G|AG)\.?\s+(?=[A-Z][a-z])", r"\1, ", seg)
    seg = re.sub(r"\bS(?:r|enior)\.?\s*(?:Adv(?:ocate)?s?|Counsel)\b\.?", " SRADV ,", seg, flags=re.I)
    seg = re.sub(r"\b(?:Advs?|Advocates?)\b\.?", ",", seg, flags=re.I)
    seg = re.sub(r"\band\b|&|;", ",", seg)
    out = []
    for raw in seg.split(","):
        part = raw.strip(" .:-")
        if not part:
            continue
        senior = "SRADV" in part
        part = part.replace("SRADV", "")
        officer = None
        om = OFFICER_RE.search(part)
        if om:
            officer = _officer(om.group(1))
        aor = bool(AOR_RE.search(part)) and len(part) > 5
        p = OFFICER_RE.sub("", part)
        p = AOR_RE.sub("", p) if aor else p
        p = re.sub(r"(?<=[a-z])/(?=[a-z])", "l", p)   # OCR reads "l" as "/" ("La/it Kumar")
        p = TITLE_RE.sub("", p.strip(" .()-"))
        p = re.sub(r"\s+\.", ".", p)                      # "M . C." -> "M. C."
        p = re.sub(r"\.{2,}", ".", p)                      # "M.. C." -> "M. C."
        p = re.sub(r"(?<=[a-z])\.(?=[a-z])", "", p)        # "Setal.vad" -> "Setalvad"
        p = re.sub(r"\b([A-Z])\.(?=[A-Z][a-z])", r"\1. ", p)  # "M.Setalvad" -> "M. Setalvad"
        p = re.sub(r"\s{2,}", " ", p).strip()
        p = re.sub(r"\s+", " ", p).strip(" .()-")
        is_name = (
            4 <= len(p) <= 38
            and re.search(r"[A-Za-z]{3}", p)
            and not STOP_RE.search(p)
            and len(p.split()) <= 6
            and p[0].isupper()
            and _looks_like_name(p)
        )
        if is_name:
            out.append([p, senior, officer, aor])
        elif out and (senior or officer or aor) and (len(p) < 4 or officer):
            # designation on its own token: "X, Sr. Adv." / "Tushar Mehta, SG" / "X, Attorney-General for India"
            out[-1][1] |= senior
            out[-1][2] = out[-1][2] or officer
            out[-1][3] |= aor
    return out


def _officer(tok):
    t = re.sub(r"\s+", " ", tok.replace(".", "").replace("-", " ")).upper().strip()
    t = {"SOLI GENL": "SG", "SOLI GEN": "SG", "ADDL SOL GENL": "ASG", "ADDL SOLICITOR GENL": "ASG", "ADDL SOL GEN": "ASG"}.get(t, t)
    if t in ("SG", "SOLICITOR GENERAL"):
        return "Solicitor General"
    if t in ("ASG", "ADDITIONAL SOLICITOR GENERAL"):
        return "Additional Solicitor General"
    if t in ("AG", "ATTORNEY GENERAL"):
        return "Attorney General"
    if t in ("AAG", "ADDITIONAL ADVOCATE GENERAL"):
        return "Additional Advocate General"
    if t == "ADVOCATE GENERAL":
        return "Advocate General"
    return None


def parse_counsel(text):
    """-> list of dicts {name, side, senior, officer, aor} (deduplicated per side)."""
    block = counsel_block(text)
    if not block:
        return []
    flat = re.sub(r"\s+", " ", block)
    if LABEL_FIRST_RE.search(flat):
        return _parse_label_first(flat)
    res, last, seen = [], 0, set()
    for m in SIDE_RE.finditer(flat):
        side = _side(m.group(1) or m.group(2))
        seg = flat[last: m.start()]
        last = m.end()
        nxt = flat.find(".", last)
        if 0 <= nxt - last < 40:  # swallow "Nos. 1-3." etc.
            last = nxt + 1
        if side == "other":
            continue
        for name, senior, officer, aor in _names(seg):
            k = (name_key(name), side)
            if k in seen:
                continue
            seen.add(k)
            res.append({"name": name, "side": side, "senior": senior, "officer": officer, "aor": aor})
    return res


def _parse_label_first(flat):
    labels = list(LABEL_FIRST_RE.finditer(flat))
    res, seen = [], set()
    for i, m in enumerate(labels):
        side = _side(m.group(1))
        if side == "other":
            continue
        seg = flat[m.end(): labels[i + 1].start() if i + 1 < len(labels) else len(flat)]
        for name, senior, officer, aor in _names(seg):
            k = (name_key(name), side)
            if k in seen:
                continue
            seen.add(k)
            res.append({"name": name, "side": side, "senior": senior, "officer": officer, "aor": aor})
    return res


def name_key(name):
    n = re.sub(r"[^a-z ]", " ", name.lower())
    return re.sub(r"\s+", "", n)


# ---------------------------------------------------------------- case type / area
JURIS = [
    ("Criminal", r"CRIMINAL\s+APPELLATE\s+JURISDICTION|Criminal\s+Appeal\s+No|SLP\s*\(\s*Crl|Crl\.\s*A"),
    ("Civil", r"CIVIL\s+APPELLATE\s+JURISDICTION|Civil\s+Appeal\s+No|SLP\s*\(\s*C\s*\)"),
    ("Writ / Original", r"ORIGINAL\s+JURISDICTION|Writ\s+Petition|W\.P\.\s*\(|Transfer(?:red)?\s+(?:Case|Petition)|Original\s+Suit"),
    ("Review / Curative", r"REVIEW\s+JURISDICTION|Review\s+Petition|Curative\s+Petition"),
    ("Advisory", r"ADVISORY\s+JURISDICTION|Special\s+Reference"),
    ("Contempt", r"Contempt\s+Petition|CONTEMPT\s+JURISDICTION"),
]
AREAS = [
    ("Criminal law", r"Penal\s+Code|Cr\.?\s*P\.?\s*C|Criminal\s+Procedure|Evidence\s+Act|NDPS|Narcotic|Prevention\s+of\s+Corruption|"
                     r"Bharatiya\s+Nyaya|Bharatiya\s+Nagarik|Bail\b|murder|POCSO|Arms\s+Act|UAPA|Unlawful\s+Activities|Negotiable\s+Instruments"),
    ("Tax", r"Income[\s-]+Tax|Customs|Central\s+Excise|Excise|Goods\s+and\s+Services\s+Tax|GST|Sales\s+Tax|Service\s+Tax|VAT\b|Value\s+Added\s+Tax|Stamp\s+Act"),
    ("Service & labour", r"Service\s+Law|Industrial\s+Disputes|Labour|Pension|Seniority|Promotion|Recruitment|Employees|Gratuity"),
    ("Land & property", r"Land\s+Acquisition|Transfer\s+of\s+Property|Specific\s+Relief|Tenan|Rent\s+Control|Registration\s+Act|Limitation\s+Act|Property|Partition|Succession|Will\b"),
    ("Arbitration & commercial", r"Arbitration|Contract\s+Act|Companies\s+Act|Insolvency|IBC|Competition|Banking|SARFAESI|Securities|SEBI|Consumer\s+Protection|Insurance"),
    ("Constitutional", r"Constitution\s+of\s+India|Art(?:icle)?s?\.?\s*(?:14|19|21|32|226|136|142)|Fundamental\s+Right|Reservation"),
    ("Motor accidents", r"Motor\s+Vehicles|compensation\s+for\s+accident|MACT"),
    ("Family", r"Hindu\s+Marriage|Divorce|Maintenance|Guardians|custody|Dowry"),
    ("Electricity, environment & regulatory", r"Electricity|Environment|Forest|Mines\s+and\s+Minerals|Telecom|TRAI|Pollution"),
]


def jurisdiction(text):
    head = text[:25000]
    for label, pat in JURIS:
        if re.search(pat, head):
            return label
    return "Other"


def subject_area(text):
    head = text[:4000]  # headnote keywords live at the very top
    for label, pat in AREAS:
        if re.search(pat, head, re.I):
            return label
    head = text[:15000]
    for label, pat in AREAS:
        if re.search(pat, head, re.I):
            return label
    return "General"


# ---------------------------------------------------------------- outcome
DISPOSAL_MAP = {
    "appeal(s) allowed": "pet_win", "case allowed": "pet_win", "allowed": "pet_win",
    "appeal allowed": "pet_win", "petition allowed": "pet_win",
    "case partly allowed": "partial", "partly allowed": "partial", "appeal(s) partly allowed": "partial",
    "dismissed": "res_win", "rejected": "res_win", "appeal(s) dismissed": "res_win", "case dismissed": "res_win",
}
HEADNOTE_OUTCOME = [
    ("partial", r"(?:Partly|Partially)\s+allowing\s+the\s+(?:appeal|petition)|(?:appeals?|petitions?)\s+(?:is|are)\s+partly\s+allowed"),
    ("pet_win", r"Allowing\s+the\s+(?:appeal|petition|writ)s?|(?:appeals?|petitions?)\s+(?:is|are|stands?)\s+(?:accordingly\s+)?allowed"),
    ("res_win", r"Dismissing\s+the\s+(?:appeal|petition|writ)s?|(?:appeals?|petitions?)\s+(?:is|are|stands?)\s+(?:accordingly\s+)?dismissed"),
    ("remand", r"remanded|remitted\s+(?:back\s+)?to\s+the\s+High\s+Court|matter\s+is\s+remitted"),
]


def outcome(disposal, text):
    """-> (code, source). code in pet_win|res_win|partial|remand|other."""
    d = (disposal or "").strip().lower()
    if d in DISPOSAL_MAP:
        return DISPOSAL_MAP[d], "registry"
    head = text[:12000]
    for code, pat in HEADNOTE_OUTCOME:
        if re.search(pat, head, re.I):
            return code, "headnote"
    tail = text[-6000:]
    for code, pat in HEADNOTE_OUTCOME:
        if re.search(pat, tail, re.I):
            return code, "operative"
    return "other", "registry" if d else "none"


# ---------------------------------------------------------------- arguing counsel (from judgment body)
BODY_SIDE_RE = re.compile(
    r"(?:counsels?|Solicitor\s+General|Attorney\s+General|Advocate\s+General|ASG|SG|AAG)\b[^.;]{0,60}?"
    r"(?:for|on\s+behalf\s+of|representing)\s+(?:the\s+)?(?:respective\s+)?"
    r"(appellants?|petitioners?|respondents?|applicants?|complainants?|accused|State|Union\s+of\s+India)",
    re.I,
)


def _name_pattern(name):
    toks = [t for t in re.split(r"[\s.]+", name) if t]
    if len(toks) < 2 or len(toks[-1]) < 3:
        return None
    # "K.M. Nataraj" ~ "K. M. Nataraj" ~ "KM Nataraj"; allow honorific before.
    return re.compile(r"\b" + r"[\s.]*".join(re.escape(t) for t in toks) + r"\b", re.I)


def _strip_abbr(s):
    return re.sub(r"\b(?:Mr|Ms|Mrs|Dr|Sr|Nos?|[A-Z])\.", "", s)


def mark_arguing(text, counsel):
    """Use the judgment body ('Mr. X, learned senior counsel for the appellant') to
    (a) flag counsel who are named as making submissions, and
    (b) recover the side for counsel listed only 'for the appearing parties'."""
    m = END_RE.search(text[:60000])
    body = text[m.end():] if m else text
    body = re.sub(r"\s+", " ", body)[:200000]
    for c in counsel:
        c["argued"] = False
        pat = _name_pattern(c["name"])
        if not pat:
            continue
        sides = []
        for hit in pat.finditer(body):
            c["argued"] = True
            sm = BODY_SIDE_RE.search(body, hit.end(), hit.end() + 140)
            if sm and "." not in _strip_abbr(body[hit.end():sm.start()]):
                sides.append(_side(sm.group(1)))
                continue
            pre = body[max(0, hit.start() - 160):hit.start()]
            ms = list(BODY_SIDE_RE.finditer(pre))
            if ms and "." not in _strip_abbr(pre[ms[-1].end():]):
                sides.append(_side(ms[-1].group(1)))
        if c["side"] == "unk" and sides:
            top = max(set(sides), key=sides.count)
            if top in ("pet", "res") and sides.count(top) > len(sides) / 2:
                c["side"] = top
                c["side_inferred"] = True
    return counsel
