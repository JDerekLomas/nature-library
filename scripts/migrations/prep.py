#!/usr/bin/env python3
"""Reads the raw downloads in data/raw/migrations/ and writes one normalised record per (source, species)
to data/raw/migrations/work/records.jsonl, plus work/prep-report.json (what was skipped and why).

Run from the project root, after fetch.mjs:   python3 scripts/migrations/prep.py
Needs pandas + pyarrow (parquet) and openpyxl (xlsx), the same as scripts/checklists/.
build-register.mjs runs this for you. Two supplements are PDFs and are read with poppler's `pdftotext`.

Every record: {src, sci, group, order, family, kinds[], hint, en, es, enSrc, esSrc}
Nothing here comes from memory: a species is written only if a downloaded file lists it as migratory.
"""
import csv, json, os, re, struct, subprocess, sys, site, collections

sys.path.append(site.getusersitepackages())  # so the script also works under `python3 -I`

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw", "migrations")
WORK = os.path.join(RAW, "work")
os.makedirs(WORK, exist_ok=True)

records = []
report = {"sources": {}, "skipped_sources": {}, "notes": {}}
BINOMIAL = re.compile(r"^[A-Z][a-z]+ [a-z][a-z-]+$")


def raw(*p):
    return os.path.join(RAW, *p)


def ws(s):
    """Collapse all whitespace (including non-breaking spaces) and trim."""
    return re.sub(r"[\s ]+", " ", "" if s is None else str(s)).strip()


def have(*paths):
    return all(os.path.exists(raw(p)) and os.path.getsize(raw(p)) > 0 for p in paths)


def add(src, sci, group, order="", family="", kinds=(), hint=None, en=None, es=None, enSrc=None, esSrc=None):
    records.append({
        "src": src, "sci": sci, "group": group, "order": order or "", "family": family or "",
        "kinds": list(kinds), "hint": hint,
        "en": en or None, "es": es or None, "enSrc": enSrc if en else None, "esSrc": esSrc if es else None,
    })


def source(key, files):
    """Decorator: run a source's parser only if its files are present; record the count or the failure."""
    def deco(fn):
        if not have(*files):
            report["skipped_sources"][key] = "raw file missing: " + ", ".join(f for f in files if not have(f))
            print(f"  {key}: SKIPPED (raw file missing)")
            return fn
        before = len(records)
        try:
            fn()
            report["sources"][key] = len(records) - before
            print(f"  {key}: {len(records) - before} records")
        except Exception as e:  # a broken source must not sink the others
            del records[before:]
            report["skipped_sources"][key] = f"parse error: {e!r}"
            print(f"  {key}: SKIPPED (parse error: {e!r})")
        return fn
    return deco


def xlsx_rows(path, sheet):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True)
    for row in wb[sheet].iter_rows(values_only=True):
        yield row
    wb.close()


# ───────────────────────── common names ─────────────────────────
# Birds: IOC World Bird List multilingual sheet (English + Spanish), then the repo's eBird/Clements list.
ioc = {}        # IOC scientific name -> (English, Spanish)
ioc_alias = {}  # a name used by another world list -> IOC species (only when unambiguous)
if have("ioc/Multiling_IOC_15.2.xlsx"):
    it = xlsx_rows(raw("ioc/Multiling_IOC_15.2.xlsx"), "List")
    head = [ws(c) for c in next(it)]
    c_sci = next(i for i, h in enumerate(head) if h.startswith("IOC_"))
    c_en, c_es = head.index("English"), head.index("Spanish")
    for r in it:
        if r[c_sci]:
            ioc[ws(r[c_sci])] = (ws(r[c_en]) or None, ws(r[c_es]) or None)
if ioc and have("ioc/IOC_15.2_vs_other_lists.xlsx"):
    it = xlsx_rows(raw("ioc/IOC_15.2_vs_other_lists.xlsx"), "IOC_15.2_vs_other_lists")
    head = [ws(c) for c in next(it)]
    c_rank = head.index("Rank")
    fam0 = next(i for i, h in enumerate(head) if h.startswith("Family "))
    name_cols = [i for i in range(4, fam0) if not head[i].startswith("Group")]
    cand = collections.defaultdict(set)
    for r in it:
        if ws(r[c_rank]) != "species" or not r[1]:
            continue
        target = ws(r[1])
        for i in name_cols:
            n = ws(r[i])
            if n and BINOMIAL.match(n) and n != target:
                cand[n].add(target)
    ioc_alias = {n: next(iter(t)) for n, t in cand.items() if len(t) == 1 and n not in ioc}

ebird = {}  # eBird/Clements scientific name -> (English, Spanish), from the repo's data/birds.json
try:
    for b in json.load(open(os.path.join(ROOT, "data", "birds.json"), encoding="utf-8"))["birds"]:
        ebird[b[0]] = (b[1] or None, b[2] or None)
except Exception as e:
    report["notes"]["birds.json"] = f"not read: {e!r}"

avonet_all = {}    # BirdLife name -> (order, family, migration code) for every bird in AVONET
bl_to_ebird = {}   # BirdLife name -> eBird name, where AVONET's crosswalk is one-to-one


def bird_names(sci):
    """(en, es, source key) for a bird's scientific name."""
    if sci in ioc:
        return (*ioc[sci], "ioc")
    if sci in ioc_alias:
        return (*ioc[ioc_alias[sci]], "ioc")
    if sci in ebird:
        return (*ebird[sci], "ebird")
    e = bl_to_ebird.get(sci)
    if e and e in ebird:
        return (*ebird[e], "ebird")
    return (None, None, None)


# Fishes and marine life: FishBase / SeaLifeBase species tables (English "FBname") and common-names tables (Spanish).
def fb_names(folder, key):
    """sci -> (en, es) for every species in a FishBase-style release; also returns the species and family frames."""
    import pandas as pd
    sp = pd.read_parquet(raw(folder, "species.parquet"), columns=["SpecCode", "Genus", "Species", "FBname", "FamCode", "AnaCat"])
    fam = pd.read_parquet(raw(folder, "families.parquet")).drop_duplicates("FamCode").set_index("FamCode")
    cn = pd.read_parquet(raw(folder, "comnames.parquet"), columns=["autoctr", "ComName", "SpecCode", "C_Code", "Language", "NameType", "PreferredName", "Rank", "Misspelling"])
    cn = cn[(cn.Language == "Spanish") & cn.ComName.notna()].copy()
    if "Misspelling" in cn:
        cn = cn[cn.Misspelling.fillna(0).astype(str).isin(["0", "0.0", "", "None", "False"])]
    # One Spanish name per species: the name FishBase marks preferred, else the FAO name, else the AFS name,
    # else the best-ranked vernacular; ties go to the name recorded for Spain (country 724), then the oldest record.
    typ = cn.NameType.fillna("").str.strip()
    cn["p_pref"] = (cn.PreferredName.fillna(0).astype(int) != 1).astype(int)
    cn["p_type"] = typ.map(lambda t: 0 if t == "FAO" else 1 if t == "AFS" else 2 if t == "Vernacular" else 3)
    cn["p_rank"] = cn.Rank.fillna(9).astype(int)
    cn["p_es"] = (cn.C_Code.astype(str).str.strip() != "724").astype(int)
    cn = cn.sort_values(["SpecCode", "p_pref", "p_type", "p_rank", "p_es", "autoctr"]).drop_duplicates("SpecCode")
    es = dict(zip(cn.SpecCode, cn.ComName.map(ws)))
    names = {}
    for r in sp.itertuples():
        sci = ws(f"{r.Genus} {r.Species}")
        en = ws(r.FBname) if isinstance(r.FBname, str) else ""
        names[sci] = (en or None, es.get(r.SpecCode) or None)
    return sp, fam, names


fb_sp = fb_fam = slb_sp = slb_fam = None
fb_name, slb_name = {}, {}
if have("fishbase/species.parquet", "fishbase/families.parquet", "fishbase/comnames.parquet"):
    fb_sp, fb_fam, fb_name = fb_names("fishbase", "fishbase")
if have("sealifebase/species.parquet", "sealifebase/families.parquet", "sealifebase/comnames.parquet"):
    slb_sp, slb_fam, slb_name = fb_names("sealifebase", "sealifebase")

# Mammals, reptiles and amphibians: English names from the repo's own checklists (Mammal Diversity Database; Catalogue of Life).
mdd, coln, cola = {}, {}, {}
amph_taxon = {}  # amphibian name -> (order, family) in the repo's checklist
for fname, store in (("mammals.json", mdd), ("reptiles.json", coln), ("amphibians.json", cola)):
    try:
        for s in json.load(open(os.path.join(ROOT, "data", "checklists", fname), encoding="utf-8"))["species"]:
            if s[2]:
                store[s[0]] = s[2]
            if store is cola:
                amph_taxon[s[0]] = (s[4], s[3])
    except Exception as e:
        report["notes"][fname] = f"not read: {e!r}"


def other_names(sci, group, own_en=None, own_src=None):
    """(en, es, enSrc, esSrc) for a non-bird, non-fish species."""
    s_en, s_es = slb_name.get(sci, (None, None))
    en = enSrc = None
    if group == "mammals" and sci in mdd:
        en, enSrc = mdd[sci], "mdd"
    elif s_en:
        en, enSrc = s_en, "sealifebase"
    elif group == "reptiles" and sci in coln:
        en, enSrc = coln[sci], "col"
    elif group == "amphibians" and sci in cola:
        en, enSrc = cola[sci], "col"
    elif own_en:
        en, enSrc = own_en, own_src
    return en, s_es, enSrc, ("sealifebase" if s_es else None)


def fish_names(sci):
    en, es = fb_name.get(sci, (None, None))
    return en, es, ("fishbase" if en else None), ("fishbase" if es else None)


# ───────────────────────── 1. AVONET (birds) ─────────────────────────
@source("avonet", ["avonet/AVONET_Supplementary_dataset_1.xlsx"])
def _avonet():
    f = raw("avonet/AVONET_Supplementary_dataset_1.xlsx")
    it = xlsx_rows(f, "BirdLife-eBird crosswalk")
    next(it)
    for r in it:
        if r[0] and r[1] and ws(r[2]).startswith("1BL to 1eBird"):
            bl_to_ebird[ws(r[0])] = ws(r[1])
    it = xlsx_rows(f, "AVONET1_BirdLife")
    head = [ws(c) for c in next(it)]
    c = {h: head.index(h) for h in ("Species1", "Family1", "Order1", "Migration")}
    codes = collections.Counter()
    for r in it:
        sci = ws(r[c["Species1"]])
        if not sci:
            continue
        mig = ws(r[c["Migration"]])
        codes[mig] += 1
        avonet_all[sci] = (ws(r[c["Order1"]]), ws(r[c["Family1"]]), mig)
    for sci, (order, family, mig) in avonet_all.items():
        if mig not in ("2", "3"):
            continue
        en, es, ns = bird_names(sci)
        add("avonet", sci, "birds", order, family, ["full" if mig == "3" else "partial"], hint="Aves", en=en, es=es, enSrc=ns, esSrc=ns)
    report["notes"]["avonet_migration_codes"] = dict(codes)


# ───────────────────────── 2. FishBase (fishes) ─────────────────────────
FB_KINDS = ["anadromous", "catadromous", "amphidromous", "potamodromous", "oceanodromous", "limnodromous", "diadromous", "oceano-estuarine"]


def fb_like(key, sp, fam, group_of):
    seen = collections.Counter()
    uncertain = []
    for r in sp.itertuples():
        a = ws(r.AnaCat).lower() if isinstance(r.AnaCat, str) else ""
        seen[a or "(blank)"] += 1
        if not a or a in ("non-migratory", "unknown"):
            continue
        sci = ws(f"{r.Genus} {r.Species}")
        if a.endswith("?"):
            uncertain.append(f"{sci} ({a})")
            continue
        if r.FamCode not in fam.index or not BINOMIAL.match(sci):
            report["notes"].setdefault(key + "_skipped", []).append(sci)
            continue
        F = fam.loc[r.FamCode]
        group = group_of(F)
        if group == "fishes":
            en, es, a_, b_ = fish_names(sci)
        else:
            en, es, a_, b_ = other_names(sci, group)
        add(key, sci, group, ws(F.Order), ws(F.Family), [a], hint={"mammals": "Mammalia"}.get(group), en=en, es=es, enSrc=a_, esSrc=b_)
    report["notes"][key + "_AnaCat_values"] = dict(seen)
    report["notes"][key + "_uncertain_left_out"] = uncertain


@source("fishbase", ["fishbase/species.parquet", "fishbase/families.parquet", "fishbase/comnames.parquet"])
def _fishbase():
    fb_like("fishbase", fb_sp, fb_fam, lambda F: "fishes")


@source("sealifebase", ["sealifebase/species.parquet", "sealifebase/families.parquet", "sealifebase/comnames.parquet"])
def _sealifebase():
    def group_of(F):
        if ws(F.Order) in ("Testudines", "Crocodilia", "Squamata"):  # SeaLifeBase leaves the turtles' class "Not assigned"
            return "reptiles"
        return {"Mammalia": "mammals", "Reptilia": "reptiles", "Aves": "birds", "Insecta": "insects", "Amphibia": "amphibians"}.get(ws(F.Class), "other")
    fb_like("sealifebase", slb_sp, slb_fam, group_of)


# ───────────────────────── 4a. Mammals: Gnanadesikan, Pearse & Shaw 2017 ─────────────────────────
@source("gnanadesikan2017", ["gnanadesikan2017/mammals_data.csv"])
def _gnan():
    TYPE = {"B": "breeding", "R": "refuge", "T": "tracking"}
    left_out = []
    for r in csv.DictReader(open(raw("gnanadesikan2017/mammals_data.csv"), encoding="utf-8-sig")):
        if r["Movement"].strip() != "M":
            continue
        sci = ws(f"{r['Genus']} {r['Species']}")
        if not BINOMIAL.match(sci):
            left_out.append(sci)
            continue
        kinds = [TYPE[c] for c in r["Migratory type"].strip() if c in TYPE]
        own = ws(r["Common name"].split(",")[0]) or None
        en, es, a_, b_ = other_names(sci, "mammals", own, "gnanadesikan2017")
        add("gnanadesikan2017", sci, "mammals", r["Order"].strip().capitalize(), r["Family"].strip().capitalize(), kinds, hint="Mammalia", en=en, es=es, enSrc=a_, esSrc=b_)
    report["notes"]["gnanadesikan2017_left_out"] = left_out


# ───────────────────────── 4b. Mammals: Soriano-Redondo et al. 2020 ─────────────────────────
@source("soriano2020", ["soriano2020/41467_2020_19256_MOESM4_ESM.csv"])
def _soriano():
    for r in csv.DictReader(open(raw("soriano2020/41467_2020_19256_MOESM4_ESM.csv"), encoding="latin-1")):
        # Birds in this file are coded from Eyres et al. 2017, not from AVONET; only its mammal coding is used here.
        if r["Class"].strip() != "Mammal" or r["Mig_bi"].strip() != "1":
            continue
        sci = ws(r["animal"].replace("_", " "))
        if not BINOMIAL.match(sci):
            continue
        en, es, a_, b_ = other_names(sci, "mammals")
        add("soriano2020", sci, "mammals", r["order"].strip(), r["family"].strip(), [], hint="Mammalia", en=en, es=es, enSrc=a_, esSrc=b_)


# ───────────────────────── 4c. Bats: Bisson, Safi & Holland 2009 ─────────────────────────
@source("bisson2009", ["bisson2009/pone.0007504.s001.doc"])
def _bisson():
    txt = raw("bisson2009/pone.0007504.s001.txt")
    if not os.path.exists(txt):  # .doc -> text with macOS textutil (antiword works too: antiword file.doc > file.txt)
        subprocess.run(["textutil", "-convert", "txt", "-output", txt, raw("bisson2009/pone.0007504.s001.doc")], check=True)
    lines = [ws(l) for l in open(txt, encoding="utf-8", errors="replace")]
    lines = [l for l in lines if l]
    i = lines.index("Roost") + 1
    codes = collections.Counter()
    KIND = {"1": "regional", "2": "long-distance"}
    while i + 3 < len(lines):  # four lines per bat: species, migration, tropical/temperate, roost
        sci = lines[i]
        if not re.match(r"^[A-Z][a-z]+ [a-z]+$", sci):
            break
        mig = lines[i + 1]
        codes[mig] += 1
        if mig in KIND:
            en, es, a_, b_ = other_names(sci, "mammals")
            add("bisson2009", sci, "mammals", "Chiroptera", "Vespertilionidae", [KIND[mig]], hint="Mammalia", en=en, es=es, enSrc=a_, esSrc=b_)
        i += 4
    report["notes"]["bisson2009_migration_codes"] = dict(codes)
    if sum(codes.values()) < 300:
        raise ValueError(f"only {sum(codes.values())} rows parsed from the bat table")


# ───────────────────────── 4d. Dragonflies and damselflies: Hedlund et al. 2026 ─────────────────────────
@source("hedlund2026", ["hedlund2026/BRV-101-2134-s002.xlsx"])
def _hedlund():
    possible = []
    for n, r in enumerate(xlsx_rows(raw("hedlund2026/BRV-101-2134-s002.xlsx"), "All")):
        if n < 2 or not r[2] or not r[3]:
            continue
        sci = ws(f"{ws(r[2])} {ws(r[3])}")
        status = ws(r[4])
        if not BINOMIAL.match(sci):
            continue
        if status != "Migrant":
            possible.append(sci)
            continue
        kinds = []
        if ws(r[6]) == "1":
            kinds.append("multigenerational")
        if ws(r[5]) == "1":
            kinds.append("altitudinal")
        add("hedlund2026", sci, "insects", "Odonata", ws(r[1]), kinds, hint="Insecta")
    report["notes"]["hedlund2026_possible_migrants_left_out"] = possible


# ───────────────────────── 4e. Flies: Hawkes, Menz & Wotton 2025 ─────────────────────────
@source("hawkes2025", ["hawkes2025/BRV-100-1635-s001.xlsx"])
def _hawkes():
    import openpyxl
    wb = openpyxl.load_workbook(raw("hawkes2025/BRV-100-1635-s001.xlsx"), read_only=True)
    sheet = next(s for s in wb.sheetnames if s.startswith("Table S3"))
    fam, not_species, seen = None, [], set()
    for n, r in enumerate(wb[sheet].iter_rows(values_only=True)):
        if n < 2:
            continue
        if ws(r[0]):
            fam = ws(r[0])
            continue
        s = ws(r[1])
        if not s:
            continue
        m = re.match(r"^([A-Z][a-z]+ [a-z][a-z-]+)(?: [A-Z][A-Za-z.]*)?$", s)
        if not m or m.group(1).split()[1] in ("sp", "spp"):
            not_species.append(f"{fam}: {s}")
            continue
        sci = m.group(1)
        if sci in seen:
            continue
        seen.add(sci)
        add("hawkes2025", sci, "insects", "Diptera", fam, [], hint="Insecta")
    wb.close()
    report["notes"]["hawkes2025_not_identified_to_species_left_out"] = not_species


# ───────────────────────── 4f. Butterflies: Chowdhury 2023 (Zenodo) ─────────────────────────
@source("chowdhury2023", ["butterflies_chowdhury2023/zip_central_directory.bin"])
def _chowdhury():
    b = open(raw("butterflies_chowdhury2023/zip_central_directory.bin"), "rb").read()
    p, names = 0, []
    while b[p:p + 4] == b"PK\x01\x02":
        nl, el, cl = struct.unpack("<HHH", b[p + 28:p + 34])
        names.append(b[p + 46:p + 46 + nl].decode("utf-8", "replace"))
        p += 46 + nl + el + cl
    seasons = collections.defaultdict(set)
    odd = []
    for n in names:
        m = re.search(r"/Binary_S([1-4])([A-Z][a-z]+)_([a-z-]+)\.tif$", n)
        if m:
            seasons[f"{m.group(2)} {m.group(3)}"].add(m.group(1))
        elif n.endswith(".tif"):
            odd.append(n)
    for sci in sorted(seasons):
        add("chowdhury2023", sci, "insects", "Lepidoptera", "", [], hint="Insecta")
    report["notes"]["chowdhury2023_files_in_zip"] = len(names)
    report["notes"]["chowdhury2023_unparsed_rasters"] = odd


# ───────────────────────── 4g. Butterflies: Li et al. 2026 (Zenodo) ─────────────────────────
@source("li2026", ["li2026/species_and_season_tables.zip"])
def _li():
    import io, zipfile
    z = zipfile.ZipFile(raw("li2026/species_and_season_tables.zip"))
    member = next(n for n in z.namelist() if n.endswith("/species_table_all.csv") or n == "species_table_all.csv")
    roles, not_binomial = collections.Counter(), []
    for r in csv.DictReader(io.TextIOWrapper(z.open(member), encoding="utf-8-sig")):
        role = ws(r["role"])
        roles[role] += 1
        if role != "migratory":  # the other rows are the non-migratory congeners the study compares them with
            continue
        sci = ws(r["species"])
        if not BINOMIAL.match(sci):
            not_binomial.append(sci)
            continue
        add("li2026", sci, "insects", "Lepidoptera", ws(r["family"]), [], hint="Insecta")
    report["notes"]["li2026_roles"] = dict(roles)
    report["notes"]["li2026_not_binomial_left_out"] = not_binomial
    if roles["migratory"] < 400:
        raise ValueError(f"only {roles['migratory']} migratory rows in the butterfly table")


def pdf_text(rel):
    """Text of a PDF supplement, laid out as on the page (poppler's pdftotext); converted once and kept beside the PDF."""
    txt = raw(rel[:-4] + ".txt")
    if not os.path.exists(txt) or os.path.getsize(txt) == 0:
        subprocess.run(["pdftotext", "-layout", raw(rel), txt], check=True)
    return open(txt, encoding="utf-8", errors="replace").read().split("\n")


# ───────────────────────── 4h. Night-flying insects over the Bohai Strait: Zhou et al. 2023 ─────────────────────────
@source("zhou2023", ["zhou2023/sciadv.ade9341_sm.pdf"])
def _zhou():
    lines = pdf_text("zhou2023/sciadv.ade9341_sm.pdf")
    a = next(i for i, l in enumerate(lines) if l.strip().startswith("Table S1"))
    b = next(i for i, l in enumerate(lines) if l.strip().startswith("Table S2"))
    # The table runs over three pages in two columns: numbers 1 to 56 down the left, 57 to 98 down the right.
    left, right, split = [], [], None
    for l in lines[a + 1:b]:
        if "Latin name" in l:
            split = l.index("No.", l.index("No.") + 3) - 2
            continue
        if split is None:
            continue
        left.append(l[:split])
        right.append(l[split:])
    ENTRY = re.compile(r"^\s*(\d{1,2})\s+([A-Z][a-z]+)\s+([a-z][a-z-]+)(?:\s+([a-z]+))?")
    order = family = ""
    numbers, seen, subspecies = [], set(), []
    for cell in left + right:
        t = ws(cell)
        m = ENTRY.match(cell)
        if m:
            numbers.append(int(m.group(1)))
            sci = f"{m.group(2)} {m.group(3)}"
            if m.group(4):
                subspecies.append(f"{sci} {m.group(4)}")
            if sci not in seen and BINOMIAL.match(sci):
                seen.add(sci)
                add("zhou2023", sci, "insects", order, family, [], hint="Insecta")
        elif re.match(r"^[A-Z][a-z]+(ptera|ata)$", t):
            order, family = t, ""
        elif re.match(r"^[A-Z][a-z]+idae$", t):
            family = t
    if numbers != list(range(1, 99)):
        raise ValueError(f"Table S1 should number its species 1 to 98; read {len(numbers)}: {numbers[:5]}…{numbers[-5:]}")
    report["notes"]["zhou2023_rows"] = len(numbers)
    report["notes"]["zhou2023_subspecies_read_as_their_species"] = subspecies


# ───────────────────────── 4i. Marine mammals, sea turtles and fishes: Dunn et al. 2019 ─────────────────────────
@source("dunn2019", ["dunn2019/rspb20191472supp1.pdf"])
def _dunn():
    lines = pdf_text("dunn2019/rspb20191472supp1.pdf")
    a = next(i for i, l in enumerate(lines) if l.strip().startswith("Appendix 2"))
    b = next(i for i, l in enumerate(lines) if l.strip().startswith("Appendix 3"))
    # Only the row number, family and scientific name are read. The table's other columns (common name,
    # CMS annex, Red List status) are not read and nothing from them reaches the register.
    ROW = re.compile(r"^\s*(\d{1,3})\s+([A-Z][a-z]+)\s+([A-Z][a-z]+)\s+([a-z][a-z-]+)(?=\s|$)")
    tables = []  # the numbering starts again at 1 for each of the four lists
    for l in lines[a:b]:
        m = ROW.match(l)
        if not m:
            continue
        n = int(m.group(1))
        if n == 1:
            tables.append([])
        if not tables or n != len(tables[-1]) + 1:
            raise ValueError(f"species list out of sequence at: {ws(l)[:80]}")
        tables[-1].append((m.group(2), f"{m.group(3)} {m.group(4)}"))
    sizes = [len(t) for t in tables]
    if len(tables) != 4 or sizes[0] < 90 or sizes[1] < 300 or sizes[2] != 7 or sizes[3] < 400:
        raise ValueError(f"expected four lists (marine mammals, seabirds, sea turtles, fishes); read {sizes}")
    mammals, seabirds, turtles, fishes = tables
    if not all(f in ("Cheloniidae", "Dermochelyidae") for f, _ in turtles) or not any(f == "Balaenopteridae" for f, _ in mammals):
        raise ValueError("the four lists are not in the expected order")
    for fam, sci in mammals:
        en, es, a_, b_ = other_names(sci, "mammals")
        add("dunn2019", sci, "mammals", "", fam, [], hint="Mammalia", en=en, es=es, enSrc=a_, esSrc=b_)
    for fam, sci in turtles:
        en, es, a_, b_ = other_names(sci, "reptiles")
        add("dunn2019", sci, "reptiles", "Testudines", fam, [], en=en, es=es, enSrc=a_, esSrc=b_)
    # Fishes rest on FishBase: a fish FishBase marks 'non-migratory' is left out, and the FishBase order and family
    # are used wherever FishBase has the name as Dunn et al. spell it.
    fb = {}
    if fb_sp is not None:
        for r in fb_sp.itertuples():
            fb[ws(f"{r.Genus} {r.Species}")] = (r.FamCode, ws(r.AnaCat).lower() if isinstance(r.AnaCat, str) else "")
    contradicted, not_in_fishbase = [], []
    for fam, sci in fishes:
        order = ""
        if sci in fb:
            code, ana = fb[sci]
            if ana == "non-migratory":
                contradicted.append(sci)
                continue
            if code in fb_fam.index:
                order, fam = ws(fb_fam.loc[code].Order), ws(fb_fam.loc[code].Family)
        else:
            not_in_fishbase.append(sci)
        en, es, a_, b_ = fish_names(sci)
        add("dunn2019", sci, "fishes", order, fam, [], en=en, es=es, enSrc=a_, esSrc=b_)
    # Birds rest on AVONET, which codes every species; the seabird list takes in nearly every seabird, so it is not used.
    report["notes"]["dunn2019_rows"] = {"marine mammals": len(mammals), "seabirds (not used)": len(seabirds), "sea turtles": len(turtles), "fishes": len(fishes)}
    report["notes"]["dunn2019_seabirds_not_used"] = {
        "rows": len(seabirds),
        "avonet_migratory": sum(1 for _, n in seabirds if avonet_all.get(n, ("", "", ""))[2] in ("2", "3")),
        "avonet_sedentary": sorted(n for _, n in seabirds if avonet_all.get(n, ("", "", ""))[2] == "1"),
        "name_not_in_avonet": sorted(n for _, n in seabirds if n not in avonet_all),
    }
    report["notes"]["dunn2019_fishes_fishbase_marks_non_migratory_left_out"] = contradicted
    report["notes"]["dunn2019_fish_names_not_spelt_as_in_fishbase"] = not_in_fishbase


# ───────────────────────── 4j. European amphibians: Trochet et al. 2014 ─────────────────────────
@source("trochet2014", ["trochet2014/biodiversity_data_journal-2-e4123-s001.xlsx"])
def _trochet():
    import openpyxl
    wb = openpyxl.load_workbook(raw("trochet2014/biodiversity_data_journal-2-e4123-s001.xlsx"), read_only=True, data_only=True)
    rows = list(wb[wb.sheetnames[0]].iter_rows(values_only=True))
    wb.close()
    h = next(i for i, r in enumerate(rows) if ws(r[0]) == "Species")
    head = [ws(c) for c in rows[h]]
    FLAGS = ["Migration stage adult", "Migration stage during breeding season"]
    DISTANCES = ["Mean migration distance", "Maximum migration distance", "Minimal migration distance"]
    col = {name: head.index(name) for name in FLAGS + DISTANCES}

    def number(v):
        try:
            return float(ws(v)) > 0
        except ValueError:
            return False

    no_record, flagged_only, distance_only = [], [], []
    for r in rows[h + 1:]:
        sci = ws(r[0])
        if not BINOMIAL.match(sci):
            continue
        flag = any(ws(r[col[f]]) == "1" for f in FLAGS)
        dist = any(number(r[col[d]]) for d in DISTANCES)
        if not flag and not dist:
            no_record.append(sci)
            continue
        (flagged_only if not dist else distance_only if not flag else []).append(sci)
        order, family = amph_taxon.get(sci, ("", ""))
        en, es, a_, b_ = other_names(sci, "amphibians")
        add("trochet2014", sci, "amphibians", order, family, [], hint="Amphibia", en=en, es=es, enSrc=a_, esSrc=b_)
    report["notes"]["trochet2014_no_migration_recorded_left_out"] = no_record
    report["notes"]["trochet2014_entered_on_a_migration_flag_alone"] = flagged_only
    report["notes"]["trochet2014_entered_on_a_migration_distance_alone"] = distance_only


# ───────────────────────── write ─────────────────────────
with open(os.path.join(WORK, "records.jsonl"), "w", encoding="utf-8") as fo:
    for r in records:
        fo.write(json.dumps(r, ensure_ascii=False) + "\n")
report["notes"]["name_tables"] = {"ioc": len(ioc), "ioc_alias": len(ioc_alias), "ebird": len(ebird), "fishbase": len(fb_name), "sealifebase": len(slb_name), "mdd": len(mdd), "col_reptiles": len(coln), "col_amphibians": len(cola)}
json.dump(report, open(os.path.join(WORK, "prep-report.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"  {len(records)} records -> {os.path.relpath(os.path.join(WORK, 'records.jsonl'), ROOT)}")
