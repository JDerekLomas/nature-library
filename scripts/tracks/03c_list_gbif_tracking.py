#!/usr/bin/env python3
"""The GBIF pass that 03a_list_gbif.py never finished, done another way: GBIF now files
datasets under a category, "Tracking" among them. List that category whole (title,
licence, records, publisher), leave out the datasets OBIS also serves (read there) and
those without an open licence, and for the rest fetch one record to see whether it
carries an organismID and which species it is. Writes cache/gbif-tracking.json; the
datasets worth reading are then named by hand in gbif-datasets.txt and read by
03b_process_gbif.py.

About one request a second.
"""
import os
import time

from common import CACHE, get_json, load, save

OUTFILE = os.path.join(CACHE, "gbif-tracking.json")
LIC = {
    "http://creativecommons.org/publicdomain/zero/1.0/legalcode": "CC0",
    "http://creativecommons.org/licenses/by/4.0/legalcode": "CC BY 4.0",
    "http://creativecommons.org/licenses/by-nc/4.0/legalcode": "CC BY-NC 4.0",
}
API = "https://api.gbif.org/v1/"

found = {d["key"]: d for d in load(OUTFILE, [])}
off = 0
while True:
    d = get_json(API + "dataset/search?category=Tracking&type=OCCURRENCE&limit=200&offset=%d" % off)
    for r in d["results"]:
        found.setdefault(r["key"], {"key": r["key"], "title": r["title"], "license": r.get("license"),
                                    "licence": LIC.get(r.get("license")), "records": r.get("recordCount"),
                                    "org": r.get("publishingOrganizationTitle"), "host": r.get("hostingOrganizationTitle"),
                                    "doi": r.get("doi")})
    off += 200
    time.sleep(0.8)
    if d.get("endOfRecords") or off > 5000:
        break
obis = load(os.path.join(CACHE, "obis-datasets.json"), [])
in_obis = {(d.get("gbif") or "").split("/")[-1] for d in obis} | {d["title"].strip().lower() for d in obis}
print("tracking datasets on GBIF:", len(found), flush=True)
n = 0
for k, v in found.items():
    v["obis"] = k in in_obis or (v["title"] or "").strip().lower() in in_obis
    if "organism" in v or not v["licence"] or v["obis"] or not v.get("records"):
        continue
    try:
        f = get_json(API + "occurrence/search?datasetKey=%s&limit=1&hasCoordinate=true" % k)
    except Exception as e:
        print("fail", k, e, flush=True)
        continue
    r = (f.get("results") or [{}])[0]
    v["organism"] = bool(r.get("organismID"))
    v["sample"] = {x: r.get(x) for x in ("species", "organismID", "eventDate", "samplingProtocol")}
    time.sleep(0.6)
    n += 1
    if n % 25 == 0:
        save(OUTFILE, list(found.values()))
        print(n, flush=True)
save(OUTFILE, list(found.values()))
print("open licence, not in OBIS, organism ids on the records:", sum(1 for v in found.values() if v.get("organism")))
