# Courtcard parsed data

Machine-written by `.github/workflows/update.yml`; do not edit by hand.

* `sc/<year>.jsonl.gz` — one Supreme Court judgment per line with parsed counsel, side, outcome and subject area.
* `sc/<year>.info.json` — source ETags and parser version, used to re-parse only what changed.
* `summary.json`, `hc_summary.json` — totals of the last build that passed the sanity gate.

Derived from the Indian Supreme Court Judgments and Indian High Court Judgments datasets (CC-BY-4.0).
