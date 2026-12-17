#!/usr/bin/env python3
"""Tracking datasets published on Zenodo in Movebank CSV format (chiefly the INBO /
LifeWatch bird tracking series, CC0). Same reduction as the repository packages.

The records to read are listed in zenodo-records.txt (one record id per line,
'#' comments). Only CC0 / CC BY / CC BY-NC records are used.
"""
import importlib
import os
import re
import sys

from common import CACHE, HERE, PARTS, get_json, load, save

mdr = importlib.import_module("02_process_mdr")
LOG = os.path.join(CACHE, "zenodo-log.json")
LIC = {"cc-zero": "CC0", "cc0-1.0": "CC0", "cc-by-4.0": "CC BY 4.0", "cc-by-nc-4.0": "CC BY-NC 4.0"}


def cite(m, doi):
    names = []
    for c in m.get("creators", []):
        n = c.get("name", "")
        if "," in n:
            fam, giv = [x.strip() for x in n.split(",", 1)]
            n = fam + " " + "".join(w[0] for w in re.split(r"[ -]+", giv) if w)
        names.append(n)
    year = (m.get("publication_date") or "")[:4]
    return "%s (%s) %s. Zenodo. https://doi.org/%s" % (", ".join(names), year, m["title"].rstrip("."), doi)


def main():
    ids = [l.split("#")[0].strip() for l in open(os.path.join(HERE, "zenodo-records.txt"))]
    ids = [i for i in ids if i]
    only = sys.argv[1:]
    log = load(LOG, {})
    for rid in ids:
        if only and rid not in only:
            continue
        if not only and log.get(rid, {}).get("status") in ("done", "empty", "rejected"):
            continue
        r = get_json("https://zenodo.org/api/records/%s" % rid)
        m = r["metadata"]
        lic = LIC.get((m.get("license") or {}).get("id", "").lower())
        if not lic:
            log[rid] = {"status": "rejected", "why": "licence %r" % (m.get("license"),), "title": m["title"]}
            save(LOG, log)
            continue
        doi = r["doi"]
        pkg = {
            "source": "Zenodo", "doi": doi, "title": m["title"], "citation": cite(m, doi), "licence": lic,
            "rights": (m.get("license") or {}).get("id"), "taxa": [], "sensors": ["GPS"],
            "files": [{"name": f["key"], "size": f["size"], "url": f["links"]["self"]} for f in r.get("files", [])],
        }
        try:
            part = mdr.process(pkg)
        except Exception as e:
            log[rid] = {"status": "error", "why": repr(e), "title": m["title"]}
            print("ERR", rid, e, flush=True)
            save(LOG, log)
            continue
        n = sum(len(e["cands"]) for e in part["taxa"].values())
        if n:
            save(os.path.join(PARTS, "zenodo-%s.json" % rid), part, compact=True)
        summ = {tx: [e["seen"], e["moving"], (e["cands"][0]["maxKm"] if e["cands"] else 0)] for tx, e in part["taxa"].items()}
        log[rid] = {"status": "done" if n else "empty", "title": m["title"], "doi": doi, "licence": lic,
                    "files": part["files"], "taxa": summ}
        print(rid, m["title"][:60], summ, flush=True)
        save(LOG, log)


if __name__ == "__main__":
    main()
