"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { rarityOf, RARITY_TONE, type Group } from "@/lib/me/naturalist";
import { speciesHref } from "@/lib/me/taxa";

export interface CardTaxon {
  inat_id: number | null;
  sci: string;
  common: string | null;
  slug?: string | null;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn?: string | null;
}

/** A species in the reader's collection, framed by its rarity like a collector's card. */
export default function CollectionCard({
  s,
  first,
  times,
  no,
  photo,
}: {
  s: CardTaxon;
  first?: string;
  times?: number;
  no?: number;
  photo?: string | null;
}) {
  const lang = useLang();
  const t = useT().me;
  const rarity = rarityOf(s.observations);
  const tone = RARITY_TONE[rarity];
  const legendary = rarity === "legendary" || rarity === "rare";
  return (
    <Link href={lp(lang, speciesHref({ slug: s.slug ?? null, inat_id: s.inat_id, sci: s.sci }))} className="group block">
      <div
        className="relative bg-card p-1.5 border-2 transition-transform duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_14px_30px_-18px_#3a2f1a99]"
        style={{ borderColor: tone, boxShadow: legendary ? `0 0 0 1px ${tone}55 inset` : undefined }}
      >
        <div className="flex items-center justify-between px-1 pb-1 label !text-[0.55rem]" style={{ color: tone }}>
          <span>{t.rarity[rarity]}</span>
          {no != null && <span className="text-ink-2/70">№ {no}</span>}
        </div>
        <div className="aspect-square overflow-hidden bg-paper-3 relative">
          {(photo || s.img) && (
            <img src={photo || s.img!} alt={s.common ?? s.sci} loading="lazy" className="w-full h-full object-cover saturate-[.9] group-hover:saturate-100 transition duration-500" />
          )}
          {s.iucn && ["VU", "EN", "CR"].includes(s.iucn) && (
            <span className="absolute top-1.5 right-1.5 stamp !text-[0.55rem] bg-card/90 text-stamp">{s.iucn}</span>
          )}
        </div>
        <div className="px-1 pt-1.5 pb-0.5">
          <p className="leading-tight text-[0.98rem] truncate group-hover:text-moss">{s.common ?? s.sci}</p>
          <p className="latin text-ink-2 text-[0.8rem] leading-tight truncate">{s.sci}</p>
          {(first || times) && (
            <p className="label text-ink-2/80 !text-[0.52rem] mt-1.5 flex justify-between gap-2">
              {first && <span>{new Date(first).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" })}</span>}
              {times != null && <span>{t.collection.seen(times)}</span>}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
