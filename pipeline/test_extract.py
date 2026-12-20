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
