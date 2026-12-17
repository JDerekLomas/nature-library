#!/usr/bin/env python3
"""Check every output file against the contract. Exit code 1 if anything fails."""
import datetime
import json
import os
import re
import sys

from common import INDEX, OUT, hav_km, max_extent_km, slugify

TAGS = {"gps", "argos", "geolocator", "acoustic", "radio", "other"}
GROUPS = {"birds", "mammals", "fishes", "reptiles", "amphibians", "insects", "other"}
LIC = re.compile(r"^(CC0|CC BY( 4\.0| 3\.0)?|CC BY-NC( 4\.0| 3\.0)?)$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def main():
    errs, warns = [], []
    index = json.load(open(INDEX))
    idx = {e["slug"]: e for e in index["species"]}
    files = sorted(f for f in os.listdir(OUT) if f.endswith(".json"))
    for fn in files:
        p = os.path.join(OUT, fn)
        slug = fn[:-5]

        def err(m):
            errs.append("%s: %s" % (fn, m))

        try:
            d = json.load(open(p))
        except Exception as e:
            err("invalid JSON %s" % e)
            continue
        size = os.path.getsize(p)
        if size > 120 * 1024:
            err("size %d bytes" % size)
        if set(d) != {"sci", "en", "tracks", "sources"}:
            err("keys %s" % sorted(d))
            continue
        if slugify(d["sci"]) != slug:
            err("slug does not match sci %r" % d["sci"])
        if not d["en"]:
            warns.append("%s: no English name" % fn)
        if not (1 <= len(d["tracks"]) <= 8):
            err("%d tracks" % len(d["tracks"]))
        ids = [t.get("id") for t in d["tracks"]]
        if len(set(ids)) != len(ids):
            err("duplicate track ids")
        best = 0
        for t in d["tracks"]:
            if set(t) != {"id", "tag", "pts", "cleaned"}:
                err("track keys %s" % sorted(t))
                continue
            cl = t["cleaned"]
            if (set(cl) != {"speed", "equinox", "range", "smoothed"} or not isinstance(cl["speed"], int)
                    or not isinstance(cl["equinox"], int) or not isinstance(cl["range"], int)
                    or not isinstance(cl["smoothed"], bool)):
                err("cleaned record %r" % (cl,))
            elif (cl["smoothed"] != (t["tag"] == "geolocator") or (cl["equinox"] and t["tag"] != "geolocator")
                  or (cl["range"] and t["tag"] not in ("geolocator", "acoustic"))):
                err("cleaned record does not fit tag %s: %r" % (t["tag"], cl))
            if not isinstance(t["id"], str) or not t["id"]:
                err("track id %r" % (t["id"],))
            if t["tag"] not in TAGS:
                err("tag %r" % t["tag"])
            pts = t["pts"]
            if len(pts) < 10:
                err("track %s has %d points" % (t["id"], len(pts)))
            if len(pts) > 400:
                err("track %s has %d points" % (t["id"], len(pts)))
            prev = None
            for q in pts:
                if not (isinstance(q, list) and len(q) == 3):
                    err("bad point %r" % (q,))
                    break
                lon, lat, day = q
                if not isinstance(lon, (int, float)) or not isinstance(lat, (int, float)):
                    err("non-numeric coordinate %r" % (q,))
                    break
                if not (-180 <= lon <= 180) or not (-90 <= lat <= 90):
                    err("out of range %r" % (q,))
                if lon == 0 and lat == 0:
                    err("0,0 point in %s" % t["id"])
                if round(lon, 3) != lon or round(lat, 3) != lat:
                    err("more than 3 decimals %r" % (q,))
                if not isinstance(day, str) or not DATE.match(day):
                    err("bad date %r" % (day,))
                    break
                try:
                    o = datetime.date(int(day[:4]), int(day[5:7]), int(day[8:10])).toordinal()
                except ValueError:
                    err("impossible date %r" % day)
                    break
                if prev is not None:
                    if o <= prev[0]:
                        err("dates not ascending in %s at %s" % (t["id"], day))
                        break
                    km = hav_km(prev[1], prev[2], lon, lat)
                    # the speed rule of the cleaning step: no hop over 300 km at more than 1,800 km a day.
                    # (Smoothed geolocator tracks are tested too; thinning after cleaning can only lengthen gaps.)
                    if km > 300 and km / (o - prev[0]) > 1800:
                        err("speed rule broken in %s at %s (%.0f km in %d d)" % (t["id"], day, km, o - prev[0]))
                    # acoustic tags: no hop over 150 km at more than 150 km a day, and none over 500 km
                    if t["tag"] == "acoustic" and ((km > 150 and km / (o - prev[0]) > 150) or km > 500):
                        err("acoustic speed rule broken in %s at %s (%.0f km in %d d)" % (t["id"], day, km, o - prev[0]))
                if t["tag"] == "geolocator":
                    y = int(day[:4])
                    for m_, d_ in ((3, 20), (9, 22)):
                        if abs(o - datetime.date(y, m_, d_).toordinal()) <= 21:
                            err("geolocator fix inside an equinox window in %s at %s" % (t["id"], day))
                prev = (o, lon, lat)
            if pts and len(pts[0]) == 3:
                span = (datetime.date.fromisoformat(pts[-1][2]) - datetime.date.fromisoformat(pts[0][2])).days
                if span > 740:
                    err("track %s spans %d days" % (t["id"], span))
                ext = max_extent_km(pts)
                best = max(best, ext)
                if ext < 50:
                    err("track %s stays within %.0f km" % (t["id"], ext))
        if not d["sources"]:
            err("no sources")
        nind = 0
        for s in d["sources"]:
            if set(s) != {"title", "citation", "licence", "url", "individuals"}:
                err("source keys %s" % sorted(s))
                continue
            if not s["licence"] or not LIC.match(s["licence"]):
                err("licence %r" % s["licence"])
            if not s["title"] or not s["citation"] or not str(s["url"]).startswith("http"):
                err("incomplete source %r" % s["title"])
            nind += s["individuals"]
        if nind != len(d["tracks"]):
            err("source individuals %d != tracks %d" % (nind, len(d["tracks"])))
        e = idx.get(slug)
        if not e:
            err("missing from index")
            continue
        allp = [q for t in d["tracks"] for q in t["pts"]]
        if e["group"] not in GROUPS:
            err("group %r" % e["group"])
        if e["individuals"] != len(d["tracks"]) or e["points"] != len(allp):
            err("index counts differ")
        if e["from"] != min(q[2] for q in allp) or e["to"] != max(q[2] for q in allp):
            err("index dates differ")
        if e["maxKm"] != int(round(best / 10.0) * 10):
            err("index maxKm %s vs %.0f" % (e["maxKm"], best))
        if e["sci"] != d["sci"] or e["en"] != d["en"]:
            err("index names differ")
        if sorted(set(s["licence"] for s in d["sources"])) != e["licences"]:
            err("index licences differ")
    for slug in idx:
        if slug + ".json" not in files:
            errs.append("index lists %s but there is no file" % slug)
    print("files: %d  index: %d  errors: %d  warnings: %d" % (len(files), len(idx), len(errs), len(warns)))
    for w in warns:
        print("warn", w)
    for e in errs[:200]:
        print("ERR ", e)
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main()
