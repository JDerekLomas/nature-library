#!/usr/bin/env python3
"""Write README.md for the tracks pipeline from the logs in cache/ (which dataset
was used for which species, what was read and dropped, what was never read)."""
import json
import os

from common import CACHE, HERE, INDEX, load

NOTES = os.path.join(HERE, "notes.md")     # hand-written part: sources tried, limits, doubts


def cell(s):
    return str(s).replace("|", "/").replace("\n", " ").strip()


def main():
    index = load(INDEX, {"species": []})
    used = load(os.path.join(CACHE, "used.json"), {})
    mdr = load(os.path.join(CACHE, "mdr-log.json"), {})
    unread = load(os.path.join(CACHE, "mdr-unread.json"), {})
    covered = unread.get("covered", [])
    not_migration = unread.get("not_migration", [])
    report = load(os.path.join(CACHE, "cleaning-report.json"), {})
    zen = load(os.path.join(CACHE, "zenodo-log.json"), {})
    obis = load(os.path.join(CACHE, "obis-log.json"), {})
    obis_all = load(os.path.join(CACHE, "obis-datasets.json"), [])
    gbif = load(os.path.join(CACHE, "gbif-log.json"), {})
    gbif_all = load(os.path.join(CACHE, "gbif-datasets.json"), [])
    extra = load(os.path.join(CACHE, "extra-log.json"), {})      # single Zenodo / Dryad tables (09_process_files.py)
    usgs = load(os.path.join(CACHE, "usgs-log.json"), {})        # USGS ScienceBase releases (08_process_usgs.py)
    gbif_tracking = load(os.path.join(CACHE, "gbif-tracking.json"), [])
    en = {e["sci"]: e for e in index["species"]}

    out = []
    w = out.append
    w("# Migration tracks: how they were made\n")
    w("Real journeys of tagged animals for the Migrations room, taken from openly licensed tracking datasets. "
      "One JSON file per species in `public/migrations/tracks/`, an index in `data/migrations/tracks-index.json`. "
      "Every point is a fix published in the cited dataset, thinned and cleaned as described below; nothing is drawn or modelled, and no point is added. "
      "The one exception to \"as published\" is light-level geolocator tracks, whose positions are five-day running medians of the published fixes (marked `smoothed`).\n")
    by = {}
    for e in index["species"]:
        g = by.setdefault(e["group"], [0, 0])
        g[0] += 1
        g[1] += e["individuals"]
    w("Built %s: %d species, %d individuals (%s).\n" % (
        index.get("built"), len(index["species"]), sum(e["individuals"] for e in index["species"]),
        ", ".join("%s %d species / %d individuals" % (k, v[0], v[1]) for k, v in sorted(by.items()))))
    w("This file is written by `07_readme.py` from the logs in `cache/`; the hand-written notes come from `notes.md`.\n")

    w("## Rerun\n")
    w("Python 3.9+ and curl; no other dependencies. Movebank, Zenodo and OBIS files are streamed through curl and reduced on the fly, never stored; "
      "USGS ScienceBase and single Zenodo / Dryad tables are streamed the same way; "
      "a GBIF Darwin Core archive (and a zipped USGS table) is downloaded to `data/raw/tracks/`, read and deleted. "
      "Small per-dataset results go to `data/raw/tracks/parts/` (gitignored); `05_build.py` needs them, so keep them until the build is final.\n")
    w("```sh\ncd scripts/tracks\n"
      "python3 01_list_mdr.py            # list the Movebank Data Repository (cache/mdr-packages.json)\n"
      "python3 01b_mdr_names.py          # its common names (cache/names-en.json)\n"
      "python3 02_process_mdr.py --max-mb 50   # read every package up to 50 MB\n"
      "python3 02_process_mdr.py --doi-file <list> --file-cap-mb 40 --pkg-cap-mb 45   # chosen larger packages, first 40 MB of each file\n"
      "python3 03_process_zenodo.py      # INBO bird tracking on Zenodo (zenodo-records.txt)\n"
      "python3 04a_list_obis.py          # tracking datasets in OBIS (cache/obis-datasets.json)\n"
      "python3 04_process_obis.py        # read them\n"
      "python3 04b_obis_tags.py          # tag type from the OBIS abstract where the title gives none (cache/obis-tags.json)\n"
      "python3 03a_list_gbif.py          # tracking datasets on GBIF (cache/gbif-datasets.json)\n"
      "python3 03c_list_gbif_tracking.py # GBIF datasets in the category Tracking: licence, organism ids (cache/gbif-tracking.json)\n"
      "python3 03b_process_gbif.py <dataset keys>   # read named GBIF datasets (gbif-datasets.txt)\n"
      "python3 08_process_usgs.py        # USGS tracking data releases on ScienceBase (usgs-items.txt)\n"
      "python3 09_process_files.py       # single tables on Zenodo / Dryad (extra-datasets.json)\n"
      "python3 05_build.py               # clean, pick individuals, write one file per species + index (asks GBIF for latitude bands, cached)\n"
      "python3 06_check.py               # contract and cleaning-rule checker\n"
      "python3 07_readme.py              # this file\n```\n")
    w("Each processing step skips datasets already marked done in its log (`cache/*-log.json`); delete an entry to read that dataset again.\n")

    if os.path.exists(NOTES):
        w(open(NOTES).read().rstrip() + "\n")

    if report:
        b, a = report["before"], report["after"]
        w("## What the cleaning removed in this build\n")
        w("Without the build-stage rules the files would hold %d species, %d tracks, %d fixes; with them %d species, %d tracks, %d fixes. "
          "Fixes dropped from the written tracks: equinox %d, range %d, speed %d. %d geolocator tracks carry running-median positions. "
          "%d candidate tracks fell under 10 fixes.\n" % (
              b["species"], b["tracks"], b["fixes"], a["species"], a["tracks"], a["fixes"],
              report["dropped_equinox"], report.get("dropped_range", 0), report["dropped_speed"],
              report["tracks_smoothed"], report.get("tracks_dropped_under_10_fixes", 0)))
        if report.get("range_rule_skipped"):
            w("Range rule skipped (no GBIF key or fewer than 50 records): %s.\n" % ", ".join("*%s*" % x for x in report["range_rule_skipped"]))
        else:
            w("The range rule was applied to every geolocator species.\n")
        if report.get("maxKm_changed_over_20pct"):
            w("Species whose greatest distance changed by more than 20%: " + "; ".join("*%s* %d to %d km" % tuple(x) for x in report["maxKm_changed_over_20pct"]) + ".\n")
        if report.get("species_lost"):
            w("Species left with no usable track: " + ", ".join("*%s*" % x for x in report["species_lost"]) + ".\n")

    excl = load(os.path.join(HERE, "exclude.json"), [])
    if excl:
        w("## Tracks left out by hand\n")
        w("\n".join("- %s%s — %s: %s." % (
            "*%s*, " % x["species"] if x.get("species") else "",
            "any dataset" if x["dataset"] == "*" else cell(x["dataset"]),
            "all individuals" if x["ids"] == "*" else "individuals " + ", ".join(x["ids"]), x["why"]) for x in excl) + "\n")
    tago = load(os.path.join(HERE, "tag-overrides.json"), {})
    if tago:
        w("## Tag types ruled by hand\n")
        w("\n".join("- %s — `%s`: %s." % (cell(k), v["tag"], v["why"]) for k, v in sorted(tago.items())) + "\n")

    w("## Datasets used\n")
    w("| Species | English | Dataset | Licence | Individuals |\n|---|---|---|---|---|")
    n_src = set()
    for sci in sorted(used):
        for s in used[sci]:
            n_src.add(s["url"])
            w("| *%s* | %s | [%s](%s) | %s | %d |" % (sci, cell(en.get(sci, {}).get("en", "")), cell(s["title"])[:140], s["url"], s["licence"], s["individuals"]))
    w("\n%d datasets feed the %d species files.\n" % (len(n_src), len(used)))

    used_urls = n_src
    w("## Datasets read and not used\n")
    w("### Read, had moving animals, but other individuals of the species ranked higher\n")
    rows = []
    for doi, v in sorted(mdr.items()):
        if v.get("status") == "done" and ("https://doi.org/" + doi) not in used_urls:
            rows.append("- %s — https://doi.org/%s" % (cell(v["title"])[:150], doi))
    for k, v in sorted(zen.items()):
        if v.get("status") == "done" and ("https://doi.org/" + v.get("doi", "")) not in used_urls:
            rows.append("- %s — https://doi.org/%s" % (cell(v["title"])[:150], v.get("doi")))
    for k, v in sorted(obis.items()):
        if v.get("status") == "done" and v.get("url") not in used_urls:
            rows.append("- %s — %s" % (cell(v["title"])[:150], v.get("url")))
    for src in (gbif, usgs, extra):
        for k, v in sorted(src.items()):
            if v.get("status") == "done" and v.get("url") not in used_urls:
                rows.append("- %s — %s" % (cell(v["title"])[:150], v.get("url")))
    w("\n".join(sorted(set(rows))) + "\n" if rows else "None.\n")

    w("### Read, nothing usable\n")
    w("No individual moved more than 50 km, the files hold no location columns (raw light levels, accelerometers), or no geolocator track passed the tests above.\n")
    rows = []
    for doi, v in sorted(mdr.items()):
        if v.get("status") == "empty":
            sp = ", ".join(sorted((v.get("taxa") or {}).keys()))[:80]
            rows.append("- %s%s — https://doi.org/%s" % (cell(v["title"])[:130], (" (" + sp + ")") if sp else "", doi))
    for k, v in sorted(zen.items()):
        if v.get("status") == "empty":
            rows.append("- %s — https://doi.org/%s" % (cell(v["title"])[:130], v.get("doi")))
    for src in (obis, gbif, usgs, extra):
        for k, v in sorted(src.items()):
            if v.get("status") == "empty":
                sp = ", ".join(sorted((v.get("taxa") or {}).keys()))[:80]
                rows.append("- %s%s — %s" % (cell(v["title"])[:130], (" (" + sp + ")") if sp else "", v.get("url")))
    w("\n".join(rows) + "\n" if rows else "None.\n")

    w("### Rejected for licence\n")
    rows = ["- %s — %s — https://doi.org/%s" % (cell(v["title"])[:130], v.get("why"), doi)
            for doi, v in sorted(mdr.items()) if v.get("status") == "rejected"]
    nolic = [d for d in obis_all if not d.get("licence")]
    rows += ["- %s (OBIS, rights: %r)" % (cell(d["title"])[:130], d.get("rights")) for d in nolic]
    nolic_g = [d for d in gbif_all if not d.get("licence") and d.get("records")]
    if nolic_g:
        rows.append("- %d GBIF datasets matched by the keyword search carry a licence other than CC0, CC BY or CC BY-NC (or none) and were not looked at further." % len(nolic_g))
    rows += ["- %s — %s — %s" % (cell(v["title"])[:130], cell(v.get("why")), v.get("url"))
             for src in (usgs, extra) for k, v in sorted(src.items()) if v.get("status") == "rejected"]
    w("\n".join(rows) + "\n" if rows else "None.\n")

    w("### Set aside: modelled positions\n")
    w("Datasets whose positions are the output of a model (state-space or random-walk smoothing, geolocation model estimates), not fixes. Not used, whatever the licence.\n")
    rows = ["- %s — %s — https://doi.org/%s" % (cell(v["title"])[:130], cell(v.get("why")), doi)
            for doi, v in sorted(mdr.items()) if v.get("status") == "modelled"]
    for x in load(os.path.join(HERE, "set-aside.json"), []):
        rows.append("- %s — %s — %s" % (cell(x["title"])[:130], cell(x["why"]), x["url"]))
    w("\n".join(rows) + "\n" if rows else "None.\n")

    w("### Errors\n")
    rows = []
    for name, src in (("Movebank repository", mdr), ("Zenodo", zen), ("OBIS", obis), ("GBIF", gbif), ("USGS", usgs), ("Zenodo / Dryad table", extra)):
        for k, v in sorted(src.items()):
            if v.get("status") == "error":
                rows.append("- %s: %s — %s" % (name, cell(v.get("title", k))[:120], cell(v.get("why"))[:160]))
    w("\n".join(rows) + "\n" if rows else "None.\n")

    w("### Not read\n")
    w("Movebank repository packages left unread because their files are large and the species already had at least four good individuals from other packages:\n")
    w("\n".join("- %s (%s) — https://doi.org/%s" % (cell(t)[:130], ", ".join(n), d) for d, t, n in covered if d not in mdr) + "\n" if covered else "None.\n")
    w("Large Movebank repository packages left unread because the study is not about a seasonal journey (foraging, home range, behaviour, captive or domestic animals):\n")
    w("\n".join("- %s (%s) — https://doi.org/%s" % (cell(t)[:130], ", ".join(n), d) for d, t, n in not_migration if d not in mdr) + "\n" if not_migration else "None.\n")
    listed = {u[0] for u in covered} | {u[0] for u in not_migration}
    never = [p for p in load(os.path.join(CACHE, "mdr-packages.json"), []) if p.get("doi") and p["doi"] not in mdr and p["doi"] not in listed]
    if never:
        w("Movebank repository packages not reached:\n")
        w("\n".join("- %s — https://doi.org/%s" % (cell(p["title"])[:130], p["doi"]) for p in never) + "\n")
    agg = [d for d in obis_all if "aggregated per 1-degree cell" in d["title"]]
    w("OBIS: %d of the %d tracking-like datasets are OBIS-SEAMAP summaries \"aggregated per 1-degree cell\" — cell counts, not tracks — and cannot be used." % (len(agg), len(obis_all)))
    noid = [d for d in obis_all if d.get("licence") and d.get("records") and not d.get("organism") and "aggregated per 1-degree cell" not in d["title"]]
    special = {k for k, v in obis.items() if v.get("status") in ("done", "empty")}
    noid = [d for d in noid if d["id"] not in special]
    if noid:
        w("\nOBIS datasets with an open licence but no individual identifier on the records (so fixes cannot be joined into journeys), or not tracking data at all:\n")
        w("\n".join("- %s (%s records)" % (cell(d["title"])[:140], d.get("records")) for d in sorted(noid, key=lambda d: -(d.get("records") or 0))) + "\n")
    sk = [v for v in obis.values() if v.get("status") == "skipped"]
    if sk:
        w("OBIS: %d further single-deployment datasets (Animal Telemetry Network seals and others) were skipped because the species already had its thirty largest deployments read.\n" % len(sk))
    g_ok = [d for d in gbif_all if d.get("organisms")]
    if gbif_all:
        w("GBIF: the keyword search returned %d occurrence datasets; %d carry organism ids. Those also served by OBIS were read there; "
          "of the rest only the ones named in `gbif-datasets.txt` were read (the occurrence API returns about 5 KB a record, too heavy for whole-dataset reads on this connection).\n" % (len(gbif_all), len(g_ok)))

    if gbif_tracking:
        agg = [d for d in gbif_tracking if "aggregated per 1-degree cell" in (d.get("title") or "")]
        org = [d for d in gbif_tracking if d.get("organism") and d not in agg]
        read_keys = set(gbif) | {d.get("gbif") for d in obis_all if d.get("id") in obis}
        left = [d for d in org if d["key"] not in read_keys]
        w("GBIF, second pass: the category \"Tracking\" lists %d occurrence datasets, all under CC0, CC BY or CC BY-NC. %d are also served by OBIS under the same id or title and were left to the OBIS pass; "
          "%d more are OBIS-SEAMAP summaries \"aggregated per 1-degree cell\"; of the rest %d carry an organismID on their records. "
          "From these the Laysan and black-footed albatross datasets were read (through OBIS, their GBIF archive host not answering). Not read from GBIF in this pass (not checked one by one: some are OBIS-SEAMAP datasets that the OBIS pass read under another id; the others were passed over because the species already has tracks or is not a migrant):\n"
          % (len(gbif_tracking), sum(1 for d in gbif_tracking if d.get("obis")), len([d for d in agg if not d.get("obis")]), len(org)))
        w("\n".join("- %s (%s, %s records) — https://www.gbif.org/dataset/%s" % (cell(d["title"])[:120], d["licence"], d.get("records"), d["key"])
                    for d in sorted(left, key=lambda d: d["title"])) + "\n" if left else "None.\n")

    with open(os.path.join(HERE, "README.md"), "w") as f:
        f.write("\n".join(out) + "\n")
    print("README.md written,", len(out), "blocks")


if __name__ == "__main__":
    main()
