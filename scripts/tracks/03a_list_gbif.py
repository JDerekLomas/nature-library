#!/usr/bin/env python3
"""Find tracking datasets on GBIF (occurrence datasets whose records carry an organismID
and a machine-observation basis). Writes cache/gbif-datasets.json."""
import os
import urllib.parse

from common import CACHE, get_json, load, save

OUTFILE = os.path.join(CACHE, "gbif-datasets.json")
QUERIES = ["tracking", "telemetry", "satellite tracking", "Argos", "GPS tracking", "geolocator", "bio-logging",
           "Movebank", "satellite tag", "satellite telemetry", "biologging", "PTT", "migration tracking",
           "bird tracking", "satellite-tracked", "tagged", "GLS"]
LIC = {
    "http://creativecommons.org/publicdomain/zero/1.0/legalcode": "CC0",
    "http://creativecommons.org/licenses/by/4.0/legalcode": "CC BY 4.0",
    "http://creativecommons.org/licenses/by-nc/4.0/legalcode": "CC BY-NC 4.0",
}

found = {d["key"]: d for d in load(OUTFILE, [])}
for q in QUERIES:
    off = 0
    while True:
        d = get_json("https://api.gbif.org/v1/dataset/search?type=OCCURRENCE&limit=200&offset=%d&q=%s" % (off, urllib.parse.quote(q)))
        for r in d["results"]:
            if r["key"] in found:
                continue
            found[r["key"]] = {"key": r["key"], "title": r["title"], "license": r.get("license"),
                               "licence": LIC.get(r.get("license")), "records": r.get("recordCount"),
                               "org": r.get("publishingOrganizationTitle"), "q": q}
        off += 200
        if d.get("endOfRecords") or off >= 1000:
            break
    print(q, len(found), flush=True)
    save(OUTFILE, list(found.values()))

# which of them are really tracks: organismId facet on machine observations
for k, v in found.items():
    if "organisms" in v:
        continue
    if "aggregated per 1-degree cell" in v["title"] or not v["licence"] or not v.get("records"):
        v["organisms"] = None
        continue
    try:
        f = get_json("https://api.gbif.org/v1/occurrence/search?datasetKey=%s&limit=0&facet=organismId&facet=speciesKey&facet=basisOfRecord&facetLimit=300&hasCoordinate=true" % k)
    except Exception as e:
        print("fail", k, e)
        continue
    fac = {x["field"]: x["counts"] for x in f.get("facets", [])}
    v["count"] = f.get("count")
    v["organisms"] = [[c["name"], c["count"]] for c in fac.get("ORGANISM_ID", [])]
    v["speciesKeys"] = [[c["name"], c["count"]] for c in fac.get("SPECIES_KEY", [])][:40]
    v["basis"] = {c["name"]: c["count"] for c in fac.get("BASIS_OF_RECORD", [])}
save(OUTFILE, list(found.values()))
ok = [v for v in found.values() if v.get("organisms")]
print("datasets:", len(found), "with organism ids:", len(ok))
