"""Parser tests on saved sample lists (pipeline/causelists/samples/), no network.

    python -m pipeline.causelists.test_causelists
"""
import datetime as dt
import gzip
import json
import os
import shutil
import sys
import tempfile
import unittest

from pipeline.causelists import cis_pdf, courts, run
from pipeline.causelists.common import case_key, case_numbers, split_advocates
from pipeline.causelists.match import Advocates, advocate_key

S = os.path.join(os.path.dirname(__file__), "samples")


def sample(name, text=False):
    p = os.path.join(S, name)
    with (gzip.open if name.endswith(".gz") else open)(p, "rt" if text else "rb") as f:
        return f.read()


class Helpers(unittest.TestCase):
    def test_case_numbers(self):
        self.assertEqual(case_numbers("WITH WP(C)/6379/2026 (D/O) in WP(C)/6379/2026"), ["WP(C)/6379/2026"])
        self.assertEqual(case_numbers("I.A.(Civil)/1061/2026 in WA/3534/2026"), ["I.A.(Civil)/1061/2026", "WA/3534/2026"])
        self.assertEqual(case_numbers("IA NO.1/2014 Application for stay"), [])
        self.assertEqual(case_numbers("Cont. Cas(C)/4/2026"), ["Cont. Cas(C)/4/2026"])

    def test_case_key(self):
        self.assertEqual(case_key("W.P.(C)/0123/2024"), "WPC/123/2024")
        self.assertEqual(case_key("WP(C)/123/2024"), case_key("WP (C)/123/2024"))
        self.assertEqual(case_key("WP/42555/2026 of X Vs Y"), "WP/42555/2026")

    def test_split_advocates(self):
        # one advocate per line, with wrapped role descriptions and party markers
        self.assertEqual(split_advocates(["MR. G BORDOLOI, SC, CO-", "OPERATION DEPTT. FOR R", "1-6)", "GA, ASSAM"]),
                         ["MR. G BORDOLOI, SC, CO-OPERATION DEPTT. FOR R 1-6)", "GA, ASSAM"])
        self.assertEqual(split_advocates(["MS N N", "SHARMA(R3,6TO17)"]), ["MS N N SHARMA(R3,6TO17)"])
        # wrapped names (Sikkim style)
        self.assertEqual(split_advocates(["MR. THINLAY DORJEE", "BHUTIA, GOVT. ADVOCATE", "MS. NATASHA PRADHAN"], wrap=True),
                         ["MR. THINLAY DORJEE BHUTIA, GOVT. ADVOCATE", "MS. NATASHA PRADHAN"])
        self.assertEqual(split_advocates(["MR. A", "MR. A"]), ["MR. A"])

    def test_advocate_key(self):
        self.assertEqual(advocate_key("MR. S C BISWAS(R9)"), advocate_key("S. C. Biswas"))
        self.assertEqual(advocate_key("N BHUJANGA RAO Deputy Solicitor General of India (R8)"), advocate_key("N. Bhujanga Rao"))
        self.assertEqual(advocate_key("MR. S BANIK, SR. ADV."), "sbanik")
        self.assertEqual(advocate_key("GA, ASSAM"), "")


class Gauhati(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.benches, cls.items = cis_pdf.parse(sample("gauhati_2026-12-21_p1-2.pdf"), wrap=False)

    def test_bench(self):
        self.assertEqual(len(self.benches), 1)
        self.assertEqual(self.benches[0].court_no, "Court No. 1")
        self.assertEqual(self.benches[0].judges, ["HONOURABLE THE CHIEF JUSTICE", "HONOURABLE MR. JUSTICE KAUSHIK GOSWAMI"])

    def test_items(self):
        self.assertEqual([i.no for i in self.items], [str(n) for n in range(1, 19)])   # across the page break
        first = self.items[0]
        self.assertEqual(first.case, "Cont.Cas(C)/641/2024")
        self.assertEqual(first.stage, "FOR ORDERS")
        self.assertEqual(first.parties, "ON THE DEATH OF DOMON LONGMAILAI HIS LEGAL HEIRS NAMELY vs SHRI PARTHA SARATHI JAHARI, ACS")
        self.assertEqual(first.pet, ["MR. B BARUAH", "MR U RONGPI"])
        self.assertEqual(first.res, ["MS. P CHAKRABORTY(R1)", "MR R M DAS(R1)", "S KUOTSU(R1)", "MR. V KHESOH(R1)"])

    def test_connected_matter(self):
        it = self.items[6]
        self.assertEqual((it.no, it.case, it.linked), ("7", "I.A.(Civil)/1061/2026", ["WA/3534/2026"]))
        self.assertEqual(it.parties, "GAUHATI HIGH COURT AND 2 ORS. vs JAHIRUL ISLAM 16 ORS.")   # main case only
        self.assertIn("HARSHIT AGARWAL", it.pet)                                                # connected row's advocate kept

    def test_wrapped_stage_heading(self):
        self.assertEqual(self.items[16].parties, "THE UNION OF INDIA AND OTHERS vs SMT APARNA BHOWMIK")
        self.assertEqual(self.items[17].stage, "FOR FRESH ADMISSION WITHOUT STAY/BAIL")


class GauhatiShiftedPage(unittest.TestCase):
    def test_page_without_header_keeps_columns(self):
        benches, items = cis_pdf.parse(sample("gauhati_2026-12-22_p3.pdf"), wrap=False)
        by_no = {i.no: i for i in items}
        self.assertEqual(by_no["12"].parties, "UNION OF INDIA AND ANR vs HAREN DAS AND 122 ORS.")
        self.assertEqual(by_no["12"].pet[0], "MRS. R DEVI")
        self.assertTrue(by_no["12"].res[0].startswith("DR G J SHARMA"))
        self.assertEqual(by_no["13"].parties, "MAHENDRA BARUAH vs THE STATE OF ASSAM AND 5 ORS")
        self.assertEqual(by_no["14"].parties, "BIJOY PERTIN vs THE STATE OF ARUNACHAL PRADESH AND 3 ORS.")
        self.assertEqual(by_no["14"].pet[:2], ["MR. M PERTIN", "MR H K DAS"])
        self.assertEqual(by_no["15"].parties, "C. VINOD AND 4 ORS. vs THE UNION OF INDIA AND 6 ORS")
        self.assertIn("MS L HMAR", by_no["15"].pet)
        self.assertEqual(by_no["15"].stage, "HEARING")


class Sikkim(unittest.TestCase):
    def test_items_and_trailing_notes(self):
        benches, items = cis_pdf.parse(sample("sikkim_2026-12-21_cj.pdf"), wrap=True)
        self.assertEqual(benches[0].judges, ["HON'BLE THE CHIEF JUSTICE MR. A. MUHAMED MUSTAQUE"])
        self.assertEqual([i.case for i in items], ["WP(C)/48/2014", "WP(C)/49/2014", "WP(C)/41/2026", "Cont. Cas(C)/4/2026"])
        self.assertEqual(items[0].pet, ["MR. PRADEEP AGARWAL"])
        self.assertIn("MR. THINLAY DORJEE BHUTIA, GOVT. ADVOCATE", items[0].res)
        self.assertEqual(items[2].stage, "ORDERS")

    def test_index_links(self):
        links = courts.Sikkim.links(None, sample("sikkim_index.html.gz", text=True))
        self.assertEqual(len(links["2026-12-21"]), 3)
        self.assertTrue(all(u.endswith(".pdf") for u in links["2026-12-21"]))


class Telangana(unittest.TestCase):
    def test_court_list(self):
        benches, items = courts.parse_telangana(sample("telangana_2026-12-21_court1.html.gz", text=True))
        self.assertEqual(benches[0].court_no, "Court No. 1")
        self.assertEqual(benches[0].judges, ["THE HONOURABLE THE ACTING CHIEF JUSTICE P.SAM KOSHY", "THE HONOURABLE SRI JUSTICE PULLA KARTHIK"])
        it = items[0]
        self.assertEqual((it.no, it.case, it.linked, it.stage), ("1", "CC/2270/2023", ["CC/45/2024"], "ADMISSION"))
        self.assertEqual(it.parties, "K. Manohara vs Shri Vineet Pandey, IPoS")
        self.assertEqual(it.pet, ["J SUDHEER"])
        self.assertTrue(all("th:text" not in a and "-->" not in a for i in items for a in i.pet + i.res))   # template comments dropped
        self.assertEqual(items[2].bench, 1)

    def test_courts(self):
        cs = courts.courts_of(sample("telangana_courts_2026-12-21.html.gz", text=True))
        self.assertEqual(cs[0], "COURT NO. 1")
        self.assertEqual(len(cs), 23)


class Output(unittest.TestCase):
    def test_json_and_window(self):
        tmp = tempfile.mkdtemp()
        try:
            idx = os.path.join(tmp, "hcdb.json")
            run._write(idx, [["b-baruah-gauhati", "B. Baruah", "18_6", 10, 0, 0, 0, 2025, 2026],
                       ["s-dutta-gauhati", "S. Dutta", "18_6", 3, 0, 0, 0, 2025, 2026],
                       ["s-dutta-2-gauhati", "S Dutta", "18_6", 2, 0, 0, 0, 2025, 2026]])
            adv = Advocates(idx)
            benches, items = cis_pdf.parse(sample("gauhati_2026-12-21_p1-2.pdf"))
            day = dt.date(2026, 12, 21)
            j = run.to_json(courts.Gauhati, day, benches, items, ["u"], adv, {"CONTCASC/641/2024": "ASHC010000012024"})
            self.assertEqual(j["items"][0]["pa"][0], ["MR. B BARUAH", "b-baruah-gauhati"])          # unique name: linked
            self.assertEqual(j["items"][0]["cnr"], "ASHC010000012024")
            dutta = [a for r in j["items"] for a in r.get("ra", []) if "S DUTTA" in a[0]]
            self.assertTrue(dutta and all(len(a) == 1 for a in dutta))                              # ambiguous: not linked
            os.makedirs(os.path.join(tmp, "out", "gauhati"))
            for d in ("2026-12-01", "2026-12-21"):
                run._write(os.path.join(tmp, "out", "gauhati", d + ".json"), j)
            index = run.write_index(os.path.join(tmp, "out"), dt.date(2026, 12, 14))
            g = [c for c in index["courts"] if c["id"] == "gauhati"][0]
            self.assertEqual([d["date"] for d in g["dates"]], ["2026-12-21"])                       # old list pruned
            self.assertFalse(os.path.exists(os.path.join(tmp, "out", "gauhati", "2026-12-01.json")))
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    sys.exit(unittest.main(verbosity=1))
