#!/usr/bin/env python3
"""Marine tracking datasets from OBIS (api.obis.org v3): OBIS-SEAMAP, the US Animal
Telemetry Network, OTN, Australian Antarctic and IMOS datasets and others whose
occurrence records carry an organismID. Reduces each dataset to a part file.

Usage:
  python3 04_process_obis.py            # every candidate in cache/obis-datasets.json not yet done
  python3 04_process_obis.py <id> ...   # named datasets
"""
import os
import re
import sys
import urllib.parse

from common import CACHE, PARTS, clean_track, lat_range, get_json, load, save, taxon, usable

LIST = os.path.join(CACHE, "obis-datasets.json")
LOG = os.path.join(CACHE, "obis-log.json")
MAX_RECORDS = 100000      # per dataset; OBIS pages in id order, which is random with respect to
                          # animal and time, so a capped read is an even sample of the dataset
MAX_PER_SPECIES = 30      # single-deployment datasets (Animal Telemetry Network) read per species
KEEP = 10
FIELDS = "id,species,organismID,eventDate,decimalLongitude,decimalLatitude,occurrenceStatus"

# Datasets that identify the animal somewhere other than organismID.
SPECIAL = {
    # SCAR Retrospective Analysis of Antarctic Tracking Data, standardised (not the
    # state-space-filtered) version: occurrenceID is "<individual_id>:deployment:<n>" and
    # samplingProtocol names the device ("device type= PTT|GPS|GLS"). Read whole.
    "48cb8624-a221-47ed-9a6d-b99b0bb394e0": {
        "id_field": "occurrenceID", "id_split": ":", "max_records": 3000000, "device_field": "samplingProtocol",
    },
}
DEVICE = {"gps": "gps", "ptt": "argos", "gls": "geolocator"}


def guess_tag(text):
    t = " " + (text or "").lower() + " "
    if "geolocat" in t or re.search(r"\bgls\b", t) or "light-level" in t or "light level" in t:
        return "geolocator"
    if "acoustic" in t:
        return "acoustic"
    if re.search(r"\bgps\b", t) or "fastloc" in t:
        return "gps"
    if "argos" in t or "satellite" in t or re.search(r"\bptts?\b", t) or "platform terminal" in t:
        return "argos"
    if "radio" in t or re.search(r"\bvhf\b", t):
        return "radio"
    return "other"


def norm_ts(s):
    if not s:
        return None
    s = s.split("/")[0].strip()
    if len(s) < 10 or s[4] != "-" or s[7] != "-":
        return None
    return s[:19].replace("T", " ")


def reduce_individuals(inds, tag, tags=None):
    """inds: {(species, organism): {day: (ts, lon, lat)}} -> taxa dict of candidates.
    tags: optional {(species, organism): tag} overriding the dataset-wide tag."""
    taxa = {}
    dataset_tag = tag
    for (sp, org), d in inds.items():
        tag = (tags or {}).get((sp, org)) or dataset_tag
        t = taxon(sp)
        if not t or not t.get("sci"):
            continue
        pts = clean_track(list(d.values()), t["group"] == "birds")
        e = taxa.setdefault(sp, {"seen": 0, "moving": 0, "cands": []})
        e["seen"] += 1
        # the build's cleaning, on a copy, to rank and to gate (range rule only if already cached)
        st = usable(pts, tag, lat_range(t["sci"], fetch=False) if tag == "geolocator" else None)
        if st is None:
            continue
        e["moving"] += 1
        e["cands"].append({"id": org, "tag": tag, "pts": pts, "maxKm": round(st["maxKm"], 1),
                           "span": st["span"], "score": round(st["score"], 1)})
    for e in taxa.values():
        e["cands"].sort(key=lambda c: -c["score"])
        e["cands"] = e["cands"][:KEEP]
    return taxa


def process(ds, species=None):
    """Read one dataset; with species (a scientific name) only that species' records."""
    inds = {}
    tags = {}
    after = None
    n = 0
    spec = SPECIAL.get(ds["id"], {})
    id_field = spec.get("id_field", "organismID")
    fields = FIELDS + ("," + id_field if id_field not in FIELDS else "")
    if spec.get("device_field"):
        fields += "," + spec["device_field"]
    while n < spec.get("max_records", MAX_RECORDS):
        url = "https://api.obis.org/v3/occurrence?datasetid=%s&size=10000&fields=%s" % (ds["id"], fields)
        if species:
            url += "&scientificname=" + urllib.parse.quote(species)
        if after:
            url += "&after=" + after
        d = get_json(url, timeout=300)
        rs = d.get("results", [])
        if not rs:
            break
        for r in rs:
            org = r.get(id_field)
            if org and spec.get("id_split"):
                org = str(org).split(spec["id_split"])[0].strip()
            sp = r.get("species")
            ts = norm_ts(r.get("eventDate"))
            lon, lat = r.get("decimalLongitude"), r.get("decimalLatitude")
            if not org or not sp or not ts or lon is None or lat is None:
                continue
            if (r.get("occurrenceStatus") or "").lower() == "absent":
                continue
            key = (sp, str(org))
            dd = inds.get(key)
            if dd is None:
                dd = inds[key] = {}
                if spec.get("device_field"):
                    m = re.search(r"device type=\s*(\w+)", r.get(spec["device_field"]) or "")
                    if m:
                        tags[key] = DEVICE.get(m.group(1).lower(), "other")
            day = ts[:10]
            cur = dd.get(day)
            if cur is None or ts < cur[0]:
                dd[day] = (ts, float(lon), float(lat))
        n += len(rs)
        after = rs[-1]["id"]
        if len(rs) < 10000:
            break
    tag = guess_tag(ds["title"])
    if tag == "other":
        tag = guess_tag((ds.get("title") or "") + " " + (ds.get("abstract") or "") + " " + (ds.get("node") or ""))
    taxa = reduce_individuals(inds, tag, tags)
    doi = ds.get("doi") if (ds.get("doi") or "").startswith("http") else None
    cit = re.sub(r"\s+", " ", ds.get("citation") or "").strip()
    cit = re.sub(r"\s*accessed via.*$", "", cit, flags=re.I)
    url = doi or ("https://obis.org/dataset/" + ds["id"])
    if doi and doi not in cit:
        cit = cit.rstrip(".") + ". " + doi
    return {
        "source": "OBIS", "doi": doi, "url": url, "title": ds["title"], "citation": cit or ds["title"],
        "licence": ds["licence"], "rights": ds.get("rights"), "records_read": n, "taxa": taxa,
    }


def main():
    lst = load(LIST, [])
    log = load(LOG, {})
    only = sys.argv[1:]
    # --species "A b,C d": read only these species of the one dataset named, and replace
    # them in its existing part (used to read part of a very large dataset again)
    species = []
    if "--species" in only:
        i = only.index("--species")
        species = [x.strip() for x in only[i + 1].split(",") if x.strip()]
        only = only[:i] + only[i + 2:]
    todo = [d for d in lst if (d.get("organism") or d["id"] in SPECIAL) and d.get("licence")]
    if only:
        todo = [d for d in lst if d["id"] in only]
    if not only:
        # where one species has hundreds of one-animal datasets, read the largest ones only
        by_sp = {}
        for d in todo:
            sp = ((d.get("sample") or [{}])[0] or {}).get("species") or d["id"]
            by_sp.setdefault(sp, []).append(d)
        todo = []
        for sp, ds in by_sp.items():
            ds.sort(key=lambda d: -(d.get("records") or 0))
            for d in ds[MAX_PER_SPECIES:]:
                if d["id"] not in log:
                    log[d["id"]] = {"status": "skipped", "title": d["title"],
                                    "why": "one of more than %d single-deployment datasets for %s; the largest were read" % (MAX_PER_SPECIES, sp)}
            todo += ds[:MAX_PER_SPECIES]
    todo.sort(key=lambda d: d.get("records") or 0)
    print("datasets:", len(todo), flush=True)
    for ds in todo:
        if not only and log.get(ds["id"], {}).get("status") in ("done", "empty"):
            continue
        try:
            if species:
                part = load(os.path.join(PARTS, "obis-%s.json" % ds["id"]))
                for sp in species:
                    sub = process(ds, sp)
                    part["taxa"].pop(sp, None)
                    part["taxa"].update(sub["taxa"])
                    print("  ", sp, sub["records_read"], {tx: len(e["cands"]) for tx, e in sub["taxa"].items()}, flush=True)
            else:
                part = process(ds)
        except Exception as e:
            log[ds["id"]] = {"status": "error", "why": repr(e), "title": ds["title"]}
            print("ERR", ds["id"], ds["title"][:60], e, flush=True)
            save(LOG, log)
            continue
        n = sum(len(e["cands"]) for e in part["taxa"].values())
        log = load(LOG, {})    # another run may have written meanwhile
        if n:
            save(os.path.join(PARTS, "obis-%s.json" % ds["id"]), part, compact=True)
        summ = {tx: [e["seen"], e["moving"], (e["cands"][0]["maxKm"] if e["cands"] else 0)] for tx, e in part["taxa"].items()}
        log[ds["id"]] = {"status": "done" if n else "empty", "title": ds["title"], "licence": ds["licence"],
                         "url": part["url"], "records_read": part["records_read"], "taxa": summ}
        print("ok  " if n else "none", ds["id"][:8], ds["title"][:60], summ, flush=True)
        save(LOG, log)


if __name__ == "__main__":
    main()
