"""Counsel extraction from High Court judgment and order PDFs (text from `pdftotext -l 2`, reading order).

High Courts print appearances in three broad layouts, often mixed:
  * role first:   "...Petitioners / Through: Mr. X, Advocate"  (Delhi, J&K)   "PETITIONER: ... BY ADV X"  (Kerala)
                  "...PETITIONER (BY SRI X, ADVOCATE)"  (Karnataka, MP)
  * label first:  "For the Petitioner : Mr. X"  "Counsel for Petitioner :- X"  "Advocate for respondents no. 2 : Mr. X"
  * name first:   "Present: Mr. X, Advocate for the petitioners."  "MS X(3206) for the Appellant(s)"  (P&H, Gujarat)
The parser reads only the header (before the body of the order) and returns
[(name, side, senior)] with side "p" (petitioner/appellant side), "r" (respondent side) or "u".
"""
import re

HC_PARSER_VERSION = "2026.12.20-3"

PET_W = r"petitioner|appellant|applicant|plaintiff|revisionist|complainant|accused|caveator|objector|claimant|decree[- ]holder|writ petitioner"
RES_W = r"respondent|defendant|opposite\s*part(?:y|ies)|opp\.?\s*part(?:y|ies)|non[- ]applicant|state|union of india|caveatee|judgment[- ]debtor|o\.?p\.?|resp\.?|r[- ]?\d"
SIDE_W = rf"(?:{PET_W}|{RES_W})"

BODY_RE = re.compile(
    r"^\s*(?:(?:oral|common|final|interim)\s+)?(?:o\s*r\s*d\s*e\s*r|j\s*u\s*d\s*g\s*e?\s*m\s*e\s*n\s*t)\s*(?:\(oral\))?\s*[:.]?\s*$"
    r"|^\s*this\s+.{0,80}(?:having\s+(?:come|been)|coming\s+on)"
    r"|^\s*\(?per\s*:|^\s*heard\b|^\s*(?:judgment|order)\s+(?:reserved|pronounced|delivered)\s+on", re.I)
PARA_RE = re.compile(r"^\s*(?:1\s*[.)]|\(1\))(?:\s|$)")
ROLE_RE = re.compile(rf"^\s*(?:\.{{2,}}|…|-{{2,}})?\s*((?:{SIDE_W})s?(?:\s*\(s\)|/s)?)(?:\s*(?:no\.?|nos\.?)\s*[\d, &and-]+)?\s*[:.]?\s*$", re.I)
ROLE_TAIL_RE = re.compile(rf"(?:\.{{3,}}|…)\s*((?:{SIDE_W})s?)\b", re.I)
LABEL_RE = re.compile(
    rf"^\s*(?:(?:learned\s+)?(?:counsel|advocates?|advs?\.?|ld\.?\s*counsel|[A-Z]{{2,5}})\s+)?for\s+(?:the\s+)?(?:private\s+|official\s+)?({SIDE_W})[\w()/\s.,&-]{{0,40}}?(?:\s*[:–—-]+\s*-?\s*|\s*$)", re.I)
TRIGGER_RE = re.compile(r"^\s*(?:through\s*[:\-]|by\s+(?:advs?|advocates?|sri|smt|shri|m/s)\b\.?|\(\s*by\b|present\s*[:\-]|appearance\s*[:\-]?$|appearance\s*:)", re.I)
FOR_SIDE_RE = re.compile(rf"\b(?:for|on\s+behalf\s+of)\s+(?:the\s+)?(?:private\s+|official\s+|contesting\s+)?({SIDE_W})s?\b(?:\s*(?:\(s\)|/s))?(?:\s*(?:nos?\.?|-)\s*[\d, &and-]+)?", re.I)
TITLE_RE = re.compile(r"\b(?:mr|mrs|ms|miss|smt|shri|sri|sh|sr[il1t]|kum|dr|km)\b\.*\s*", re.I)
TITLE_LINE_RE = re.compile(r"^\s*(?:mr|mrs|ms|smt|shri|sri|sr[l1t]|dr)\b\.*\s*[A-Z]", re.I)
SENIOR_RE = re.compile(r"\b(?:sr\.?|senior)\s*(?:adv(?:ocate)?s?|counsel)\b\.?|\bsenior\b", re.I)
NOISE_RE = re.compile(
    r"\((?:[^()]{0,30})\)|\[[^\]]{0,40}\]|\b(?:learned|ld\.)\s+(?:senior\s+)?(?:counsel|advocates?)\b|\b(?:sr\.?|senior)\s+(?:adv(?:ocate)?s?|counsel)\b\.?"
    r"|\badv(?:ocate)?s?\b\.?|\bcounsel\b|\bthrough\b\s*:?|\bby\b|\bpresent\b\s*:?|\bappearance\b\s*:?|\bwith\s+him\b|\bappear(?:s|ing|ed)?\b|\bon\s+behalf\s+of\b.*$"
    r"|\bh/f\.?|\bi/b\.?|\bfor\s*$|\bappeared?\b|\bnone\b|\bin\s+person\b|-\s*sc\b", re.I)
OFFICE_RE = re.compile(
    r"\b(?:a\.?a\.?g|d\.?a\.?g|s\.?a\.?g|a\.?s\.?g|d\.?g|a\.?s\.?i|s\.?i|h\.?c|constable|sub[- ]inspector|a\.?g\.?p|a\.?p\.?p|p\.?p|g\.?p|a\.?g\.?a|c\.?g\.?s\.?c|s\.?c|a\.?s\.?g|g\.?a|ld\.?|addl\.?|additional|public\s+prosecutor|government\s+pleader|"
    r"standing\s+counsel|advocate\s+general|solicitor\s+general|deputy|asst\.?|assistant|central\s+government|panel|special)\b\.?", re.I)
NOT_NAME_RE = re.compile(
    r"\b(?:state|union|india|ltd|limited|bank|corporation|board|municipal|council|government|department|officer|secretary|director|"
    r"commissioner|collector|district|police|station|company|society|trust|authority|university|committee|court|tribunal|justice|"
    r"hon'?ble|honourable|judge|coram|versus|vs|petitioners?|respondents?|appellants?|applicants?|order|judgment|dated|date|"
    r"village|tehsil|taluk|post|road|nagar|aged|years|son|daughter|wife|resident|r/o|s/o|d/o|w/o|pin|others|anr|ors|notice|none|nemo|"
    r"present|absent|caveat|amicus|curiae|legal|aid|services|prosecutor|pleader|general|standing|counsel|advocates?|party|parties|"
    r"inspector|accused|complainant|represented|chief|through|appearance|private|official|for|the|and|with|are|is|was|to|of|in|on|no|"
    r"pradesh|region|dist|division|zone|range|circle|block|branch|unit|estate|colony|mandal|ward|city|town|area|employees?|paid|contingency|"
    r"ps|po|maharashtra|karnataka|kerala|gujarat|rajasthan|tamil|nadu|bengal|assam|uttar|madhya|andhra|telangana|punjab|haryana|delhi|"
    r"jammu|kashmir|odisha|orissa|bihar|jharkhand|sikkim|tripura|manipur|meghalaya|goa|uttarakhand|chhattisgarh|mizoram|nagaland|arunachal|himachal|"
    r"hospital|school|college|institute|association|federation|union|cooperative|co-operative|panchayat|samiti|sangh|mandi|nigam|parishad|"
    r"petition|appeal|application|case|writ|civil|criminal|misc|bail|revision|matter|hearing|list|listed|adjourned|counsel|"
    r"hon|ble|cm|appl|ia|crl|wp|rule|served|unserved|building|bhawan|bhavan|soudha|vidhana|secretariat|cross|main|govt|gov|sgi|asg|"
    r"asstt|asst|dy|edu|elem|education|muncipal|admn|admin|dev|urban|rural|at|brief|holder|nc|cnr|khc|kahc|db|sb|"
    r"january|february|march|april|may|june|july|august|september|october|november|december|"
    r"hyderabad|bengaluru|bangalore|chennai|mumbai|kolkata|lucknow|bhopal|jaipur|patna|ranchi|raipur|shimla|nainital|guwahati|cuttack|"
    r"amaravati|ernakulam|dharwad|kalaburagi|aurangabad|nagpur|indore|gwalior|jabalpur|jodhpur|bilaspur|imphal|agartala|shillong|gangtok|"
    r"srinagar|chandigarh|ahmedabad|allahabad|prayagraj|madurai|kohima|itanagar|aizawl|panaji|dehradun|"
    r"tax|income|revenue|forest|health|home|finance|labour|industries|transport|power|electricity|water|irrigation|police|"
    r"housing|development|welfare|affairs|rep|repd|represented|its|by|vide|dated|sd|signed|digitally|reserved|pronounced|"
    r"occ|occupation|business|agriculture|agriculturist|coolie|retired|service|student|housewife|location|high|aff|affidavit|filed|not|"
    r"advocat|advoc|ate|adv)\b", re.I)


def _header(text):
    lines = [l.strip() for l in text.replace("\f", "\n").split("\n")]
    out, seen = [], 0
    for l in lines[:180]:
        if not l:
            continue
        seen += 1
        if seen > 6 and BODY_RE.search(l):
            break
        out.append(l)
    return out


def _side_of(word):
    w = word.lower()
    if re.match(PET_W, w):
        return "p"
    return "r"


def _clean_name(raw):
    senior = bool(SENIOR_RE.search(raw))
    s = re.sub(r"\(\s*\d[\d/ ]*\)|\(\s*[A-Z]{1,3}/\d+/\d{2,4}\s*\)|\b[A-Z]/\d+/\d{4}\b", " ", raw)  # bar codes
    s = re.sub(r"(?i)\badvocat\s*-?\s*e\b|\badvo\s*-?\s*cates?\b", " ", s)
    s = NOISE_RE.sub(" ", s)
    s = OFFICE_RE.sub(" ", s)
    s = TITLE_RE.sub(" ", s)
    s = re.sub(r"(?<=\b[A-Za-z])\.(?=[A-Za-z])", ". ", s)            # "M.Balaji" -> "M. Balaji"
    s = re.sub(r"[^A-Za-z.' -]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" .-'")
    if not s:
        return None, senior
    toks = s.split()
    if any((t.islower() and len(t) > 2) or re.search(r"[a-z][A-Z]", t.replace("Mc", "").replace("Mac", "")) for t in toks):  # prose / glued words
        return None, senior
    if not (2 <= len(toks) <= 4) or len(s) > 40:
        return None, senior
    if NOT_NAME_RE.search(s) or sum(len(t.strip(".")) > 2 for t in toks) < 1:
        return None, senior
    if all(len(t.strip(".")) <= 1 for t in toks):
        return None, senior
    toks = [t.title() if (t.isupper() and len(t.strip(".")) > 1) or t.islower() else t for t in toks]
    return " ".join(toks), senior


def _split_names(chunk):
    letters = re.sub(r"[^A-Za-z]", "", chunk)
    if letters and sum(c.isupper() for c in letters) / len(letters) > 0.85:
        chunk = chunk.replace("\n", " ; ")
    chunk = re.sub(r"\s+", " ", chunk)
    parts = re.split(r",|;|\s&\s|\s+and\s+|\s+with\s+|\s+along\s+with\s+|\s+assisted\s+by\s+|\bh/f\b|\bi/b\b|\s(?=(?:mr|ms|mrs|smt|shri|sri)\b\.?\s)", chunk, flags=re.I)
    out = []
    for p in parts:
        n, senior = _clean_name(p)
        if n:
            out.append((n, senior))
    return out


def header_judges(lines):
    """Names of the judges on the bench, as printed in the order ("JUSTICE X", "(X, J.)", "X, CHIEF JUSTICE")."""
    if isinstance(lines, str):
        lines = [l.strip() for l in lines.splitlines() if l.strip()][:80]
    judges = set()
    for i, l in enumerate(lines):
        for m in re.finditer(r"justice\s*([A-Za-z. ]{0,40})", l, re.I):
            cand = m.group(1) if len(m.group(1).strip()) >= 4 else (lines[i + 1] if i + 1 < len(lines) else "")
            n, _ = _clean_name(cand)
            if n:
                judges.add(n.lower())
        m = re.search(r"([A-Za-z. ]{4,40}?)\s*,?\s*(?:hon'?ble\s+)?(?:the\s+)?(?:acting\s+)?(?:chief\s+justice|c\.\s*j\.?)\s*\)?\s*$", l, re.I)
        if m:                                                                              # "RAMESH SINHA, CHIEF JUSTICE"
            n, _ = _clean_name(re.sub(r"(?i)^.*\b(?:shri|sri|mr\.?|mrs\.?|ms\.?|smt\.?|dr\.?)\s+", "", m.group(1)))
            if n:
                judges.add(n.lower())
        if re.search(r",\s*j\.?\s*$|\(\s*[A-Za-z. ]+,\s*j\.?\s*\)", l, re.I):     # "(AJAY BHANOT, J.)"
            n, _ = _clean_name(re.sub(r"(?i)^.*\b(?:shri|sri|mr\.?|mrs\.?|ms\.?|smt\.?|dr\.?|justice)\s+", "", re.sub(r",\s*j\.?.*$", "", l.strip("() "), flags=re.I)))
            if n:
                judges.add(n.lower())
    return judges


def parse_counsel(text):
    """Return a list of (name, side, senior) found in the header of an HC order or judgment."""
    lines = _header(text)
    found = {}
    ctx = None            # side of the party most recently listed (role-first layouts)
    seg, seg_side, loose = None, None, False

    def flush():
        nonlocal seg, seg_side, loose
        if seg:
            s = re.sub(r"^\s*[:\-]+", " ", "\n".join(seg))
            # name-first: "X, Advocate for the petitioners. Y for R-2"
            pos = 0
            for m in FOR_SIDE_RE.finditer(s):
                for n, sr in _split_names(s[pos:m.start()]):
                    found.setdefault((n, _side_of(m.group(1))), sr)
                pos = m.end()
            tail = s[pos:]
            if not loose or re.search(r"\badv(?:ocate)?s?\b|\bcounsel\b|\b(?:a\.?g\.?a|a\.?g\.?p|a\.?p\.?p|p\.?p|g\.?a|s\.?c|c\.?g\.?s\.?c)\b", tail, re.I):
                for n, sr in _split_names(tail):
                    found.setdefault((n, seg_side or "u"), sr)
        seg, seg_side, loose = None, None, False

    for l in lines:
        if found and PARA_RE.match(l) and seg is None:
            break
        role = ROLE_RE.match(l)
        if role:
            flush()
            ctx = _side_of(role.group(1))
            continue
        tail = ROLE_TAIL_RE.search(l)
        if tail and not TRIGGER_RE.match(l):
            flush()
            ctx = _side_of(tail.group(1))
            rest = l[tail.end():]
            if TRIGGER_RE.match(rest):
                seg, seg_side = [rest], ctx
            continue
        lab = LABEL_RE.match(l)
        if lab:
            flush()
            seg, seg_side = [l[lab.end():]], _side_of(lab.group(1))
            continue
        if TRIGGER_RE.match(l):
            flush()
            seg, seg_side = [l], ctx
            if re.match(r"^\s*(?:present|appearance)", l, re.I):
                seg_side = None
            continue
        if re.match(r"^\s*(?:coram|before|hon'?ble|the\s+hon'?ble)\b", l, re.I):
            flush()
            continue
        if seg is not None:
            if loose and not (TITLE_LINE_RE.match(l) or FOR_SIDE_RE.search(l) or len(l) < 40):
                flush()
                continue
            if len(seg) >= 8 or re.match(r"^\s*(?:versus|vs\.?|v/s)\s*$", l, re.I):
                flush()
                continue
            seg.append(l)
        elif TITLE_LINE_RE.match(l) and len(l) < 120:
            seg, seg_side, loose = [l], None, True
    flush()
    judges = header_judges(lines)
    found = {k: v for k, v in found.items() if k[0].lower() not in judges}
    # a name recorded with a known side drops its "u" duplicate
    sided = {n for (n, s) in found if s != "u"}
    return [(n, s, sr) for (n, s), sr in found.items() if s != "u" or n not in sided]
