"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sb } from "@/lib/me/supabase";
import { useUser } from "@/lib/me/session";
import { taxonByName } from "@/lib/me/taxa";
import type { Taxon } from "@/lib/me/actions";
import type { Group } from "@/lib/me/naturalist";
import SightingForm from "./SightingForm";

export interface PageTaxon {
  inat_id?: number | null;
  sci: string;
  common?: string | null;
  slug?: string | null;
  grp?: Group;
  img?: string | null;
  observations?: number | null;
  iucn?: string | null;
}

/** "I've seen this" on a species page: adds the species to the reader's collection. */
export default function SeenIt({
  taxon,
  children,
  source,
  photo,
}: {
  taxon: PageTaxon;
  children?: React.ReactNode;
  source?: "journal" | "identify";
  photo?: Blob | null;
}) {
  const lang = useLang();
  const t = useT().me;
  const user = useUser();
  const path = usePathname();
  const [times, setTimes] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState<Taxon | null>(null);

  useEffect(() => {
    if (!user) return;
    const q = sb().from("sightings").select("id", { count: "exact", head: true });
    (taxon.inat_id ? q.eq("inat_id", taxon.inat_id) : q.eq("sci", taxon.sci)).then(({ count }) => setTimes(count ?? 0));
  }, [user, taxon.inat_id, taxon.sci, open]);

  // pages that know only the binomial borrow the rest (photo, rarity, group) from iNaturalist
  useEffect(() => {
    if (!open || full) return;
    const base: Taxon = {
      inat_id: taxon.inat_id ?? null, sci: taxon.sci, common: taxon.common ?? null, slug: taxon.slug ?? null,
      grp: taxon.grp ?? "other", img: taxon.img ?? null, observations: taxon.observations ?? null, iucn: taxon.iucn ?? null,
    };
    if (base.inat_id && base.observations != null && base.grp !== "other") return setFull(base);
    taxonByName(taxon.sci, lang).then((h) =>
      setFull(
        h && h.sci.toLowerCase() === taxon.sci.toLowerCase()
          ? { ...h, slug: base.slug, common: base.common ?? h.common, img: base.img ?? h.img, grp: base.grp !== "other" ? base.grp : h.grp }
          : base
      )
    );
  }, [open, full, taxon, lang]);

  if (!ACCOUNTS_ON || user === undefined) return null;
  if (!user)
    return (
      <Link href={`${lp(lang, "/signin")}?next=${encodeURIComponent(path)}`} className="btn !text-sm">
        <Eye /> {t.seenIt.button}
      </Link>
    );
  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`btn !text-sm ${times ? "" : "btn-solid"}`}>
          <Eye /> {t.seenIt.button}
        </button>
        {children}
        {!!times && (
          <Link href={lp(lang, "/me/collection")} className="label text-moss hover:underline">
            ✓ {t.seenIt.inCollection(times)}
          </Link>
        )}
      </div>
      {open && (
        <div className="mt-4 max-w-[560px] border border-ink/70 bg-paper p-4 sm:p-5">
          {full ? <SightingForm taxon={full} source={source} photo={photo} onClose={() => setOpen(false)} /> : <p className="label text-ink-2">…</p>}
        </div>
      )}
    </div>
  );
}

function Eye() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
