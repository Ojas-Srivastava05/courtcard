"""Last check on advocates' names when the dataset is built: drop what is plainly not a person or a firm.

The order parser (hc_counsel.py) reads names from free text, so statute names ("Conciliation Act"), addresses ("Ambedkar
Veedhi", "Th Floor") and hearing notes ("Video Conferencing") get through. This runs on the already parsed names, so a new
rule needs only a rebuild. Words that are also Indian names (Law, Page, Honey, Nil, Major, Post) are not used on their own."""
import functools
import re

STRIP = re.compile(r"(?:^|(?<=[\s.-]))(?:senior|learned|junior|lawyers?|counse[tl]?|cousn?el|adv\w*cv?ate?|advocaet|advoate|advoeate|advocte)(?=$|[\s.-])\.?", re.I)
NOT_PERSON = re.compile(
    r"\b(?:"
    r"video|conferenc\w*|hybrid|virtual|proceedings?|annexures?|articles?|sections?|acts?|ipc|cr\.?p\.? ?c|crpc|cpc|pocso|ndps|mact|"
    r"conciliation|acquisition|resettlement|regulations?|prohibition|psychotropic|substances?|cosmetics|minerals?|tribes?|provisions|"
    r"punishable|offences?|under|seeking|praying|allowing|partly|having|been|since|finally|heard|enhancement|certain|this|that|read|"
    r"floor|veedhi|street|stage|square|towers?|layout|complex|residency|hall|opp|opposite|near|behind|east|west|north|south|"
    r"eastern|western|northern|southern|hills|father'?s?|mother'?s?|deceased|dead|lrs|litigants?|debtors?|complainants?|informants?|"
    r"victim|prosecutrix|caveators?|offices?|regional|divisional|zonal|railways?|commission(?:er|erate)?|municipality|insurance|"
    r"managing|partner|proprietor\w*|partnership|registered|corporate|clerk of|signatory|representative|authori[sz]ed|"
    r"first class|small causes|bench|public|solicitors? gene\w*|pros\.?ecut\w*|grievances?|works|instructions|distribution|"
    r"judge?ments?|judgemnt|judgmen't|common|connected|petitions?|miscellaneous|reference|referred|item nos|"
    r"election|disaster|junction|sector|engineer(?:ing)?|magistrate|fast track|central jail|quarters|cottage|apartments?|enclave|plaza|market|temple|church|masjid|highway|bureau|anti|corruption|narcotic|squad|accidents?|claims|registrar|tah?sil\w*|tehsildar|superintendent|chancellor|president|chairman|guardian|controller|control|eviction|compensation|encashment|injunction|possession|decree|awarding|working|formerly|presently|thereafter|thereby|however|accordingly|consequently|admittedly|undisputedly|aggrieved|quash|against|such|before|between|further|sufficient|other|from|twenty|thirty|fifty|thousand|national|international|airport|hotel|canal|reservoir|project|audit|fund|provident|training|research|medical|investigati\w*|enforcement|vigilance|sessions|compound|extension|avenue|chowk|caste|administration|organi[sz]ation|plaintiffs?|claimant|permanent|separate|storage|commercial|taxes|management|husbandry|excise deptt|deptt?|depar|corp|causes|court|courts|defendants?|chaithra|vaisakha|"
    r"penal|procedure|code|bankruptcy|penalty|citizens|welfare|cases?|name deleted|from jail|come up|age|adv\w*|cousel|cousnel|counse\w*"
    r")\b|^(?:w/?o|tq)\b|\b(?:hobli|grama|stated therein|skip house)\b|^(?:rd|th|nd|st)\s(?:main|cross|mile|block|phase|respondent|day)\b|\bmanager$|\bnow (?:nil|residing)\b", re.I)


@functools.lru_cache(maxsize=2_000_000)
def person(name):
    """The name with "Senior"/"Learned" removed, or None when it is not an advocate's name."""
    s = re.sub(r"\s+", " ", STRIP.sub(" ", name)).strip(" .-'")
    if NOT_PERSON.search(s):
        return None
    toks = s.split()
    if len(toks) < 2 or all(len(t.strip(".-'")) <= 2 for t in toks):
        return None if s != name else name      # only shorten a name when what is left is still a full name
    return s


if __name__ == "__main__":
    for n, want in (("Video Conferencing", None), ("Conciliation Act", None), ("Ambedkar Veedhi", None), ("Th Floor", None),
                    ("Manish Datt - Senior", "Manish Datt"), ("K. C. Ghildiyal Senior", "K. C. Ghildiyal"), ("Learned Senior", None),
                    ("Senior Y", None), ("S. R. Page", "S. R. Page"), ("Honey Khanna", "Honey Khanna"), ("Nil Kamal", "Nil Kamal"),
                    ("Law Kush Kumar", "Law Kush Kumar"), ("Nanavati Associates", "Nanavati Associates"), ("Ak Clerk", "Ak Clerk"),
                    ("Prathima Honnapura", "Prathima Honnapura"), ("Father'S Name", None), ("P. Roy Barman", "P. Roy Barman"),
                    ("A S C Bose", "A S C Bose"), ("Section Cr.P. C", None), ("Nd Gohil", "Nd Gohil"), ("Rd Dave", "Rd Dave"), ("Manager Sah", "Manager Sah"),
                    ("Rohit Shrivastava- Lawyer", "Rohit Shrivastava"), ("Learned Lawyer", None), ("P. Venkateswar Rao Counset", "P. Venkateswar Rao"), ("Judgepreet Singh Warring", "Judgepreet Singh Warring"),
                    ("Kasaba Hobli", None), ("Wo. Late Krishnaiah", None), ("Tq Gokak", None), ("W. O. Khan", "W. O. Khan"), ("Wolf Singh", "Wolf Singh")):
        assert person(n) == want, (n, person(n), want)
    print("ok")
