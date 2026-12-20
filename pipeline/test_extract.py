"""Run: .venv/bin/python pipeline/test_extract.py"""
import os, sys

sys.path.insert(0, os.path.dirname(__file__))
from extract import parse_counsel, mark_arguing, outcome, jurisdiction, name_key  # noqa: E402

DIGITAL = """
Case Arising From
CRIMINAL APPELLATE JURISDICTION : Criminal Appeal No.1552
of 2024
                         Appearances for Parties
     Basant R Sr. Adv., Anand Shankar, Debashis Mukherjee, Param
     Nand, Advs. for the Appellants.
     Anshul Narayan, Prem Prakash, Ms. Abha R. Sharma, Advs.
     for the Respondents.
424                                                          [2024] 3 S.C.R.
                     Judgment / Order of the Supreme Court
"""

GROUP_SENIORS = """
Appearances for Parties
Tushar Mehta, Solicitor General, K M Nataraj, A.S.G., Ms. Sonia Mathur, Mrs. Archana
[2024] 10 S.C.R.
1317
Rama Devi v. The State of Bihar and Others
Pathak Dave, Sr. Advs., Arvind Kumar Sharma, Mukesh Kumar Maroria, Advs. for the appearing parties.
Judgment / Order of the Supreme Court
"""

CLASSIC = """
CIVIL APPELLATE JURISDICTION: Civil Appeal No. 8662 of 2015.
From the Judgment and Order dated 18.05.2006 of the Securities Appellate Tribunal, Mumbai in Appeal No. 342 of
2004.
Amar Dave, E.C. Agrawala, Advs., for the Appellant.
C.U. Singh, Sr.Adv., Dhawal Mehrotra, Bhargava V. Desai,
B
Advs. forthe Respondent.
The Judgment of the Court was delivered by
DIPAK MISRA, J.
"""


def names(rows, side=None):
    return [(r["name"], r["senior"]) for r in rows if side is None or r["side"] == side]


def test_digital():
    c = parse_counsel(DIGITAL)
    assert names(c, "pet") == [("Basant R", True), ("Anand Shankar", False), ("Debashis Mukherjee", False), ("Param Nand", False)], c
    assert names(c, "res") == [("Anshul Narayan", False), ("Prem Prakash", False), ("Abha R. Sharma", False)], c


def test_group_seniors_and_headers():
    c = parse_counsel(GROUP_SENIORS)
    by = {r["name"]: r for r in c}
    assert by["Tushar Mehta"]["officer"] == "Solicitor General"
    assert by["K M Nataraj"]["officer"] == "Additional Solicitor General"
    assert by["Archana Pathak Dave"]["senior"], "page header inside the list must not split the name"
    assert by["Sonia Mathur"]["senior"]
    assert not by["Arvind Kumar Sharma"]["senior"]
    assert all(r["side"] == "unk" for r in c)


def test_missing_comma_after_title():
    c = parse_counsel("Appearances for Parties\nTushar Mehta, SG Kapil Sibal, Harin P. Raval, Sr. Advs. for the appellants.\nJudgment / Order of the Supreme Court")
    by = {r["name"]: r for r in c}
    assert by["Tushar Mehta"]["officer"] == "Solicitor General"
    assert by["Kapil Sibal"]["officer"] is None and by["Kapil Sibal"]["senior"]


def test_classic():
    c = parse_counsel(CLASSIC)
    assert names(c, "pet") == [("Amar Dave", False), ("E.C. Agrawala", False)], c
    assert names(c, "res") == [("C.U. Singh", True), ("Dhawal Mehrotra", False), ("Bhargava V. Desai", False)], c
    assert jurisdiction(CLASSIC) == "Civil"


def test_arguing_side_inference():
    text = GROUP_SENIORS + """
    2. Mr. Tushar Mehta, learned Solicitor General for the respondent-State, submitted that the appeal fails.
    3. Senior Counsels for the Appellants, Ms. Sonia Mathur and Mr. Arvind Kumar Sharma urged that the selection was valid.
    """
    c = {r["name"]: r for r in mark_arguing(text, parse_counsel(text))}
    assert c["Tushar Mehta"]["argued"] and c["Tushar Mehta"]["side"] == "res"
    assert c["Sonia Mathur"]["side"] == "pet" and c["Arvind Kumar Sharma"]["side"] == "pet"
    assert not c["Mukesh Kumar Maroria"]["argued"] and c["Mukesh Kumar Maroria"]["side"] == "unk"


OLD_1950 = """
...the earlier case ends here. Appeal dismissed.
Agent for the appellants: Mohan Behari Lal.
Agent for the respondents : I. N. Shroff.
COMMISSIONER OF INCOME-TAX v. CALCUTTA AGENCY LTD.
[SHRI HARILAL KANIA C.J., PATANJALI SASTRI and DAS JJ.]
APPEAL [Civil Appeal No. LXVIII of 1949] from a Judgment of the High Court of Bombay.
M. C. Setalvad, Attorney-General for India, (B. Sen
with him) for the appellant.
K. M. Munshi (S. K. Aiyar and N. K. Gamadia
with him) for the respondents.
1950. May 4. The Court delivered the following
Judgments:-
KANIA C.J.-This is an appeal from a decision of the High Court.
"""

LABEL_FIRST_2026 = """
Appearances for Parties
Advs. for the Appellant(s):
K. M. Nataraj, A.S.G., Zoheb Hussain, Sr. Adv., Gurmeet Singh
Makker, Saurav Roy,Ms. Kanu Aggarwal.
Advs. for the Respondent(s):
Ritin Rai, Sr. Adv., Ms. Shradha Agrawal, Aneesh V, Mridul Godha.
Judgment / Order of the Supreme Court
"""


def test_old_1950_format():
    c = parse_counsel(OLD_1950)
    pet = [(r["name"], r["officer"]) for r in c if r["side"] == "pet"]
    res = [r["name"] for r in c if r["side"] == "res"]
    assert pet == [("M. C. Setalvad", "Attorney General"), ("B. Sen", None)], c
    assert res == ["K. M. Munshi", "S. K. Aiyar", "N. K. Gamadia"], c
    assert not any("Agent" in r["name"] or "Shroff" in r["name"] for r in c)


def test_label_first_2026():
    c = parse_counsel(LABEL_FIRST_2026)
    assert [r["name"] for r in c if r["side"] == "pet"] == ["K. M. Nataraj", "Zoheb Hussain", "Gurmeet Singh Makker", "Saurav Roy", "Kanu Aggarwal"], c
    assert [r["name"] for r in c if r["side"] == "res"] == ["Ritin Rai", "Shradha Agrawal", "Aneesh V", "Mridul Godha"], c
    by = {r["name"]: r for r in c}
    assert by["K. M. Nataraj"]["officer"] == "Additional Solicitor General" and by["Ritin Rai"]["senior"]


def test_outcome():
    assert outcome("Appeal(s) allowed", "") == ("pet_win", "registry")
    assert outcome("Dismissed", "") == ("res_win", "registry")
    assert outcome("Disposed off", "Partly allowing the appeal, the Court HELD")[0] == "partial"
    assert outcome("", "Dismissing the appeal, the Court HELD")[0] == "res_win"
    assert outcome("Directions issued", "nothing")[0] == "other"


def test_name_key():
    assert name_key("K.M. Nataraj") == name_key("K M Nataraj") == name_key("K. M.  Nataraj")


if __name__ == "__main__":
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith("test_"):
            try:
                f(); print("ok  ", k)
            except AssertionError as e:
                fails += 1; print("FAIL", k, e)
    sys.exit(fails)
