#!/usr/bin/env python3
"""Tracking data releases of the U.S. Geological Survey on ScienceBase (sciencebase.gov),
chiefly the Alaska Science Center "Tracking Data for ..." series: one CSV of locations
per species, each row an Argos or GPS fix with the animal's id, a plausibility flag set
by the publisher (Douglas Argos Filter) and whether the animal was alive.

The releases to read are named in usgs-items.txt (ScienceBase item id, then optionally
tag=<type> to rule the tag type by hand, prefix=<text> to put before bare animal numbers
and species=Genus_species where neither the table nor the title names the species,
then a '#' comment; the options come before the '#').
An item is used only if its own record states the licence: the Alaska Science Center
releases say "Creative Commons Zero v1.0 (CC0-1.0) Universal public domain dedication".
An item with no such statement is rejected and logged, whoever published it.

Only tables of observed fixes are read. Tables of modelled positions (light-level
geolocator estimates given as a median with credible limits, state-space or
random-walk model output) are not: see SKIP_FILE.

Usage:
  python3 08_process_usgs.py            # every item in usgs-items.txt not yet done
  python3 08_process_usgs.py <id> ...   # named items again
"""
import csv
import importlib
import io
import os
import re
import sys
import zipfile

from common import CACHE, HERE, PARTS, RAW, download, get_json, load, save
import stream

obis = importlib.import_module("04_process_obis")

LOG = os.path.join(CACHE, "usgs-log.json")
API = "https://www.sciencebase.gov/catalog/"
MAX_FILE = 80 * 1024 * 1024       # a larger location table is read up to this many bytes
MAX_ZIP = 150 * 1024 * 1024

# Files that are not tables of observed fixes.
SKIP_FILE = re.compile(
    r"decodedSensor|deploymentAttributes|deployments|rawBearings|rawData|lightLevel|geolocator|"
    r"refinedStationary|estimatedLocations|helicopter|bandingRecords|BirdId|Status\.csv|metadata|"
    r"accelerom|centroid|SSM|CTCRW|summary", re.I)
COLS = {
    "id": ("animal_id", "animalid", "animal", "bear", "bear_id", "bearid", "deployid", "ptt", "ptt_id", "individual-local-identifier", "tag-local-identifier", "bird_id", "birdid", "id"),
    "sp": ("animal_species", "individual-taxon-canonical-name", "species"),
    "ts": ("location_timestamp_utc", "location_timestamp_ak", "timestamp_utc", "datetime_utc", "date_time", "datetime", "timestamp", "date", "gmt_datetime", "location_date_utc", "fix_date_utc"),
    "lat": ("latitude", "location_lat", "location-lat", "lat"),
    "lon": ("longitude", "location_long", "location_lon", "location-long", "lon", "long"),
    "flag": ("location_daf_filter", "location_speed_filter"),      # 1 = implausible (publisher's filter)
    "status": ("tracking_status",),
    "lc": ("location_class", "argos:lc", "location_quality", "locationquality", "lc", "quality"),
    "time": ("time",),                                              # time of day, where the date stands alone
    "type": ("type",),                                              # "GPS" or "Argos" on each row
    "visible": ("visible",),
    "sensor": ("sensor-type",),
}
MONTHS = {m: i + 1 for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"))}


def norm_ts(s):
    """'2006/06/10 19:05:32', '9/11/2010 22:00', '2002-04-25 08:03:10', '2014-04-10T01:00:00Z'
    -> 'YYYY-MM-DD HH:MM:SS' (time part as far as given), or None."""
    s = (s or "").strip().replace("T", " ").rstrip("Z")
    if not s:
        return None
    d, _, t = s.partition(" ")
    m = re.match(r"^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$", d)
    if m:
        y, mo, da = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", d)       # US order: month/day/year
        if m:
            mo, da, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        else:
            m = re.match(r"^(\d{1,2})-([A-Za-z]{3})-(\d{4})$", d)
            if not m or m.group(2).lower() not in MONTHS:
                return None
            da, mo, y = int(m.group(1)), MONTHS[m.group(2).lower()], int(m.group(3))
    if not (1900 < y < 2100 and 1 <= mo <= 12 and 1 <= da <= 31):
        return None
    tm = re.match(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?", t.strip())
    hh, mm, ss = (int(tm.group(1)), int(tm.group(2)), int(tm.group(3) or 0)) if tm else (0, 0, 0)
    return "%04d-%02d-%02d %02d:%02d:%02d" % (y, mo, da, hh, mm, ss)


def licence_of(item):
    r = item.get("rights") or ""
    if "CC0" in r or "Creative Commons Zero" in r:
        return "CC0"
    return None


def sci_from_title(title):
    m = re.search(r"\(([A-Z][a-z]+ [a-z]+)(?: [a-z]+)?\)", title or "")
    return m.group(1) if m else None


class Table:
    """Collects first-fix-of-the-day per (species, animal) from rows of one location table."""

    def __init__(self, default_sp, file_tag, id_prefix=""):
        self.default_sp, self.file_tag, self.id_prefix = default_sp, file_tag, id_prefix
        self.c = None
        self.rows = self.kept = 0

    def header(self, row):
        low = [re.sub(r"\s+", "_", (x or "").strip().lower().lstrip("﻿")) for x in row]
        c = {}
        for k, names in COLS.items():
            c[k] = next((low.index(n) for n in names if n in low), None)
        if c["id"] is None or c["ts"] is None or c["lat"] is None or c["lon"] is None:
            return False
        self.c = c
        self.width = max(v for v in c.values() if v is not None)
        return True

    def add(self, r, inds, classes):
        c = self.c
        self.rows += 1
        if len(r) <= max(c["id"], c["ts"], c["lat"], c["lon"]):
            return
        g = lambda k: (r[c[k]].strip() if c[k] is not None and len(r) > c[k] else "")
        if g("flag") not in ("", "0"):
            return                                   # the publisher's filter marked the fix implausible
        if g("status") and g("status").lower() != "alive":
            return                                   # shed tag or dead animal
        if g("visible").lower() == "false":
            return
        lc = g("lc").strip('"')
        if lc == "Z":
            return
        if g("sensor") and "accel" in g("sensor"):
            return
        org, ts = g("id"), norm_ts((g("ts") + " " + g("time")).strip())
        sp = g("sp") or self.default_sp
        if not org or not ts or not sp:
            return
        try:
            lon, lat = float(g("lon")), float(g("lat"))
        except ValueError:
            return
        self.kept += 1
        k = (sp, self.id_prefix + org)
        d = inds.get(k)
        if d is None:
            d = inds[k] = {}
            classes[k] = [0, 0]
        classes[k][0 if (lc == "G" or g("type").lower() == "gps" or self.file_tag == "gps") else 1] += 1
        day = ts[:10]
        cur = d.get(day)
        if cur is None or ts < cur[0]:
            d[day] = (ts, lon, lat)


def file_tag(name, title):
    n = name.lower()
    if "vhf" in n or "vhf" in title.lower():
        return "radio"
    if re.search(r"_gps_|gps_|gpslocations(?!.*argos)", n) and "argosgps_diag" not in n and "argos" not in n.replace("argosgps_gps", ""):
        return "gps"
    if "argosgps_gps" in n:
        return "gps"
    return "argos"


def read_item(item, top, log_files, id_prefix="", species=None):
    """Read every location table attached to one ScienceBase item. Returns (inds, tags)."""
    inds, classes = {}, {}
    default_sp = species or sci_from_title(item["title"]) or sci_from_title(top["title"])
    files = [f for f in (item.get("files") or []) if not SKIP_FILE.search(f["name"])]
    csvs = [f for f in files if f["name"].lower().endswith(".csv")]
    zips = [f for f in files if f["name"].lower().endswith(".zip") and "[ALL]" not in f["name"]] if not csvs else []
    for f in csvs:
        tb = Table(default_sp, file_tag(f["name"], item["title"]), id_prefix)
        st = {}
        first = True
        for r in stream.rows(f["url"], cap=MAX_FILE, state=st):
            if first:
                first = False
                if not tb.header(r):
                    break
                continue
            tb.add(r, inds, classes)
        log_files.append({"name": f["name"], "bytes": f.get("size"), "rows": tb.rows, "kept": tb.kept,
                          "truncated": bool(st.get("truncated")), "error": st.get("error") or st.get("incomplete"),
                          "read": tb.c is not None})
    for f in zips:
        if (f.get("size") or 0) > MAX_ZIP:
            log_files.append({"name": f["name"], "bytes": f.get("size"), "read": False, "error": "archive too large"})
            continue
        dest = os.path.join(RAW, "usgs-%s.zip" % item["id"])
        try:
            download(f["url"], dest, timeout=1800)
            with zipfile.ZipFile(dest) as zf:
                for n in zf.namelist():
                    if not n.lower().endswith(".csv") or SKIP_FILE.search(os.path.basename(n)):
                        continue
                    tb = Table(default_sp, file_tag(os.path.basename(n), item["title"]))
                    with zf.open(n) as raw:
                        rd = csv.reader(io.TextIOWrapper(raw, encoding="utf-8", errors="replace", newline=""))
                        first = True
                        for r in rd:
                            if first:
                                first = False
                                if not tb.header(r):
                                    break
                                continue
                            tb.add(r, inds, classes)
                    log_files.append({"name": f["name"] + ":" + n, "rows": tb.rows, "kept": tb.kept, "read": tb.c is not None})
        finally:
            if os.path.exists(dest):
                os.remove(dest)
    tags = {}
    for k, (g, a) in classes.items():
        ft = "gps" if g > a else "argos"
        tags[k] = ft
    return inds, tags


def clean_citation(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s or "")).strip()


def leaves(item, top, depth=0):
    """Yield (item, top) for the item and its children that hold location tables; 'Raw Data'
    children are skipped (the processed tables hold the same fixes with the publisher's flags)."""
    if any(f["name"].lower().endswith((".csv", ".zip")) and not SKIP_FILE.search(f["name"]) for f in (item.get("files") or [])):
        yield item
    if item.get("hasChildren") and depth < 2:
        d = get_json(API + "items?parentId=%s&format=json&max=100&fields=title,hasChildren" % item["id"])
        for k in d.get("items", []):
            if "Raw Data" in k["title"] or "Light-Level" in k["title"]:
                continue
            for x in leaves(get_json(API + "item/%s?format=json" % k["id"]), top, depth + 1):
                yield x


def doi_of(item):
    for x in item.get("identifiers") or []:
        if x.get("type") == "DOI" and x.get("key"):
            return x["key"].replace("doi:", "").strip()
    m = re.search(r"https?://doi\.org/(10\.5066/[A-Za-z0-9]+)", item.get("citation") or "")
    return m.group(1) if m else None


def process(top_id, force_tag=None, id_prefix="", species=None):
    top = get_json(API + "item/%s?format=json" % top_id)
    out = {}
    if not licence_of(top):
        out[top_id] = {"status": "rejected", "title": top["title"], "url": "https://www.sciencebase.gov/catalog/item/" + top_id,
                       "why": "no licence statement on the record (rights: %r)" % ((top.get("rights") or "")[:120],)}
        return out
    for item in leaves(top, top):
        lic = licence_of(item) or (licence_of(top) if not (item.get("rights") or "").strip() else None)
        doi = doi_of(item) or doi_of(top)
        cit = clean_citation(item.get("citation") or top.get("citation"))
        title = top["title"] if item["title"].startswith("Child Item") else item["title"]
        url = ("https://doi.org/" + doi) if doi else ("https://www.sciencebase.gov/catalog/item/" + item["id"])
        if not lic or not cit:
            out[item["id"]] = {"status": "rejected", "title": item["title"], "url": url, "why": "no licence statement or no citation on the record"}
            continue
        files = []
        try:
            inds, tags = read_item(item, top, files, id_prefix, species)
        except Exception as e:
            out[item["id"]] = {"status": "error", "title": item["title"], "url": url, "why": repr(e)}
            continue
        if force_tag:
            tags = {k: force_tag for k in tags}
        taxa = obis.reduce_individuals(inds, "argos", tags)
        part = {"source": "USGS ScienceBase", "doi": doi, "url": url, "title": title, "citation": cit, "licence": lic,
                "rights": (item.get("rights") or top.get("rights") or "")[:160], "files": files, "taxa": taxa}
        n = sum(len(e["cands"]) for e in taxa.values())
        if n:
            save(os.path.join(PARTS, "usgs-%s.json" % item["id"]), part, compact=True)
        summ = {tx: [e["seen"], e["moving"], (e["cands"][0]["maxKm"] if e["cands"] else 0)] for tx, e in taxa.items()}
        unread = [f["name"] for f in files if not f.get("read")]
        out[item["id"]] = {"status": "done" if n else "empty", "title": title, "licence": lic, "url": url, "files": files, "taxa": summ,
                           "why": None if n else ("no table with animal, time and position columns: %s" % ", ".join(unread)[:200] if unread and not inds
                                                  else "no individual moved more than 50 km")}
    if not out:
        out[top_id] = {"status": "empty", "title": top["title"], "url": "https://www.sciencebase.gov/catalog/item/" + top_id,
                       "why": "no table of observed fixes attached (modelled positions, raw light levels or summaries only)"}
    return out


def main():
    todo = []
    for l in open(os.path.join(HERE, "usgs-items.txt")):
        l = l.split("#")[0].split()
        if l:
            todo.append((l[0], next((x[4:] for x in l[1:] if x.startswith("tag=")), None),
                         next((x[7:] for x in l[1:] if x.startswith("prefix=")), ""),
                         next((x[8:].replace("_", " ") for x in l[1:] if x.startswith("species=")), None)))
    only = sys.argv[1:]
    log = load(LOG, {})
    for top_id, tag, prefix, species in todo:
        if only and top_id not in only:
            continue
        if not only and any(v.get("top") == top_id and v.get("status") in ("done", "empty", "rejected") for v in log.values()):
            continue
        try:
            res = process(top_id, tag, prefix, species)
        except Exception as e:
            res = {top_id: {"status": "error", "why": repr(e), "title": top_id}}
        log = load(LOG, {})
        for k, v in res.items():
            v["top"] = top_id
            log[k] = v
            print(v["status"], k, v.get("title", "")[:70], v.get("taxa") or v.get("why"), flush=True)
        save(LOG, log)


if __name__ == "__main__":
    main()
