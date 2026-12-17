#!/usr/bin/env python3
"""Merge the per-dataset parts into one JSON per species and the index.

Every track is cleaned here (common.clean_points: speed rule for all tags; equinox
removal, a latitude range check against GBIF and a five-day running median for
geolocators), so the files and the index always agree; what was done is recorded on
each track as "cleaned".

Reads data/raw/tracks/parts/*.json, writes public/migrations/tracks/<slug>.json,
data/migrations/tracks-index.json and cache/used.json (which dataset fed which species).
"""
import datetime
import glob
import json
import os
import sys

from common import (CACHE, INDEX, MIN_FIXES, OUT, PARTS, cell_of, clean_points, known_cells, lat_range, load, max_extent_km, save, slugify,
                    taxon, track_stats, usable)

MAX_IND = 8
MAX_BYTES = 120 * 1024
NAMES = os.path.join(CACHE, "names-en.json")      # common names from the Movebank repository's taxon records
OVERRIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "name-overrides.json")


def thin(pts, n):
    if len(pts) <= n:
        return pts
    step = -(-len(pts) // n)
    out = pts[::step]
    if out[-1] is not pts[-1]:
        if len(out) >= n:
            out[-1] = pts[-1]
        else:
            out.append(pts[-1])
    return out


# Left out because the GBIF backbone gives no sound accepted name to file them under.
SKIP_SPECIES = {
    "Falco atricapillus",   # what GBIF returns for the American goshawk (Astur atricapillus): an unplaced name in Falconidae
    "Equus ferus",          # the tagged animals are feral domestic horses (Wyoming, Colorado)
}


def main():
    mdr_names = load(NAMES, {})
    overrides = load(OVERRIDES, {})
    here = os.path.dirname(os.path.abspath(__file__))
    tag_over = load(os.path.join(here, "tag-overrides.json"), {})     # dataset title (start) -> tag, by hand
    obis_tags = load(os.path.join(CACHE, "obis-tags.json"), {})       # from 04b_obis_tags.py
    excluded = load(os.path.join(here, "exclude.json"), [])           # tracks reviewed and left out, with the reason
    rep = {"before": {"species": 0, "tracks": 0, "fixes": 0}, "after": {"species": 0, "tracks": 0, "fixes": 0},
           "dropped_speed": 0, "dropped_equinox": 0, "dropped_range": 0, "tracks_smoothed": 0,
           "range_rule_skipped": [], "ranges": {}, "tracks_with_speed_drops": 0,
           "tracks_dropped_under_10_fixes": 0, "maxKm_changed_over_20pct": [], "species_lost": [], "excluded": [], "cell_rule_skipped": []}
    species = {}
    for fn in sorted(glob.glob(os.path.join(PARTS, "*.json"))):
        part = load(fn)
        if not part.get("licence"):
            continue
        for name, e in part["taxa"].items():
            t = taxon(name)
            if not t or not t.get("sci") or t["sci"] in SKIP_SPECIES:
                continue
            sp = species.setdefault(t["sci"], {"t": t, "cands": [], "names": set()})
            sp["names"].add(name)
            # tag type: a hand-made ruling for the dataset, else (where the title gave none) the OBIS abstract
            retag = next((v["tag"] for k, v in tag_over.items() if part["title"].startswith(k)), None)
            if retag is None and os.path.basename(fn).startswith("obis-"):
                auto = obis_tags.get(os.path.basename(fn)[5:-5], {}).get("tag")
                retag = auto if auto and auto != "other" else None
            for c in e["cands"]:
                why = next((x["why"] for x in excluded
                            if (x["dataset"] == "*" or part["title"].startswith(x["dataset"]))
                            and x.get("species") in (None, t["sci"])
                            and (x["ids"] == "*" or str(c["id"]) in x["ids"])), None)
                if why:
                    rep["excluded"].append([t["sci"], str(c["id"]), part["title"][:80]])
                    continue
                c = dict(c)
                c["part"] = part
                if retag and (c["tag"] == "other" or any(part["title"].startswith(k) for k in tag_over)):
                    c["tag"] = retag
                sp["cands"].append(c)

    built = datetime.date.today().isoformat()
    index = []
    used = {}
    keep_files = set()
    def pick(cands):
        """Up to MAX_IND candidates by score; the same animal is sometimes republished in a later package."""
        chosen, seen_ids, seen_sig = [], set(), set()
        for c in sorted(cands, key=lambda c: -c["_score"]):
            if len(chosen) >= MAX_IND:
                break
            sig = (c["pts"][0][2], c["pts"][-1][2], c["pts"][0][0], c["pts"][0][1])
            if str(c["id"]) in seen_ids or sig in seen_sig:
                continue
            seen_ids.add(str(c["id"]))
            seen_sig.add(sig)
            chosen.append(c)
        return chosen

    for sci in sorted(species):
        sp = species[sci]
        t = sp["t"]
        rng = None
        if any(c["tag"] == "geolocator" for c in sp["cands"]):
            rng = lat_range(sci)
            if rng is None:
                rep["range_rule_skipped"].append(sci)
            else:
                rep["ranges"][sci] = list(rng)
        cells = None
        if any(c["tag"] == "acoustic" for c in sp["cands"]):
            cells = known_cells(sci, [cell_of(p[0], p[1]) for c in sp["cands"] if c["tag"] == "acoustic" for p in c["pts"]])
            if cells is None:
                rep["cell_rule_skipped"].append(sci)
        # what the files held before the cleaning step, for the report: uncleaned tracks, ranked as they are
        raw = []
        for c in sp["cands"]:
            st = track_stats(c["pts"])
            if len(c["pts"]) >= 5 and st["maxKm"] >= 50:
                r = dict(c)
                r["_score"] = st["maxKm"] * (0.5 + 0.5 * min(st["span"], 365) / 365.0)
                raw.append(r)
        raw = pick(raw)
        before_km = max([max_extent_km(c["pts"]) for c in raw] or [0])
        if raw:
            rep["before"]["species"] += 1
            rep["before"]["tracks"] += len(raw)
            rep["before"]["fixes"] += sum(len(c["pts"]) for c in raw)
            rep["tracks_dropped_under_10_fixes"] += sum(1 for c in raw if len(clean_points(c["pts"], c["tag"], cells if c["tag"] == "acoustic" else rng)[0]) < MIN_FIXES)

        # the cleaned candidates
        good = []
        for c in sp["cands"]:
            st = usable(c["pts"], c["tag"], cells if c["tag"] == "acoustic" else rng)
            if st is None:
                continue
            g = dict(c)
            g["_score"] = st["score"]
            g["raw_n"] = len(c["pts"])
            g["pts"] = st["pts"]
            g["rec"] = st["rec"]
            good.append(g)
        chosen = pick(good)
        if not chosen:
            if raw:
                rep["species_lost"].append(sci)
            continue
        en = overrides.get(sci) or mdr_names.get(sci) or next((mdr_names[n] for n in sp["names"] if n in mdr_names), None) or t.get("en") or ""
        en = " ".join(w[:1].upper() + w[1:] for w in en.split())
        cap = 400
        while True:
            tracks = [{"id": str(c["id"]), "tag": c["tag"], "pts": thin(c["pts"], cap), "cleaned": c["rec"]} for c in chosen]
            srcs = {}
            for c in chosen:
                p = c["part"]
                s = srcs.setdefault(p["url"], {"title": p["title"], "citation": p["citation"], "licence": p["licence"],
                                               "url": p["url"], "individuals": 0})
                s["individuals"] += 1
            doc = {"sci": sci, "en": en, "tracks": tracks, "sources": list(srcs.values())}
            blob = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
            if len(blob.encode("utf-8")) <= MAX_BYTES or cap <= 120:
                break
            cap -= 40
        slug = slugify(sci)
        with open(os.path.join(OUT, slug + ".json"), "w") as f:
            f.write(blob)
        keep_files.add(slug + ".json")
        allpts = [p for tr in tracks for p in tr["pts"]]
        after_km = max(max_extent_km(tr["pts"]) for tr in tracks)
        index.append({
            "slug": slug, "sci": sci, "en": en, "group": t["group"],
            "individuals": len(tracks), "points": len(allpts),
            "from": min(p[2] for p in allpts), "to": max(p[2] for p in allpts),
            "maxKm": int(round(after_km / 10.0) * 10),
            "licences": sorted(set(s["licence"] for s in doc["sources"])),
        })
        used[sci] = [{"url": s["url"], "licence": s["licence"], "individuals": s["individuals"], "title": s["title"]}
                     for s in doc["sources"]]
        rep["after"]["species"] += 1
        rep["after"]["tracks"] += len(tracks)
        rep["after"]["fixes"] += len(allpts)
        for c in chosen:
            rep["dropped_speed"] += c["rec"]["speed"]
            rep["dropped_equinox"] += c["rec"]["equinox"]
            rep["dropped_range"] += c["rec"]["range"]
            rep["tracks_smoothed"] += 1 if c["rec"]["smoothed"] else 0
            rep["tracks_with_speed_drops"] += 1 if c["rec"]["speed"] else 0
        if before_km and abs(after_km - before_km) / before_km > 0.2:
            rep["maxKm_changed_over_20pct"].append([sci, int(round(before_km / 10.0) * 10), int(round(after_km / 10.0) * 10)])
    save(os.path.join(CACHE, "cleaning-report.json"), rep)
    # remove outputs that no longer have a source
    for fn in os.listdir(OUT):
        if fn.endswith(".json") and fn not in keep_files:
            os.remove(os.path.join(OUT, fn))
    save(INDEX, {"built": built, "species": index})
    save(os.path.join(CACHE, "used.json"), used)
    by = {}
    for e in index:
        by.setdefault(e["group"], [0, 0])
        by[e["group"]][0] += 1
        by[e["group"]][1] += e["individuals"]
    print("species:", len(index), "individuals:", sum(e["individuals"] for e in index), by)
    print("cleaning: before", rep["before"], "after", rep["after"], "| dropped by speed", rep["dropped_speed"],
          "by equinox", rep["dropped_equinox"], "by range", rep["dropped_range"], "| range rule skipped:", rep["range_rule_skipped"], "| acoustic cell rule skipped:", rep["cell_rule_skipped"], "| smoothed tracks", rep["tracks_smoothed"],
          "| maxKm changed >20%:", len(rep["maxKm_changed_over_20pct"]), "| species lost:", rep["species_lost"])


if __name__ == "__main__":
    main()
