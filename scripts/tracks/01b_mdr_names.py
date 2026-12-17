#!/usr/bin/env python3
"""Common names from the Movebank Data Repository's taxon records -> cache/names-en.json."""
import os

from common import CACHE, get_json, save

API = "https://datarepository.movebank.org/server/api"
names = {}
page, pages = 0, 1
while page < pages:
    d = get_json("%s/discover/search/objects?dsoType=ITEM&size=50&page=%d&f.entityType=Taxon,equals" % (API, page))
    r = d["_embedded"]["searchResult"]
    pages = r["page"]["totalPages"]
    for o in r["_embedded"]["objects"]:
        md = o["_embedded"]["indexableObject"]["metadata"]
        sci = (md.get("taxon.scientificName") or [{}])[0].get("value")
        en = (md.get("taxon.commonName") or [{}])[0].get("value")
        if sci and en:
            names[sci.strip()] = en.strip()
    page += 1
save(os.path.join(CACHE, "names-en.json"), dict(sorted(names.items())))
print(len(names))
