"""Shared helpers for the tracks pipeline: polite HTTP, geometry, thinning, writing.

No third-party dependencies. Python 3.9+.
"""
import json
import math
import os
import re
import subprocess
import threading
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
RAW = os.path.join(ROOT, "data", "raw", "tracks")
OUT = os.path.join(ROOT, "public", "migrations", "tracks")
INDEX = os.path.join(ROOT, "data", "migrations", "tracks-index.json")
PARTS = os.path.join(RAW, "parts")  # per-dataset processed pieces (gitignored, regenerable)

UA = "tracks-reader/1.0"   # generic: no personal or site name goes out with a request
MIN_GAP = 0.27  # seconds between requests: under 4 a second
_last = [0.0]

for d in (CACHE, RAW, OUT, PARTS, os.path.dirname(INDEX)):
    os.makedirs(d, exist_ok=True)


_gate = threading.Lock()


def _wait():
    with _gate:
        dt = time.time() - _last[0]
        if dt < MIN_GAP:
            time.sleep(MIN_GAP - dt)
        _last[0] = time.time()


def _curl(url, extra, timeout, tries):
    """All HTTP goes through curl: the Movebank repository drops connections
    from Python's own client, and curl streams large files without holding
    them in memory."""
    err = None
    for i in range(tries):
        _wait()
        cmd = ["curl", "-sS", "-L", "--fail", "--compressed", "-A", UA, "--max-time", str(timeout),
               "--connect-timeout", "30"] + extra + [url]
        p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if p.returncode == 0:
            return p.stdout
        err = RuntimeError("curl %d: %s | %s" % (p.returncode, p.stderr.decode("utf-8", "replace").strip()[:200], url[:160]))
        m = re.search(r"error: (\d{3})", p.stderr.decode("utf-8", "replace"))
        if m and m.group(1) in ("400", "401", "403", "404", "410"):
            raise err
        time.sleep(2 ** i * 1.5)
    raise err


def get_text(url, timeout=120, tries=5, headers=None):
    extra = []
    for k, v in (headers or {}).items():
        extra += ["-H", "%s: %s" % (k, v)]
    return _curl(url, extra, timeout, tries).decode("utf-8", "replace")


def get_json(url, **kw):
    return json.loads(get_text(url, **kw))


def download(url, dest, timeout=3600, tries=4):
    """Stream a URL to disk. Returns bytes written."""
    tmp = dest + ".part"
    _curl(url, ["-o", tmp], timeout, tries)
    os.replace(tmp, dest)
    return os.path.getsize(dest)


def load(path, default=None):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return default


def save(path, obj, compact=False):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        if compact:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def slugify(sci):
    return re.sub(r"[^a-z0-9]+", "-", sci.strip().lower()).strip("-")


def hav_km(lon1, lat1, lon2, lat2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371.0088 * 2 * math.asin(min(1.0, math.sqrt(a)))


def _far(pts, seed):
    far, fd = seed, 0.0
    for b in pts:
        d = hav_km(seed[0], seed[1], b[0], b[1])
        if d > fd:
            fd, far = d, b
    return far, fd


def extent_estimate_km(pts):
    """Fast lower bound on the greatest distance between two points (farthest-point
    walk). Usually equal to the true figure; never above it, never below half of it."""
    if len(pts) < 2:
        return 0.0
    best, seed = 0.0, pts[0]
    for _ in range(6):
        far, fd = _far(pts, seed)
        if fd <= best:
            break
        best, seed = fd, far
    return best


def max_extent_km(pts):
    """Greatest great-circle distance between any two points (pts: [lon, lat, ...]). Exact."""
    n = len(pts)
    if n < 2:
        return 0.0
    # only points that are far from the middle can be an end of the longest pair:
    # for the true pair (a, b) and any centre c, d(a,c) + d(c,b) >= D, so both ends
    # lie at least D - R from c, where R is the largest distance from c.
    lb = extent_estimate_km(pts)
    c = pts[0]
    dist = [hav_km(c[0], c[1], p[0], p[1]) for p in pts]
    R = max(dist)
    cand = [p for p, d in zip(pts, dist) if d >= lb - R - 1e-6]
    best = lb
    m = len(cand)
    for i in range(m):
        a = cand[i]
        for j in range(i + 1, m):
            b = cand[j]
            d = hav_km(a[0], a[1], b[0], b[1])
            if d > best:
                best = d
    return best


def day_ordinal(date):
    y, m, d = int(date[0:4]), int(date[5:7]), int(date[8:10])
    # days since a fixed epoch (proleptic Gregorian), no datetime import needed
    import datetime
    return datetime.date(y, m, d).toordinal()


def _median(v):
    v = sorted(v)
    return v[len(v) // 2] if len(v) % 2 else 0.5 * (v[len(v) // 2 - 1] + v[len(v) // 2])


def _side_median(seq, idxs, lon0):
    """Median position of seq[idxs]; longitudes unwrapped around lon0."""
    lons, lats = [], []
    for i in idxs:
        lo = seq[i][1]
        while lo - lon0 > 180:
            lo -= 360
        while lo - lon0 < -180:
            lo += 360
        lons.append(lo)
        lats.append(seq[i][2])
    return _median(lons), _median(lats)


def geolocator_signal(pts):
    """For a cleaned geolocator track [[lon, lat, date], ...]: (robust extent, noise) in km.
    Noise is the median day-to-day displacement; robust extent is the greatest distance
    between the median positions of successive 30-day blocks. Used only to decide whether
    a track shows a movement larger than the method's error; no output point comes from it."""
    if len(pts) < 5:
        return 0.0, 0.0
    steps = [hav_km(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) for i in range(1, len(pts))]
    noise = _median(steps)
    blocks = {}
    o0 = day_ordinal(pts[0][2])
    for p in pts:
        blocks.setdefault((day_ordinal(p[2]) - o0) // 30, []).append(p)
    meds = []
    for b in blocks.values():
        if len(b) >= 3:
            lon0 = b[0][0]
            lons = []
            for p in b:
                lo = p[0]
                while lo - lon0 > 180:
                    lo -= 360
                while lo - lon0 < -180:
                    lo += 360
                lons.append(lo)
            meds.append((_median(lons), _median([p[1] for p in b])))
    ext = 0.0
    for i in range(len(meds)):
        for j in range(i + 1, len(meds)):
            ext = max(ext, hav_km(meds[i][0], meds[i][1], meds[j][0], meds[j][1]))
    return ext, noise


def geolocator_ok(pts):
    """A geolocator track is kept only if it shows a movement of at least 1000 km that is
    also at least three times its own day-to-day scatter."""
    ext, noise = geolocator_signal(pts)
    return ext >= 1000 and ext >= 3 * noise


def clean_track(fixes, is_bird, max_points=400, max_days=730):
    """fixes: iterable of (timestamp_string, lon, lat), any order.

    Applies the contract: first fix of each day, speed filter between
    consecutive kept fixes, at most ~2 years (the span with most movement),
    every nth so that <= max_points remain. Returns list of [lon, lat, date].
    Nothing is interpolated or invented: every output point is an input fix.
    """
    vmax = 150.0 if is_bird else 40.0
    # first fix of each day
    by_day = {}
    for ts, lon, lat in fixes:
        if lon is None or lat is None:
            continue
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            continue
        if abs(lon) < 1e-9 and abs(lat) < 1e-9:
            continue
        day = ts[:10]
        cur = by_day.get(day)
        if cur is None or ts < cur[0]:
            by_day[day] = (ts, lon, lat)
    days = sorted(by_day)
    if not days:
        return []
    seq = [(by_day[d][0], by_day[d][1], by_day[d][2], d) for d in days]

    def hours(t):
        # timestamp 'YYYY-MM-DD HH:MM:SS...' or date only
        o = day_ordinal(t[:10]) * 24.0
        if len(t) >= 16 and t[10] in " T":
            try:
                o += int(t[11:13]) + int(t[14:16]) / 60.0
            except ValueError:
                pass
        return o

    # speed filter: drop a fix if reaching it from the last kept fix needs > vmax.
    # A bad first fix would poison everything after it, so start from the fix
    # that agrees with its successor.
    def run(seq0):
        kept = []
        for f in seq0:
            if not kept:
                kept.append(f)
                continue
            p = kept[-1]
            dt = max(hours(f[0]) - hours(p[0]), 0.5)
            if hav_km(p[1], p[2], f[1], f[2]) / dt > vmax:
                continue
            kept.append(f)
        return kept

    kept = run(seq)
    if len(seq) > 3 and len(kept) < 0.6 * len(seq):
        # likely a bad first fix; try starting one or two later and keep the best
        for s in (1, 2):
            alt = run(seq[s:])
            if len(alt) > len(kept):
                kept = alt
    seq = kept
    if not seq:
        return []

    # at most ~2 years: the window with the most path length
    if len(seq) > 1 and day_ordinal(seq[-1][3]) - day_ordinal(seq[0][3]) > max_days:
        ords = [day_ordinal(f[3]) for f in seq]
        cum = [0.0]
        for i in range(1, len(seq)):
            cum.append(cum[-1] + hav_km(seq[i - 1][1], seq[i - 1][2], seq[i][1], seq[i][2]))
        best, bi, bj = -1.0, 0, 0
        j = 0
        for i in range(len(seq)):
            if j < i:
                j = i
            while j + 1 < len(seq) and ords[j + 1] - ords[i] <= max_days:
                j += 1
            if cum[j] - cum[i] > best:
                best, bi, bj = cum[j] - cum[i], i, j
        seq = seq[bi:bj + 1]

    # every nth so that <= max_points remain (always keep the last fix)
    if len(seq) > max_points:
        step = int(math.ceil(len(seq) / float(max_points)))
        last = seq[-1]
        seq = seq[::step]
        if seq[-1] is not last:
            if len(seq) >= max_points:
                seq[-1] = last
            else:
                seq.append(last)

    out = []
    for ts, lon, lat, d in seq:
        out.append([round(lon, 3), round(lat, 3), d])
    return out


EQUINOX_DAYS = 21          # geolocators: fixes this close to 20 March / 22 September are dropped
SMOOTH_DAYS = 2            # geolocators: median of the fixes within this many days either side
SPEED_KM_DAY = 1800.0      # all tags: faster than this from the last kept fix ...
SPEED_MIN_HOP = 300.0      # ... over a hop longer than this, and the fix is dropped
MIN_FIXES = 10             # a track left with fewer fixes is dropped


def near_equinox(day):
    y = int(day[:4])
    o = day_ordinal(day)
    for m, d in ((3, 20), (9, 22)):
        if abs(o - day_ordinal("%04d-%02d-%02d" % (y, m, d))) <= EQUINOX_DAYS:
            return True
    return False


BANDS_FILE = os.path.join(CACHE, "gbif-lat-bands.json")
_bands = None


def lat_range(sci, fetch=True):
    """Known latitude range of a species from GBIF occurrence counts in 10-degree bands:
    from the southernmost to the northernmost band holding at least one in two thousand
    of the species' records (and at least 5), widened by 10 degrees each side. Returns (lo, hi), or None when the rule cannot be applied
    (no GBIF key, or fewer than 50 georeferenced records in all). Cached in
    cache/gbif-lat-bands.json; 18 small requests a species the first time."""
    global _bands
    with _taxlock:
        if _bands is None:
            _bands = load(BANDS_FILE, {})
        e = _bands.get(sci)
        if e is None:
            if not fetch or TAXA_READONLY:
                return None
            t = taxon(sci)
            key = t.get("key") if t else None
            e = {"key": key, "bands": None, "total": 0}
            if key:
                counts = []
                for lo in range(-90, 90, 10):
                    d = get_json("https://api.gbif.org/v1/occurrence/search?taxonKey=%s&decimalLatitude=%d,%d&hasCoordinate=true&limit=0" % (key, lo, lo + 10))
                    counts.append(int(d.get("count") or 0))
                e["bands"] = counts
                e["total"] = sum(counts)
            _bands = load(BANDS_FILE, {})
            _bands[sci] = e
            save(BANDS_FILE, _bands)
        if not e.get("key") or not e.get("bands") or e.get("total", 0) < 50:
            return None
        need = max(5, e["total"] / 2000.0)      # one record in two thousand, and never fewer than 5
        held = [i for i, c in enumerate(e["bands"]) if c >= need]
        if not held:
            return None
        return (max(-90, -90 + 10 * held[0] - 10), min(90, -90 + 10 * (held[-1] + 1) + 10))


CELLS_FILE = os.path.join(CACHE, "gbif-cells.json")
_cells = None
ACOUSTIC_KM_DAY = 150.0    # acoustic tags: a fix needing more than this a day ...
ACOUSTIC_MIN_HOP = 150.0   # ... over a hop longer than this is dropped
ACOUSTIC_MAX_HOP = 500.0   # ... and so is any fix further than this from the last kept fix


def cell_of(lon, lat):
    return (int(math.floor(lon / 10.0)) * 10 if lon < 180 else 170, int(math.floor(lat / 10.0)) * 10 if lat < 90 else 80)


# Tracking data are themselves published to GBIF as machine observations (the detections being
# tested are among them), so those are left out of the counts.
NOT_MACHINE = "".join("&basisOfRecord=" + b for b in (
    "HUMAN_OBSERVATION", "PRESERVED_SPECIMEN", "OBSERVATION", "MATERIAL_SAMPLE", "OCCURRENCE"))


def known_cells(sci, cells):
    """Of the 10-degree cells given [(lon0, lat0), ...], the set in which GBIF holds at least
    one in fifty thousand of the species' georeferenced records (and at least 5), machine
    observations left out; None when the rule cannot be applied (no GBIF key, or fewer than
    50 records in all). One request a cell, cached in cache/gbif-cells.json."""
    global _cells
    with _taxlock:
        if _cells is None:
            _cells = load(CELLS_FILE, {})
        e = _cells.get(sci)
        changed = False
        if e is None:
            t = taxon(sci)
            key = t.get("key") if t else None
            e = {"key": key, "total": 0, "cells": {}}
            if key:
                d = get_json("https://api.gbif.org/v1/occurrence/search?taxonKey=%s&hasCoordinate=true&limit=0%s" % (key, NOT_MACHINE))
                e["total"] = int(d.get("count") or 0)
            changed = True
        if not e.get("key") or e.get("total", 0) < 50:
            if changed:
                _cells[sci] = e
                save(CELLS_FILE, _cells)
            return None
        for lon0, lat0 in sorted(set(cells)):
            k = "%d,%d" % (lon0, lat0)
            if k not in e["cells"]:
                d = get_json("https://api.gbif.org/v1/occurrence/search?taxonKey=%s&decimalLatitude=%d,%d&decimalLongitude=%d,%d&hasCoordinate=true&limit=0%s"
                             % (e["key"], lat0, lat0 + 10, lon0, lon0 + 10, NOT_MACHINE))
                e["cells"][k] = int(d.get("count") or 0)
                changed = True
        if changed:
            _cells[sci] = e
            save(CELLS_FILE, _cells)
        need = max(5, e["total"] / 50000.0)
        return frozenset(c for c in set(cells) if e["cells"].get("%d,%d" % c, 0) >= need)


def clean_points(pts, tag, rng=None):
    """The cleaning applied to every track before it is written (and, on a copy, before
    individuals are ranked). pts: [[lon, lat, "YYYY-MM-DD"], ...] in time order.

    Geolocators only, first (so that the speed walk does not start from a wrong fix):
      a. Equinox: fixes within 21 days of 20 March and 22 September are dropped
         (light-level tags cannot give latitude around the equinoxes).
      b. Range: fixes whose latitude lies outside the species' known range (rng, from
         lat_range(); skipped when rng is None) are dropped.
    Acoustic tags only, first (rng is then the set of 10-degree cells from known_cells()):
      b'. Range: fixes in a cell where GBIF has too few records of the species (see
         known_cells) are dropped. A tag code heard far away is often another study's animal.
    All tags:
      c. Speed: walking in time order, a fix is dropped when reaching it from the last
         kept fix would need more than 1,800 km a day over a hop of more than 300 km
         (acoustic tags: more than 150 km a day over a hop of more than 150 km, or any
         hop of more than 500 km, however long it took).
         The earlier fix is kept; a run of dropped fixes ends at the first reachable fix.
    Geolocators only, last:
      d. Each remaining fix is replaced by the median longitude and median latitude of
         that animal's fixes within 2 days either side of it. A smoothed position is
         therefore a running median of published fixes, not a single published fix.

    Returns (points, {"speed": n, "equinox": n, "range": n, "smoothed": bool}), the counts
    being fixes dropped by each rule. No position is added; dates are never changed."""
    rec = {"speed": 0, "equinox": 0, "range": 0, "smoothed": False}
    geo = tag == "geolocator"
    if geo:
        rest = [p for p in pts if not near_equinox(p[2])]
        rec["equinox"] = len(pts) - len(rest)
        if rng is not None:
            inside = [p for p in rest if rng[0] <= p[1] <= rng[1]]
            rec["range"] = len(rest) - len(inside)
            rest = inside
        pts = rest
    km_day, min_hop = SPEED_KM_DAY, SPEED_MIN_HOP
    if tag == "acoustic":
        km_day, min_hop = ACOUSTIC_KM_DAY, ACOUSTIC_MIN_HOP
        if rng is not None:
            inside = [p for p in pts if cell_of(p[0], p[1]) in rng]
            rec["range"] = len(pts) - len(inside)
            pts = inside
    kept = []
    for p in pts:
        if kept:
            q = kept[-1]
            days = max(1, day_ordinal(p[2]) - day_ordinal(q[2]))
            hop = hav_km(q[0], q[1], p[0], p[1])
            if (hop > min_hop and hop / days > km_day) or (tag == "acoustic" and hop > ACOUSTIC_MAX_HOP):
                rec["speed"] += 1
                continue
        kept.append(p)
    if not geo:
        return kept, rec
    rest = kept
    rec["smoothed"] = True
    ords = [day_ordinal(p[2]) for p in rest]
    out = []
    lo = 0
    hi = 0
    n = len(rest)
    for i, p in enumerate(rest):
        while ords[i] - ords[lo] > SMOOTH_DAYS:
            lo += 1
        while hi + 1 < n and ords[hi + 1] - ords[i] <= SMOOTH_DAYS:
            hi += 1
        lons, lats = [], []
        for j in range(lo, hi + 1):
            x = rest[j][0]
            while x - p[0] > 180:
                x -= 360
            while x - p[0] < -180:
                x += 360
            lons.append(x)
            lats.append(rest[j][1])
        lon = _median(lons)
        if lon > 180:
            lon -= 360
        elif lon < -180:
            lon += 360
        out.append([round(lon, 3), round(_median(lats), 3), p[2]])
    return out, rec


def breaks_speed_rule(pts):
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        hop = hav_km(a[0], a[1], b[0], b[1])
        if hop > SPEED_MIN_HOP and hop / max(1, day_ordinal(b[2]) - day_ordinal(a[2])) > SPEED_KM_DAY:
            return True
    return False


def usable(pts, tag, rng=None):
    """Cleaned copy of a track if it is worth keeping, else None: at least MIN_FIXES fixes,
    not confined to 50 km, and for geolocators a movement clear of the method's error."""
    c, rec = clean_points(pts, tag, rng)
    if len(c) < MIN_FIXES:
        return None
    robust = None
    if tag == "geolocator":
        # Individuals are skipped, not repaired, when the rules leave something impossible
        # behind (the running median can pull two neighbours further apart than the
        # speed rule allows).
        if breaks_speed_rule(c):
            return None
        robust, noise = geolocator_signal(c)
        if robust < 1000 or robust < 3 * noise:
            return None
    st = track_stats(c)
    if st["maxKm"] < 25:
        return None
    if st["maxKm"] < 50:
        st = track_stats(c, exact=True)
        if st["maxKm"] < 50:
            return None
    # geolocator tracks are ranked on the distance between their monthly median positions:
    # ranking on the raw extent would favour the tracks with the wildest errors
    st["score"] = (robust if robust is not None else st["maxKm"]) * (0.5 + 0.5 * min(st["span"], 365) / 365.0)
    st["pts"] = c
    st["rec"] = rec
    return st


def track_stats(pts, exact=False):
    return {
        "n": len(pts),
        "from": pts[0][2] if pts else None,
        "to": pts[-1][2] if pts else None,
        "span": (day_ordinal(pts[-1][2]) - day_ordinal(pts[0][2])) if pts else 0,
        "maxKm": max_extent_km(pts) if exact else extent_estimate_km(pts),
    }


# ---------------------------------------------------------------- taxonomy
TAXA_FILE = os.path.join(CACHE, "taxa.json")
_taxa = None
TAXA_READONLY = False   # worker processes: look up, but leave saving to the parent
NEW_TAXA = {}


def taxa_merge(new):
    """Parent process: fold worker lookups into the cache file."""
    global _taxa
    if not new:
        return
    with _taxlock:
        if _taxa is None:
            _taxa = load(TAXA_FILE, {})
        _taxa.update(new)
        save(TAXA_FILE, _taxa)

GROUPS = {
    "Aves": "birds", "Mammalia": "mammals", "Insecta": "insects", "Amphibia": "amphibians",
    "Squamata": "reptiles", "Testudines": "reptiles", "Crocodylia": "reptiles", "Reptilia": "reptiles",
    "Elasmobranchii": "fishes", "Actinopterygii": "fishes", "Teleostei": "fishes", "Holocephali": "fishes",
    "Petromyzonti": "fishes", "Chondrichthyes": "fishes", "Cephalaspidomorphi": "fishes", "Myxini": "fishes",
    "Dipneusti": "fishes", "Coelacanthi": "fishes", "Chondrostei": "fishes",
}
FISH_ORDERS = ("iformes",)


_taxlock = threading.RLock()


def taxon(name):
    with _taxlock:
        return _taxon(name)


def _taxon(name):
    """GBIF backbone match for a name. Cached. Returns dict or None."""
    global _taxa
    if _taxa is None:
        _taxa = load(TAXA_FILE, {})
    name = " ".join(name.strip().split())
    if name in _taxa:
        return _taxa[name]
    res = None
    try:
        m = get_json("https://api.gbif.org/v1/species/match?verbose=false&name=" + urllib.parse.quote(name))
        if m.get("matchType") in ("EXACT", "FUZZY") and m.get("rank") in ("SPECIES", "SUBSPECIES", "VARIETY", "FORM") and m.get("confidence", 0) >= 90:
            key = m.get("acceptedUsageKey") or m.get("usageKey")
            sp_key = m.get("speciesKey") or key
            u = get_json("https://api.gbif.org/v1/species/%s" % sp_key)
            if u.get("taxonomicStatus") not in (None, "ACCEPTED") and u.get("acceptedKey"):
                u = get_json("https://api.gbif.org/v1/species/%s" % u["acceptedKey"])
                if u.get("rank") != "SPECIES" and u.get("speciesKey"):
                    u = get_json("https://api.gbif.org/v1/species/%s" % u["speciesKey"])
            cls = u.get("class") or m.get("class") or ""
            order = u.get("order") or m.get("order") or ""
            group = GROUPS.get(cls)
            if not group:
                group = "fishes" if (u.get("phylum") == "Chordata" and order.endswith("iformes") and not cls) else "other"
            res = {
                "key": u.get("key"), "sci": u.get("canonicalName") or u.get("species"),
                "class": cls, "order": order, "family": u.get("family"),
                "group": group, "en": None,
            }
            try:
                v = get_json("https://api.gbif.org/v1/species/%s/vernacularNames?limit=200" % u["key"])
                names = [x["vernacularName"] for x in v.get("results", []) if x.get("language") == "eng"]
                if names:
                    # most frequent English name across sources, ties to the first seen
                    cnt = {}
                    for n in names:
                        k = n.strip().lower()
                        cnt[k] = cnt.get(k, 0) + 1
                    best = sorted(cnt.items(), key=lambda kv: -kv[1])[0][0]
                    res["en"] = " ".join(w[:1].upper() + w[1:] for w in best.split())
            except Exception:
                pass
    except Exception as e:
        print("taxon lookup failed", name, e)
        return None
    _taxa[name] = res
    if TAXA_READONLY:
        NEW_TAXA[name] = res
    else:
        save(TAXA_FILE, _taxa)
    return res
