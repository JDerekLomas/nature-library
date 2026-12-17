#!/usr/bin/env python3
"""Tag type for OBIS datasets whose title does not say what the tag was.

04_process_obis.py infers the tag from the dataset title; where that gives "other",
this reads the dataset's abstract from OBIS and looks for the words there. The answers,
with the words they rest on, go to cache/obis-tags.json, and 05_build.py applies them
(a geolocator dataset labelled "other" would escape the geolocator cleaning rules)."""
import glob
import json
import os
import re

from common import CACHE, PARTS, get_json, load, save

OUT = os.path.join(CACHE, "obis-tags.json")

# first match wins: light-level tags first, since their abstracts often also mention GPS or satellites
WORDS = [
    ("geolocator", r"geolocat|\bGLS\b|light[- ]level|light[- ]based|global location sens|\bPSAT|pop[- ]?up|archival tag|light log"),
    ("acoustic", r"acoustic|\bVemco\b|\bV\d{1,2}\b|receiver|hydrophone|\bOTN\b|Ocean Tracking Network"),
    ("gps", r"\bGPS\b|\bGNSS\b|Fastloc"),
    ("argos", r"\bArgos\b|\bPTT|satellite[- ](?:tag|transmit|track|telemet|relay|link)|platform (?:transmitter )?terminal|\bSPOT\d?\b|\bSRDL\b|\bKiwisat\b|satellite"),
    ("radio", r"radio[- ]?(?:tag|track|telemet|transmit)|\bVHF\b"),
]


def main():
    out = load(OUT, {})
    for fn in sorted(glob.glob(os.path.join(PARTS, "obis-*.json"))):
        part = load(fn)
        if not any(c["tag"] == "other" for e in part["taxa"].values() for c in e["cands"]):
            continue
        ds = os.path.basename(fn)[5:-5]
        if ds in out:
            continue
        d = get_json("https://api.obis.org/v3/dataset/" + ds, timeout=120)
        r = (d.get("results") or [{}])[0]
        text = " ".join(str(r.get(k) or "") for k in ("title", "abstract"))
        tag, ev = "other", ""
        for t, rx in WORDS:
            m = re.search(rx, text, re.I)
            if m:
                a = max(0, m.start() - 50)
                tag, ev = t, re.sub(r"\s+", " ", text[a:m.end() + 50]).strip()
                break
        out[ds] = {"title": part["title"], "tag": tag, "evidence": ev}
        save(OUT, out)
        print(tag.ljust(10), part["title"][:60], "|", ev[:110], flush=True)


if __name__ == "__main__":
    main()
