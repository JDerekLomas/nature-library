#!/usr/bin/env python3
"""Single tracking tables deposited on Zenodo or Dryad (Dryad datasets are mirrored as
Zenodo records, which is where the files are read from), named one by one in
extra-datasets.json with the columns to read. The licence, title, authors, date and DOI
are taken from the record at run time; a record whose licence is not CC0, CC BY or
CC BY-NC is rejected. Each table must hold observed fixes: tables of model output are
not listed (see "rejected" in extra-datasets-rejected.json for the ones looked at).

Usage:
  python3 09_process_files.py            # every entry not yet done
  python3 09_process_files.py <key> ...
"""
import importlib
import json
import math
import os
import re
import sys
import urllib.parse

from common import CACHE, HERE, PARTS, get_json, load, save
import stream

obis = importlib.import_module("04_process_obis")
LOG = os.path.join(CACHE, "extra-log.json")
LIC = {"cc-zero": "CC0", "cc0-1.0": "CC0", "cc-by-4.0": "CC BY 4.0", "cc-by-nc-4.0": "CC BY-NC 4.0"}


def norm_ts(s, order):
    """Date and time in the stated order ('ymd', 'dmy' or 'mdy') -> 'YYYY-MM-DD HH:MM:SS'."""
    s = (s or "").strip().replace("T", " ")
    d, _, t = s.partition(" ")
    p = re.split(r"[-/.]", d)
    if len(p) != 3:
        return None
    try:
        a, b, c = int(p[0]), int(p[1]), int(p[2])
    except ValueError:
        return None
    y, mo, da = {"ymd": (a, b, c), "dmy": (c, b, a), "mdy": (c, a, b)}[order]
    if y < 100:
        y += 2000 if y < 50 else 1900
    if not (1950 < y < 2100 and 1 <= mo <= 12 and 1 <= da <= 31):
        return None
    m = re.match(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?", t.strip())
    hh, mm, ss = (int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)) if m else (0, 0, 0)
    return "%04d-%02d-%02d %02d:%02d:%02d" % (y, mo, da, hh, mm, ss)


def utm_to_lonlat(x, y, zone, south):
    """Inverse transverse Mercator on the WGS84 ellipsoid (a change of coordinates, exact to
    well under a metre; no position is altered)."""
    a, f = 6378137.0, 1 / 298.257223563
    e2 = f * (2 - f)
    k0 = 0.9996
    x -= 500000.0
    if south:
        y -= 10000000.0
    m = y / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p1 = (mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu)
          + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu))
    ep2 = e2 / (1 - e2)
    c1 = ep2 * math.cos(p1) ** 2
    t1 = math.tan(p1) ** 2
    n1 = a / math.sqrt(1 - e2 * math.sin(p1) ** 2)
    r1 = a * (1 - e2) / (1 - e2 * math.sin(p1) ** 2) ** 1.5
    d = x / (n1 * k0)
    lat = p1 - (n1 * math.tan(p1) / r1) * (d ** 2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24
                                           + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720)
    lon = (d - (1 + 2 * t1 + c1) * d ** 3 / 6 + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120) / math.cos(p1)
    return math.degrees(lon) + (zone * 6 - 183), math.degrees(lat)


def cite(m, doi):
    names = []
    for c in m.get("creators", []):
        n = c.get("name", "")
        if "," in n:
            fam, giv = [x.strip() for x in n.split(",", 1)]
            n = fam + " " + "".join(w[0] for w in re.split(r"[ -]+", giv) if w)
        names.append(n)
    year = (m.get("publication_date") or "")[:4]
    host = "Dryad" if doi.startswith("10.5061/") or doi.startswith("10.7291/") else "Zenodo"
    return "%s (%s) %s. %s. https://doi.org/%s" % (", ".join(names), year, m["title"].strip().rstrip("."), host, doi)


def process(e):
    r = get_json("https://zenodo.org/api/records/%s" % e["record"])
    m = r["metadata"]
    lic = LIC.get(((m.get("license") or {}).get("id") or "").lower())
    doi = r.get("doi") or m.get("doi")
    url = "https://doi.org/" + doi
    if not lic:
        return {"status": "rejected", "title": m["title"], "url": url, "why": "licence %r" % (m.get("license"),)}
    f = next((x for x in r.get("files", []) if x["key"] == e["file"]), None)
    if not f:
        return {"status": "error", "title": m["title"], "url": url, "why": "file %s not on the record" % e["file"]}
    furl = "https://zenodo.org/api/records/%s/files/%s/content" % (e["record"], urllib.parse.quote(e["file"]))
    cols = e["cols"]
    inds = {}
    st = {}
    head = None
    rows = kept = 0
    for row in stream.rows(furl, state=st, delimiter=e.get("delimiter", ",")):
        if head is None:
            head = {c.strip().strip('"').lstrip("﻿"): i for i, c in enumerate(row)}
            miss = [v for v in list(cols.values()) + ([e["species_col"]] if e.get("species_col") else []) if v not in head]
            if miss:
                return {"status": "error", "title": m["title"], "url": url, "why": "columns missing: %s" % miss}
            continue
        rows += 1
        try:
            org = row[head[cols["id"]]].strip()
            ts = norm_ts(row[head[cols["ts"]]], e["dates"])
            if e.get("utm"):
                lon, lat = utm_to_lonlat(float(row[head[cols["x"]]]), float(row[head[cols["y"]]]), e["utm"]["zone"], e["utm"]["south"])
            else:
                lon, lat = float(row[head[cols["lon"]]]), float(row[head[cols["lat"]]])
            lc = row[head[cols["lc"]]].strip() if cols.get("lc") else ""
            sp = e.get("species") or e["species_map"].get(row[head[e["species_col"]]].strip())
        except (ValueError, IndexError):
            continue
        if not org or not ts or not sp or lc == "Z":
            continue
        if e.get("lc_keep") and lc not in e["lc_keep"]:
            continue                                 # raw Argos table with no filter of the publisher's: only the classes with a stated error are kept
        kept += 1
        d = inds.setdefault((sp, org), {})
        day = ts[:10]
        cur = d.get(day)
        if cur is None or ts < cur[0]:
            d[day] = (ts, lon, lat)
    if st.get("incomplete") or st.get("error"):
        return {"status": "error", "title": m["title"], "url": url, "why": "transfer broke off: %s" % (st.get("incomplete") or st.get("error"))}
    taxa = obis.reduce_individuals(inds, e["tag"])
    part = {"source": "Dryad" if doi.startswith("10.5061/") else "Zenodo", "doi": doi, "url": url, "title": m["title"].strip(),
            "citation": cite(m, doi), "licence": lic, "rights": (m.get("license") or {}).get("id"),
            "files": [{"name": e["file"], "bytes": f["size"], "rows": rows, "kept": kept}], "taxa": taxa}
    n = sum(len(x["cands"]) for x in taxa.values())
    if n:
        save(os.path.join(PARTS, "extra-%s.json" % e["key"]), part, compact=True)
    summ = {tx: [x["seen"], x["moving"], (x["cands"][0]["maxKm"] if x["cands"] else 0)] for tx, x in taxa.items()}
    return {"status": "done" if n else "empty", "title": part["title"], "licence": lic, "url": url, "rows_read": rows, "taxa": summ,
            "tag": e["tag"], "why_tag": e.get("why_tag"), "note": e.get("note"), "lc_keep": e.get("lc_keep"),
            "why": None if n else "no individual moved more than 50 km"}


def main():
    todo = load(os.path.join(HERE, "extra-datasets.json"), [])
    only = sys.argv[1:]
    log = load(LOG, {})
    for e in todo:
        if only and e["key"] not in only:
            continue
        if not only and log.get(e["key"], {}).get("status") in ("done", "empty", "rejected"):
            continue
        try:
            res = process(e)
        except Exception as ex:
            res = {"status": "error", "why": repr(ex), "title": e["key"]}
        log = load(LOG, {})
        log[e["key"]] = res
        save(LOG, log)
        print(res["status"], e["key"], res.get("title", "")[:60], res.get("taxa") or res.get("why"), flush=True)


if __name__ == "__main__":
    main()
