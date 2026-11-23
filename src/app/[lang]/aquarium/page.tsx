import Link from "next/link";
import type { Metadata } from "next";
import { CODEX_IDS, codexIn } from "@/lib/codex";
import LifeNear from "@/components/near/LifeNear";
import SpecimenCard from "@/components/SpecimenCard";
import { toCard } from "@/lib/cards";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import type { Entry } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).aquarium;
  return { title: t.title, description: t.metaDesc };
}

// sharks before bony fish so a ray is never filed as "fish"; cephalopods before other molluscs
const GROUPS = ["Actinopterygii", "Elasmobranchii", "Sarcopterygii", "Mammalia", "Reptilia", "Amphibia", "Cephalopoda", "Mollusca", "Malacostraca", "Arthropoda", "Cnidaria", "Echinodermata"];
const ORDER = ["Elasmobranchii", "Sarcopterygii", "Actinopterygii", "Mammalia", "Reptilia", "Amphibia", "Cephalopoda", "Mollusca", "Malacostraca", "Arthropoda", "Cnidaria", "Echinodermata"];

const aquatic = (e: Entry) => e.shelves?.includes("ocean") || e.shelves?.includes("freshwater") || e.form === "Fish";
const groupOf = (e: Entry) => {
  const names = new Set(e.ancestors?.map((a) => a.name));
  return ORDER.find((g) => names.has(g)) ?? "other";
};

export default async function Aquarium({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ w?: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang);
  const t = T.aquarium;
  const { w } = await searchParams;
  const L = (p: string) => lp(lang, p);
  const all = codexIn(lang).filter((e) => aquatic(e) && !e.ancestors?.some((a) => a.name === "Aves"));
  const water = (e: Entry) => (w === "sea" ? e.shelves?.includes("ocean") || e.form === "Fish" && !e.shelves?.includes("freshwater") : w === "fresh" ? e.shelves?.includes("freshwater") : true);
  const list = all.filter(water);
  const animals = list.filter((e) => e.kingdom === "Animalia");
  const plants = list.filter((e) => e.kingdom !== "Animalia");
  const groups = [...GROUPS, "other"].map((g) => ({ g, items: animals.filter((e) => groupOf(e) === g) })).filter((x) => x.items.length);
  if (plants.length) groups.push({ g: "plants", items: plants });
  const tab = (key: string | undefined, label: string) => (
    <Link href={L(key ? `/aquarium?w=${key}` : "/aquarium")} className="chip" aria-pressed={w === key || (!w && !key)}>
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">{t.kicker}</p>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-4 max-w-[66ch] text-lg text-ink-2 leading-relaxed">{t.intro(all.length)}</p>

      <div className="mt-6 grid md:grid-cols-2 gap-3">
        <Link href={L("/checklists/fishes")} className="group flex items-center justify-between gap-4 border border-ink bg-card px-5 py-4 hover:bg-paper-2">
          <span className="font-display text-xl group-hover:text-moss">{t.everyFish}</span>
        </Link>
        <Link href={L("/me/dives")} className="group night flex items-center justify-between gap-4 px-5 py-4">
          <span className="font-display text-xl text-glow">{t.divers}</span>
        </Link>
      </div>

      <div className="mt-8">
        <LifeNear room="aquarium" codex={CODEX_IDS} radius={5} />
      </div>

      <div className="double-rule mt-8 pt-4 flex flex-wrap items-center gap-2">
        {tab(undefined, `${t.all} · ${all.length}`)}
        {tab("sea", t.sea)}
        {tab("fresh", t.fresh)}
        <span className="mx-2 text-ink-2/40" aria-hidden>|</span>
        {groups.map(({ g, items }) => (
          <a key={g} href={`#${g}`} className="text-sm hover:text-moss px-1">
            {t.groups[g]} <span className="text-ink-2">({items.length})</span>
          </a>
        ))}
      </div>

      {groups.map(({ g, items }) => (
        <section key={g} id={g} className="mt-12 scroll-mt-24">
          <div className="flex items-baseline justify-between border-b border-ink pb-2">
            <h2 className="font-display text-3xl">
              {t.groups[g]} {g !== "other" && g !== "plants" && <span className="latin text-lg text-ink-2">{g}</span>}
            </h2>
            {g === "Actinopterygii" && (
              <Link href={L("/checklists/fishes")} className="label text-moss hover:text-rust">
                {T.rooms.bestiary.everySpecies}
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-8 mt-5">
            {items.map((e) => (
              <SpecimenCard key={e.slug} e={toCard(e)} />
            ))}
          </div>
        </section>
      ))}

      <Link href={L("/aviary")} className="mt-14 inline-block link-ink">
        {t.waterbirds}
      </Link>
    </div>
  );
}
