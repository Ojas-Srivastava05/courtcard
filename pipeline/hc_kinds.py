"""Which everyday kind of case a High Court case is, from the type code in its number ("W.P.(C)/617/2026" -> "WPC" -> govt).

Each court picks its own codes, and a few mean different things in different courts (OVERRIDE). A code that covers many
kinds of dispute, or that we are not sure of, is left out rather than guessed. The kinds match web/lib/problems.ts."""
import re

KINDS = ("bail", "criminal", "property", "family", "service", "govt", "accident", "business", "tax")
_TYPE = re.compile(r"^\s*(\S.*?)\s*/\s*\d{1,7}\s*/\s*(?:19|20)\d{2}\b")

OVERRIDE = {
    ("19_16", "MAT"): "govt",        # Calcutta: mandamus appeal, not matrimonial
    ("19_16", "CRMA"): "bail", ("19_16", "CRMM"): "bail", ("19_16", "CRMDB"): "bail", ("19_16", "CRMNDPS"): "bail",
    ("19_16", "CO"): "property", ("19_16", "AP"): "business",
    ("22_18", "MCRC"): "bail", ("22_18", "MCRCA"): "bail",       # Chhattisgarh: bail; quashing is CRMP
    ("3_22", "FAO"): None,           # Punjab and Haryana: accident, land and other first appeals together
    ("3_22", "FAOM"): "family", ("29_3", "MFA"): "accident", ("8_9", "CW"): "govt", ("22_18", "WPT"): "tax",
    ("24_17", "SCA"): "govt", ("24_17", "SCRA"): "criminal",
}
EXACT = {
    "bail": "BA ABA AB BA1 ABLAPL BLAPL NABAIL CRLMB",
    "family": "FCA FC FAMAT RPFC RPFAM OPFC MATAPP MATAPPEAL MATAPPFC MATA MATCASE CRLREVPMAT FAOFC FAMCA",
    "service": "WPS WPSS WPSB SWP WRIA CWPOA WPST WPCT OPKAT OPCAT WPCAT",
    "tax": "ITA ITTA ITR TAXAP TAXAPP TAXC TCA STA STR STRP CSTA CEA CEXA CEXAD VATA VATAP TREVC WTAX MAIT GSTA CUSAA",
    "business": "AA AC COMAP COMCA COMS CSCOMM CSOS CACOMM FAOCOMM RFACOMM APCOM COMMERCIALAPP",
    "property": "SA RSA RFA FA AS CRP CRPNPD CRPPD CR CREV CMPMO LAAS LAAPP LAA RCREV RCR CCCA SAO CFA CSA HRRP FAO CRPMD SAMD",
    "govt": "WP WPC CWP CWJC WPA WRIC WPMS WPMB WA LPA OWP CW WPMD WAMD WPPIL PIL CWPIL WPO WPL SAW OJC WPAP",
    "criminal": "MCRC APEAL ACQA ACQAPP HCP OPCRL WPCRL WPCR SCRA JCRLA WPCRLMD",
}
PREFIX = (("bail", ("BAIL",)), ("accident", ("MAC", "OPMAC")), ("business", ("ARB", "OMP")),
          ("criminal", ("CRL", "CRM", "CRA", "CRR", "CRWP", "CRWJ", "CRIL")))
_CODE = {c: k for k, v in EXACT.items() for c in v.split()}


def kind_of(court, title):
    m = _TYPE.match((title or "").split(" of ", 1)[0])
    if not m:
        return None
    code = re.sub(r"[^A-Z0-9]", "", m.group(1).upper())
    if (court, code) in OVERRIDE:
        return OVERRIDE[court, code]
    if code in _CODE:
        return _CODE[code]
    for kind, ps in PREFIX:
        if code.startswith(ps):
            return kind
    return None


if __name__ == "__main__":
    for court, t, want in (("7_26", "W.P.(C)/617/2026 of A Vs B", "govt"), ("7_26", "BAIL APPLN./12/2025 of A Vs S", "bail"),
                           ("19_16", "MAT/5/2024 of A Vs B", "govt"), ("32_4", "Mat.Appeal/5/2024 of A Vs B", "family"),
                           ("36_29", "MACMA/9/2019 of A Vs B", "accident"), ("3_22", "FAO/45/2023 of A Vs B", None),
                           ("3_22", "CR/45/2023 of A Vs B", "property"), ("33_10", "CRL OP/3/2024 of A Vs B", "criminal"),
                           ("9_13", "", None), ("28_2", "ITTA/3/2024 of A Vs B", "tax"), ("8_9", "CREV/3/2024 of A", "property")):
        assert kind_of(court, t) == want, (court, t, kind_of(court, t))
    print("ok")
