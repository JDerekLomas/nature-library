#!/usr/bin/env python3
"""List every data package in the Movebank Data Repository (DSpace 7 REST API).

Writes cache/mdr-packages.json: one entry per package with DOI, title, taxa,
licence, citation, sensor types, counts and its CSV bitstreams (name, size, URL).
"""
import os
import re
import sys

from common import CACHE, get_json, load, save

API = "https://datarepository.movebank.org/server/api"
OUTFILE = os.path.join(CACHE, "mdr-packages.json")


def vals(md, key):
    return [x["value"] for x in md.get(key, [])]


def main():
    done = {p["uuid"]: p for p in load(OUTFILE, [])}
    page, pages = 0, 1
    items = []
    while page < pages:
        d = get_json("%s/discover/search/objects?dsoType=ITEM&size=100&page=%d&f.entityType=Datapackage,equals" % (API, page))
        r = d["_embedded"]["searchResult"]
        pages = r["page"]["totalPages"]
        for o in r["_embedded"]["objects"]:
            items.append(o["_embedded"]["indexableObject"])
        page += 1
    print("packages:", len(items), file=sys.stderr)
    out = []
    for n, it in enumerate(items):
        if it["uuid"] in done and done[it["uuid"]].get("files") is not None:
            out.append(done[it["uuid"]])
            continue
        md = it["metadata"]
        files = []
        try:
            full = get_json("%s/core/items/%s?embed=bundles/bitstreams" % (API, it["uuid"]))
            for b in full["_embedded"]["bundles"]["_embedded"]["bundles"]:
                if b["name"] != "ORIGINAL":
                    continue
                bs = b["_embedded"]["bitstreams"]
                lst = bs["_embedded"]["bitstreams"]
                nxt = bs.get("_links", {}).get("next", {}).get("href")
                while nxt:
                    more = get_json(nxt)
                    lst += more["_embedded"]["bitstreams"]
                    nxt = more.get("_links", {}).get("next", {}).get("href")
                for s in lst:
                    files.append({"name": s["name"], "size": s["sizeBytes"], "url": s["_links"]["content"]["href"]})
        except Exception as e:
            print("bitstreams failed", it["uuid"], e, file=sys.stderr)
            files = None
        cse = (vals(md, "mdr.citation.CSE") or [""])[0]
        cse = re.sub(r"<[^>]+>", "", cse)
        cse = re.sub(r"(https://doi\.org/\S+)\s*\1", r"\1", cse)
        doi = (vals(md, "dc.identifier.doi") or [""])[0].replace("doi:", "")
        out.append({
            "uuid": it["uuid"],
            "doi": doi,
            "title": (vals(md, "dc.title") or [""])[0],
            "taxa": vals(md, "dwc.ScientificName"),
            "rights": (vals(md, "dc.rights") or [""])[0],
            "rights_uri": (vals(md, "dc.rights.uri") or [""])[0],
            "citation": cse,
            "sensors": vals(md, "sensor.name"),
            "animals": (vals(md, "mdr.animal.count") or [None])[0],
            "locations": (vals(md, "mdr.location.count") or [None])[0],
            "study_id": (vals(md, "mdr.study.id") or [None])[0],
            "issued": (vals(md, "dc.date.issued") or [None])[0],
            "files": files,
        })
        if n % 25 == 0:
            print(n, out[-1]["title"][:70], file=sys.stderr)
            save(OUTFILE, out)
    save(OUTFILE, out)
    print("wrote", OUTFILE, len(out))


if __name__ == "__main__":
    main()
