#!/usr/bin/env python3
"""List OBIS datasets and keep those that look like animal tracking (by title/abstract
keywords), then check a sample record of each for an organismID. Writes cache/obis-datasets.json.

  python3 04a_list_obis.py                  # the keyword pass (only when the list is empty), then the organismID check
  python3 04a_list_obis.py --ids <id> ...   # add named OBIS datasets whose titles carry no tracking word
"""
import os
import re
import sys

from common import CACHE, get_json, load, save

OUTFILE = os.path.join(CACHE, "obis-datasets.json")
KEY = re.compile(r"track|telemetr|satellite|argos|\bPTT\b|geolocat|\bGLS\b|trajectory|biologging|bio-logging|"
                 r"tagging|tagged|\btags?\b|migration|movement", re.I)


def licence(text):
    t = (text or "").lower()
    if "cc0" in t or "public domain" in t:
        return "CC0"
    if "non commercial" in t or "noncommercial" in t or "by-nc" in t:
        return "CC BY-NC 4.0"
    if "attribution" in t and "cc-by" in t.replace(" ", "-") or "(cc-by" in t:
        return "CC BY 4.0"
    return None


def entry(r):
    return {
        "id": r["id"], "title": r.get("title") or "", "records": r.get("records"), "gbif": r.get("gbif_uuid"),
        "rights": r.get("intellectualrights"), "licence": licence(r.get("intellectualrights")),
        "citation": r.get("citation"), "doi": r.get("citation_id"), "url": r.get("url"),
        "node": ", ".join(n.get("name", "") for n in (r.get("nodes") or [])),
    }


def main():
    found = {d["id"]: d for d in load(OUTFILE, [])}
    if "--ids" in sys.argv:
        for i in sys.argv[sys.argv.index("--ids") + 1:]:
            rs = get_json("https://api.obis.org/v3/dataset/%s" % i).get("results", [])
            if rs and i not in found:
                found[i] = entry(rs[0])
                found[i]["added_by_hand"] = True
                print("added", i, found[i]["title"], found[i]["licence"], flush=True)
    if not found:
        off = 0
        while True:
            d = get_json("https://api.obis.org/v3/dataset?size=1000&skip=%d" % off, timeout=180)
            res = d.get("results", [])
            for r in res:
                title = r.get("title") or ""
                if not KEY.search(title):
                    continue
                found[r["id"]] = {
                    "id": r["id"], "title": title, "records": r.get("records"), "gbif": r.get("gbif_uuid"),
                    "rights": r.get("intellectualrights"), "licence": licence(r.get("intellectualrights")),
                    "citation": r.get("citation"), "doi": r.get("citation_id"), "url": r.get("url"),
                    "node": ", ".join(n.get("name", "") for n in (r.get("nodes") or [])),
                }
            off += len(res)
            print(off, d.get("total"), len(found), flush=True)
            if not res or off >= d.get("total", 0):
                break
        save(OUTFILE, list(found.values()))
    n = 0
    for k, v in found.items():
        if "organism" in v:
            continue
        if "aggregated per 1-degree cell" in v["title"] or not v["licence"] or not v.get("records"):
            v["organism"] = None
            continue
        try:
            s = get_json("https://api.obis.org/v3/occurrence?datasetid=%s&size=3&fields=organismID,species,basisOfRecord,eventDate,samplingProtocol" % k)
        except Exception as e:
            print("fail", k, e)
            continue
        rs = s.get("results", [])
        v["organism"] = rs[0].get("organismID") if rs else None
        v["sample"] = rs[:1]
        n += 1
        if n % 50 == 0:
            save(OUTFILE, list(found.values()))
            print(n, flush=True)
    save(OUTFILE, list(found.values()))
    ok = [v for v in found.values() if v.get("organism")]
    print("candidates:", len(found), "with organismID:", len(ok))


if __name__ == "__main__":
    main()
