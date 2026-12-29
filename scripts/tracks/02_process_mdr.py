#!/usr/bin/env python3
"""Read Movebank Data Repository packages and reduce each to a small "part" file:
for every taxon in the package, the best few individuals, thinned per the contract.

CSV files are streamed through curl and never stored. Large files are read up to
a byte cap (a sample of individuals; every kept point is still a real fix).

Usage:
  python3 02_process_mdr.py                 # all packages not yet processed
  python3 02_process_mdr.py --doi 10.5441/001/1.xxxx [--doi ...]
  python3 02_process_mdr.py --max-mb 150    # skip packages needing more than this
"""
import argparse
import concurrent.futures as cf
import os
import re
import sys
import threading
import time

import common
from common import CACHE, PARTS, clean_track, lat_range, load, save, taxon, usable
from stream import rows

PKG = os.path.join(CACHE, "mdr-packages.json")
LOG = os.path.join(CACHE, "mdr-log.json")

FILE_CAP = 110 * 1024 * 1024      # bytes read per file (compressed bytes for zips)
PKG_CAP = 220 * 1024 * 1024       # bytes read per package
KEEP = 10                         # candidates kept per taxon per package

SKIP_NAME = re.compile(
    r"reference-data|readme|acc[-_. ]|[-_]acc\b|accel|accessory|barom|[-_]bar\d|magnet|[-_]mag\d|light-level|"
    r"geolocator-raw|twilight|orientation|video|picture|script|wingbeat|-gyro|activity|temperature|"
    r"heart|ecg|-env\b|annotat|proximity|argos-diagnostic", re.I)
SENSOR_TAG = {
    "gps": "gps", "argos-doppler-shift": "argos", "solar-geolocator": "geolocator",
    "radio-transmitter": "radio", "acoustic-telemetry": "acoustic",
    "sigfox-geolocation": "other", "atlas-geolocation": "other", "geolocation-api": "other",
    "tdoa": "other",
}
SKIP_SENSOR = {"bird-ring", "natural-mark", "accessory-measurements", "acceleration", "solar-geolocator-raw",
               "solar-geolocator-twilight", "barometer", "magnetometer", "orientation", "gyroscope",
               "heart-rate", "derived", "proximity", "tdr", "time-depth-recorder"}
# domestic or experimental animals: not migrations
SKIP_TAXA = {"Columba livia", "Felis catus", "Bos taurus", "Canis lupus familiaris", "Canis familiaris",
             "Ovis aries", "Capra hircus", "Equus caballus", "Homo sapiens", "Bos indicus", "Equus asinus",
             "Gallus gallus", "Anser anser domesticus", "Capra aegagrus hircus", "Bos grunniens"}

LICENCE = {
    "CC0 1.0 Universal": "CC0",
    "Attribution 4.0 International": "CC BY 4.0",
    "Attribution-NonCommercial 4.0 International": "CC BY-NC 4.0",
}

# Packages whose positions are model output, not fixes: never read.
MODELLED = {
    "10.5441/001/1.hm5nk220": "readme: the tracks were resampled to one hour and the Argos data smoothed with a state-space model (R package crawl) to hourly position estimates",
}

lock = threading.Lock()


def norm(h):
    return re.sub(r"[._ ]+", "-", h.strip().strip('"').lower())


def location_files(pkg):
    out = []
    for f in pkg.get("files") or []:
        n = f["name"].lower()
        if not (n.endswith(".csv") or n.endswith(".zip") or n.endswith(".csv.gz")):
            continue
        if SKIP_NAME.search(n):
            continue
        out.append(f)
    # small files first; "gps"/"argos" named files ahead of unnamed ones of equal rank
    out.sort(key=lambda f: f["size"])
    return out


def planned_bytes(pkg):
    tot = 0
    for f in location_files(pkg):
        tot += min(f["size"], FILE_CAP)
    return min(tot, PKG_CAP)


def process(pkg, file_cap=FILE_CAP, pkg_cap=PKG_CAP):
    doi = pkg["doi"]
    files = location_files(pkg)
    inds = {}       # (taxon, ind) -> {day: (ts, lon, lat)}
    sensors = {}    # (taxon, ind) -> {sensor: n}
    read = []
    failed = []     # transfers that broke off before a single row
    used = 0
    default_taxon = pkg["taxa"][0] if len(pkg["taxa"]) == 1 else None
    for f in files:
        if used >= pkg_cap:
            read.append({"name": f["name"], "skipped": "package cap"})
            continue
        st = {}
        is_zip = "gz" if f["name"].lower().endswith(".gz") else f["name"].lower().endswith(".zip")
        cap = min(file_cap, pkg_cap - used)
        it = rows(f["url"], is_zip=is_zip, cap=cap, state=st)
        n = kept = 0
        try:
            try:
                head = next(it)
            except StopIteration:
                read.append({"name": f["name"], "skipped": "empty or unreadable",
                             "error": st.get("error") or st.get("incomplete")})
                if st.get("incomplete"):
                    failed.append(f["name"])
                continue
            if len(head) == 1 and ";" in head[0]:
                read.append({"name": f["name"], "skipped": "not comma separated"})
                continue
            h = {norm(c): i for i, c in enumerate(head)}
            ci = {k: h.get(k) for k in ("timestamp", "location-long", "location-lat", "visible",
                                        "manually-marked-outlier", "algorithm-marked-outlier",
                                        "import-marked-outlier", "manually-marked-valid", "sensor-type",
                                        "individual-taxon-canonical-name", "individual-local-identifier",
                                        "tag-local-identifier", "argos:lc")}
            if ci["timestamp"] is None or ci["location-long"] is None or ci["location-lat"] is None:
                read.append({"name": f["name"], "skipped": "no location columns"})
                continue
            c_ts, c_lon, c_lat = ci["timestamp"], ci["location-long"], ci["location-lat"]
            c_vis, c_mo, c_ao, c_io, c_mv = (ci["visible"], ci["manually-marked-outlier"],
                                             ci["algorithm-marked-outlier"], ci["import-marked-outlier"],
                                             ci["manually-marked-valid"])
            c_sen, c_tax, c_lc = ci["sensor-type"], ci["individual-taxon-canonical-name"], ci["argos:lc"]
            c_ind = ci["individual-local-identifier"]
            if c_ind is None:
                c_ind = ci["tag-local-identifier"]
            if c_ind is None:
                read.append({"name": f["name"], "skipped": "no individual column"})
                continue
            width = max(x for x in (c_ts, c_lon, c_lat, c_ind) if x is not None)
            for r in it:
                n += 1
                if len(r) <= width:
                    continue
                lo, la = r[c_lon], r[c_lat]
                if not lo or not la:
                    continue
                if c_vis is not None and r[c_vis].lower() == "false":
                    continue
                valid = c_mv is not None and len(r) > c_mv and r[c_mv].lower() == "true"
                if not valid:
                    if c_mo is not None and len(r) > c_mo and r[c_mo].lower() == "true":
                        continue
                    if c_ao is not None and len(r) > c_ao and r[c_ao].lower() == "true":
                        continue
                    if c_io is not None and len(r) > c_io and r[c_io].lower() == "true":
                        continue
                sen = r[c_sen].strip().lower() if c_sen is not None and len(r) > c_sen else ""
                if sen in SKIP_SENSOR:
                    continue
                if c_lc is not None and len(r) > c_lc and r[c_lc].strip().upper() == "Z":
                    continue
                ts = r[c_ts]
                if len(ts) < 10 or ts[4] != "-":
                    continue
                try:
                    lon, lat = float(lo), float(la)
                except ValueError:
                    continue
                tx = (r[c_tax].strip() if c_tax is not None and len(r) > c_tax else "") or default_taxon or ""
                key = (tx, r[c_ind].strip())
                d = inds.get(key)
                if d is None:
                    d = inds[key] = {}
                    sensors[key] = {}
                day = ts[:10]
                cur = d.get(day)
                if cur is None or ts < cur[0]:
                    d[day] = (ts, lon, lat)
                s = sensors[key]
                s[sen] = s.get(sen, 0) + 1
                kept += 1
        finally:
            it.close()
        used += st.get("bytes", 0)
        read.append({"name": f["name"], "bytes": st.get("bytes", 0), "of": f["size"], "rows": n, "kept": kept,
                     "truncated": bool(st.get("truncated")), "error": st.get("error") or st.get("incomplete")})

    taxa = {}
    for (tx, ind), d in inds.items():
        if not tx or tx in SKIP_TAXA:
            continue
        t = taxon(tx)
        if not t or not t.get("sci"):
            continue
        is_bird = t["group"] == "birds"
        sens = sensors[(tx, ind)]
        top = max(sens.items(), key=lambda kv: kv[1])[0] if sens else ""
        tag = SENSOR_TAG.get(top)
        if tag is None:
            # fall back on the package's declared sensors
            ps = " ".join(pkg.get("sensors") or []).lower()
            tag = ("gps" if "gps" in ps else "argos" if "argos" in ps else
                   "geolocator" if "geolocator" in ps else "radio" if "radio" in ps else "other")
        pts = clean_track(list(d.values()), is_bird)
        e = taxa.setdefault(tx, {"seen": 0, "moving": 0, "cands": []})
        e["seen"] += 1
        # the build's cleaning, on a copy, to rank and to gate (range rule only if already cached)
        st = usable(pts, tag, lat_range(t["sci"], fetch=False) if tag == "geolocator" else None)
        if st is None:
            continue
        e["moving"] += 1
        e["cands"].append({"id": ind, "tag": tag, "pts": pts, "maxKm": round(st["maxKm"], 1),
                           "span": st["span"], "score": round(st["score"], 1)})
    for tx, e in taxa.items():
        e["cands"].sort(key=lambda c: -c["score"])
        e["cands"] = e["cands"][:KEEP]
    if failed and not any(e["cands"] for e in taxa.values()):
        raise RuntimeError("transfer failed: " + "; ".join(failed)[:200])
    part = {
        "source": pkg.get("source", "Movebank Data Repository"),
        "doi": doi,
        "url": "https://doi.org/" + doi,
        "title": pkg["title"],
        "citation": pkg["citation"],
        "licence": pkg.get("licence") or LICENCE.get(pkg["rights"]),
        "rights": pkg["rights"],
        "files": read,
        "taxa": taxa,
    }
    return part


def work(item):
    """Runs in a worker process."""
    mb, p, file_cap, pkg_cap = item
    common.TAXA_READONLY = True
    common.NEW_TAXA.clear()
    t0 = time.time()
    try:
        part = process(p, file_cap, pkg_cap)
    except Exception as e:
        return p, None, repr(e), time.time() - t0, dict(common.NEW_TAXA)
    return p, part, None, time.time() - t0, dict(common.NEW_TAXA)


def part_path(doi):
    return os.path.join(PARTS, "mdr-" + re.sub(r"[^a-z0-9]+", "-", doi.lower()) + ".json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--doi", action="append")
    ap.add_argument("--max-mb", type=float, default=1e9)
    ap.add_argument("--min-mb", type=float, default=0)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--redo", action="store_true")
    ap.add_argument("--file-cap-mb", type=float, default=FILE_CAP / 1048576.0)
    ap.add_argument("--pkg-cap-mb", type=float, default=PKG_CAP / 1048576.0)
    ap.add_argument("--doi-file", help="file with one DOI per line")
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    if a.doi_file:
        a.doi = (a.doi or []) + [l.strip() for l in open(a.doi_file) if l.strip()]
    pkgs = load(PKG, [])
    log = load(LOG, {})
    todo = []
    for p in pkgs:
        if not p.get("doi") or not p.get("files"):
            continue
        if a.doi and p["doi"] not in a.doi:
            continue
        if p["doi"] in MODELLED:
            log[p["doi"]] = {"status": "modelled", "why": MODELLED[p["doi"]], "title": p["title"]}
            continue
        if not LICENCE.get(p["rights"]):
            log[p["doi"]] = {"status": "rejected", "why": "licence: %r" % p["rights"], "title": p["title"]}
            continue
        if not a.redo and not a.doi and log.get(p["doi"], {}).get("status") in ("done", "empty"):
            continue
        mb = planned_bytes(p) / 1048576.0
        if not a.doi and not (a.min_mb <= mb <= a.max_mb):
            continue
        if not location_files(p):
            log[p["doi"]] = {"status": "empty", "why": "no location csv", "title": p["title"]}
            continue
        todo.append((mb, p, int(a.file_cap_mb * 1048576), int(a.pkg_cap_mb * 1048576)))
    todo.sort(key=lambda x: x[0])
    if a.limit:
        todo = todo[:a.limit]
    print("to process: %d packages, about %.0f MB to read" % (len(todo), sum(t[0] for t in todo)), flush=True)

    with cf.ProcessPoolExecutor(a.workers) as ex:
        futs = [ex.submit(work, item) for item in todo]
        for fut in cf.as_completed(futs):
            p, part, err, dt, new_taxa = fut.result()
            common.taxa_merge(new_taxa)
            with lock:
                log = load(LOG, {})     # another run may have written meanwhile
                if err:
                    log[p["doi"]] = {"status": "error", "why": err, "title": p["title"]}
                    print("ERR  %s %s %s" % (p["doi"], p["title"][:60], err), flush=True)
                else:
                    n = sum(len(e["cands"]) for e in part["taxa"].values())
                    if n:
                        save(part_path(p["doi"]), part, compact=True)
                    elif os.path.exists(part_path(p["doi"])):
                        os.remove(part_path(p["doi"]))
                    summ = {tx: [e["seen"], e["moving"], (e["cands"][0]["maxKm"] if e["cands"] else 0)]
                            for tx, e in part["taxa"].items()}
                    log[p["doi"]] = {
                        "status": "done" if n else "empty", "title": p["title"], "licence": part["licence"],
                        "files": part["files"], "taxa": summ,
                        "why": None if n else "no individual moved more than 50 km (or no usable fixes)",
                    }
                    print("%-5s %s %.0fs %s %s" % ("ok" if n else "none", p["doi"], dt, p["title"][:50], summ), flush=True)
                save(LOG, log)
    save(LOG, log)


if __name__ == "__main__":
    main()
