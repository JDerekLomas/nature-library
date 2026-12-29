// Downloads every raw file the Migrations register is built from into data/raw/migrations/ (gitignored).
// Run: node scripts/migrations/fetch.mjs [--force]
// A file that is already there is kept unless --force is given. Total download is about 70 MB.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const RAW = path.join(ROOT, "data/raw/migrations");
const UA = { "User-Agent": process.env.MIGRATIONS_UA || "NatureLibrary/0.1 (https://thenaturelibrary.org)" };
const PLAIN_UA = { "User-Agent": "register-builder/1.0" }; // the sources added 2026-12-29 are fetched under a generic name
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HF = "https://huggingface.co/datasets/cboettig/fishbase/resolve/main/data";
const PMC = "https://pmc-oa-opendata.s3.amazonaws.com";
export const BUTTERFLY_ZIP = "https://zenodo.org/api/records/10029917/files/SuitabilityMaps_MigratorySpecies.zip/content";

// [path under data/raw/migrations, url, request headers (optional)]
export const FILES = [
  ["avonet/AVONET_Supplementary_dataset_1.xlsx", "https://ndownloader.figshare.com/files/34480856"],
  ["ioc/Multiling_IOC_15.2.xlsx", "https://worldbirdnames.org/Multiling%20IOC%2015.2.xlsx"],
  ["ioc/IOC_15.2_vs_other_lists.xlsx", "https://www.worldbirdnames.org/IOC_15.2_vs_other_lists.xlsx"],
  ["fishbase/species.parquet", `${HF}/fb/v25.04/parquet/species.parquet`],
  ["fishbase/families.parquet", `${HF}/fb/v25.04/parquet/families.parquet`],
  ["fishbase/comnames.parquet", `${HF}/fb/v25.04/parquet/comnames.parquet`],
  ["sealifebase/species.parquet", `${HF}/slb/v25.04/parquet/species.parquet`],
  ["sealifebase/families.parquet", `${HF}/slb/v25.04/parquet/families.parquet`],
  ["sealifebase/comnames.parquet", `${HF}/slb/v25.04/parquet/comnames.parquet`],
  ["gnanadesikan2017/mammals_data.csv", "https://zenodo.org/api/records/4950530/files/mammals_data.csv/content"],
  ["gnanadesikan2017/README.txt", "https://zenodo.org/api/records/4950530/files/README.txt/content"],
  ["soriano2020/41467_2020_19256_MOESM4_ESM.csv", `${PMC}/PMC7673136.1/41467_2020_19256_MOESM4_ESM.csv`],
  ["bisson2009/pone.0007504.s001.doc", `${PMC}/PMC2759287.1/pone.0007504.s001.doc`],
  ["hedlund2026/BRV-101-2134-s002.xlsx", `${PMC}/PMC13542366.1/BRV-101-2134-s002.xlsx`],
  ["hawkes2025/BRV-100-1635-s001.xlsx", `${PMC}/PMC12227794.1/BRV-100-1635-s001.xlsx`],
  ["li2026/species_and_season_tables.zip", "https://zenodo.org/api/records/25508827/files/species_and_season_tables.zip/content", PLAIN_UA],
  ["li2026/README.md", "https://zenodo.org/api/records/25508827/files/README.md/content", PLAIN_UA],
  ["zhou2023/sciadv.ade9341_sm.pdf", `${PMC}/PMC9897670.1/sciadv.ade9341_sm.pdf`, PLAIN_UA],
  ["dunn2019/rspb20191472supp1.pdf", `${PMC}/PMC6784718.1/rspb20191472supp1.pdf`, PLAIN_UA],
  ["trochet2014/biodiversity_data_journal-2-e4123-s001.xlsx", `${PMC}/PMC4237922.1/biodiversity_data_journal-2-e4123-s001.xlsx`, PLAIN_UA],
];

async function get(url, headers = {}, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...headers }, redirect: "follow" });
      if (r.ok) return r;
      last = new Error(`HTTP ${r.status} ${url}`);
    } catch (e) {
      last = e;
    }
    await sleep(3000 * (i + 1));
  }
  throw last;
}

async function download(rel, url, force, headers) {
  const out = path.join(RAW, rel);
  if (!force && fs.existsSync(out) && fs.statSync(out).size > 0) return "kept";
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const r = await get(url, headers);
  if (headers) await sleep(1000); // one request a second to the hosts of the newer sources
  const tmp = out + ".part";
  const ws = fs.createWriteStream(tmp);
  for await (const chunk of r.body) if (!ws.write(chunk)) await new Promise((res) => ws.once("drain", res));
  await new Promise((res, rej) => ws.end((e) => (e ? rej(e) : res())));
  fs.renameSync(tmp, out);
  return `${fs.statSync(out).size} bytes`;
}

// The butterfly dataset is one 115 MB zip of map rasters; only its file list is needed (one raster per
// species and season), so read just the zip's central directory with two HTTP range requests.
async function butterflyIndex(force) {
  const out = path.join(RAW, "butterflies_chowdhury2023/zip_central_directory.bin");
  if (!force && fs.existsSync(out) && fs.statSync(out).size > 0) return "kept";
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tail = Buffer.from(await (await get(BUTTERFLY_ZIP, { Range: "bytes=-65536" })).arrayBuffer());
  const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("butterfly zip: end-of-central-directory record not found");
  const size = tail.readUInt32LE(eocd + 12);
  const offset = tail.readUInt32LE(eocd + 16);
  const cd = Buffer.from(await (await get(BUTTERFLY_ZIP, { Range: `bytes=${offset}-${offset + size - 1}` })).arrayBuffer());
  if (cd.length !== size || cd.readUInt32LE(0) !== 0x02014b50) throw new Error("butterfly zip: bad central directory");
  fs.writeFileSync(out, cd);
  return `${cd.length} bytes`;
}

export async function fetchAll({ force = false } = {}) {
  const failed = [];
  for (const [rel, url, headers] of FILES) {
    try {
      console.log(`  ${rel}: ${await download(rel, url, force, headers)}`);
    } catch (e) {
      console.log(`  ${rel}: FAILED (${e.message})`);
      failed.push(rel);
    }
  }
  try {
    console.log(`  butterflies_chowdhury2023/zip_central_directory.bin: ${await butterflyIndex(force)}`);
  } catch (e) {
    console.log(`  butterflies_chowdhury2023/zip_central_directory.bin: FAILED (${e.message})`);
    failed.push("butterflies_chowdhury2023/zip_central_directory.bin");
  }
  return failed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const failed = await fetchAll({ force: process.argv.includes("--force") });
  if (failed.length) {
    console.error(`${failed.length} download(s) failed; the sources they belong to will be left out.`);
    process.exitCode = 1;
  }
}
