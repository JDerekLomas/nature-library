#!/usr/bin/env python3
"""Tracking datasets published to GBIF as occurrences with an organismID, read from
their Darwin Core archives (a few MB each; the occurrence API is about 5 KB a record
and far too heavy for whole datasets).

The datasets to read are named in gbif-datasets.txt (dataset key, '#' comment).
Each archive is downloaded to data/raw/tracks/, parsed and deleted.

Usage:
  python3 03b_process_gbif.py            # every key in gbif-datasets.txt not yet done
  python3 03b_process_gbif.py <key> ...
"""
import csv
import importlib
import io
import os
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

from common import CACHE, HERE, PARTS, RAW, download, get_json, load, save

obis = importlib.import_module("04_process_obis")
csv.field_size_limit(1 << 26)

LOG = os.path.join(CACHE, "gbif-log.json")
MAX_ARCHIVE = 300 * 1024 * 1024
LIC = {
    "http://creativecommons.org/publicdomain/zero/1.0/legalcode": "CC0",
    "http://creativecommons.org/licenses/by/4.0/legalcode": "CC BY 4.0",
    "http://creativecommons.org/licenses/by-nc/4.0/legalcode": "CC BY-NC 4.0",
}


ID_IN_REMARKS = re.compile(r"(?:Shark|Animal|Individual|Turtle|Bird|Tag) ID:\s*([^;,|\s]+)", re.I)


def norm_col(c):
    """'http://rs.tdwg.org/dwc/terms/organismID', 'Organism id' -> 'organismid'."""
    return re.sub(r"[ _]+", "", (c or "").split("/")[-1]).lower()


def core_tables(zf):
    """Yield (filename, delimiter, column names) for tables in the archive that hold occurrences."""
    names = zf.namelist()
    if "meta.xml" in names:
        root = ET.fromstring(zf.read("meta.xml"))
        for el in root:
            tag = el.tag.split("}")[-1]
            if tag not in ("core", "extension"):
                continue
            if not (el.get("rowType") or "").endswith("Occurrence"):
                continue
            loc = None
            for f in el.iter():
                if f.tag.split("}")[-1] == "location":
                    loc = f.text
            delim = (el.get("fieldsTerminatedBy") or "\\t").replace("\\t", "\t")
            cols = {}
            for f in el:
                t = f.tag.split("}")[-1]
                if t in ("id", "coreid") and f.get("index") is not None:
                    cols[int(f.get("index"))] = t
                elif t == "field" and f.get("index") is not None:
                    cols[int(f.get("index"))] = norm_col(f.get("term"))
            header = int(el.get("ignoreHeaderLines") or 0)
            if loc:
                yield loc, delim, cols, header, bool(el.get("fieldsEnclosedBy"))
    else:
        for n in names:
            if n.lower().startswith("occurrence"):
                yield n, "\t", None, 1, False


def process(key):
    meta = get_json("https://api.gbif.org/v1/dataset/%s" % key)
    lic = LIC.get(meta.get("license"))
    if not lic:
        return {"status": "rejected", "why": "licence %r" % meta.get("license"), "title": meta["title"]}
    url = next((e["url"] for e in meta.get("endpoints", []) if e["type"] == "DWC_ARCHIVE"), None)
    if not url:
        return {"status": "error", "why": "no Darwin Core archive endpoint", "title": meta["title"]}
    dest = os.path.join(RAW, "gbif-%s.zip" % key)
    try:
        size = os.path.getsize(dest) if os.path.exists(dest) else download(url, dest, timeout=1800)
        if size > MAX_ARCHIVE:
            return {"status": "rejected", "why": "archive is %d MB" % (size // 1048576), "title": meta["title"]}
        inds = {}
        protocol = ""
        rows = 0
        with zipfile.ZipFile(dest) as zf:
            for loc, delim, cols, header, quoted in core_tables(zf):
                with zf.open(loc) as raw:
                    rd = csv.reader(io.TextIOWrapper(raw, encoding="utf-8", errors="replace", newline=""),
                                    delimiter=delim, quoting=csv.QUOTE_MINIMAL if (quoted or delim != "\t") else csv.QUOTE_NONE)
                    head = None
                    for i, r in enumerate(rd):
                        if i < header:
                            if cols is None:
                                head = {norm_col(c): j for j, c in enumerate(r)}
                            continue
                        if head is None:
                            head = {v: k for k, v in (cols or {}).items()}
                            need = [head.get(c) for c in ("eventdate", "decimallongitude", "decimallatitude")]
                            c_org = head.get("organismid")
                            c_rem = head.get("occurrenceremarks")
                            if any(x is None for x in need) or (c_org is None and c_rem is None):
                                break
                            c_ts, c_lon, c_lat = need
                            c_sp = head.get("scientificname")
                            c_pr = head.get("samplingprotocol")
                            c_st = head.get("occurrencestatus")
                            width = max(x for x in (c_org or 0, c_rem or 0, c_ts, c_lon, c_lat, c_sp or 0))
                        if len(r) <= width:
                            continue
                        rows += 1
                        org = r[c_org].strip() if c_org is not None else ""
                        if not org and c_rem is not None:
                            # no organismID column: some publishers name the animal in the remarks ("Shark ID: A-1551")
                            m = ID_IN_REMARKS.search(r[c_rem])
                            org = m.group(1) if m else ""
                        sp = r[c_sp].strip() if c_sp is not None else ""
                        ts = obis.norm_ts(r[c_ts])
                        if not org or not sp or not ts or not r[c_lon] or not r[c_lat]:
                            continue
                        if c_st is not None and len(r) > c_st and r[c_st].strip().lower() == "absent":
                            continue
                        try:
                            lon, lat = float(r[c_lon]), float(r[c_lat])
                        except ValueError:
                            continue
                        if not protocol and c_pr is not None and len(r) > c_pr:
                            protocol = r[c_pr]
                        k = (sp, org)
                        dd = inds.get(k)
                        if dd is None:
                            dd = inds[k] = {}
                        day = ts[:10]
                        cur = dd.get(day)
                        if cur is None or ts < cur[0]:
                            dd[day] = (ts, lon, lat)
    finally:
        if os.path.exists(dest):
            os.remove(dest)
    text = " ".join([meta["title"], protocol or ""])
    tag = obis.guess_tag(text)
    if tag == "other":
        tag = obis.guess_tag(text + " " + re.sub(r"<[^>]+>", " ", meta.get("description") or ""))
    taxa = obis.reduce_individuals(inds, tag)
    doi = meta.get("doi")
    cit = (meta.get("citation") or {}).get("text") or meta["title"]
    cit = re.sub(r"\s*accessed via GBIF\.org on \d{4}-\d{2}-\d{2}\.?", "", cit).strip()
    part = {
        "source": "GBIF", "doi": doi, "url": ("https://doi.org/" + doi) if doi else ("https://www.gbif.org/dataset/" + key),
        "title": meta["title"], "citation": cit, "licence": lic, "rights": meta.get("license"),
        "rows_read": rows, "taxa": taxa,
    }
    n = sum(len(e["cands"]) for e in taxa.values())
    if n:
        save(os.path.join(PARTS, "gbif-%s.json" % key), part, compact=True)
    summ = {tx: [e["seen"], e["moving"], (e["cands"][0]["maxKm"] if e["cands"] else 0)] for tx, e in taxa.items()}
    return {"status": "done" if n else "empty", "title": meta["title"], "licence": lic, "url": part["url"],
            "rows_read": rows, "taxa": summ,
            "why": None if n else "no individual moved more than 50 km, or no organismID on the records"}


def main():
    keys = [l.split("#")[0].strip() for l in open(os.path.join(HERE, "gbif-datasets.txt"))]
    keys = [k for k in keys if k]
    only = sys.argv[1:]
    log = load(LOG, {})
    for key in keys:
        if only and key not in only:
            continue
        if not only and log.get(key, {}).get("status") in ("done", "empty", "rejected"):
            continue
        try:
            res = process(key)
        except Exception as e:
            res = {"status": "error", "why": repr(e), "title": key}
        log = load(LOG, {})
        log[key] = res
        save(LOG, log)
        print(res["status"], key[:8], res.get("title", "")[:60], res.get("taxa") or res.get("why"), flush=True)


if __name__ == "__main__":
    main()
