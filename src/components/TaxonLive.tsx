"use client";

// The species page, assembled in the reader's browser.
// The library's server shares one address among every reader, and iNaturalist turns it away when it is busy.
// When that happens the page is not lost: this component asks iNaturalist directly (each reader's browser has
// an address of its own) and lays out the same sheet: name, lineage, photographs, summary, branches, range, books.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getTaxon, getChildren, photosOf, stripHtml, type ITaxon } from "@/lib/inat";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import PhotoPlate from "@/components/PhotoPlate";
import ShareButton from "@/components/ShareButton";
import SeenIt from "@/components/me/SeenIt";
import SaveButton from "@/components/me/SaveButton";
import { toHit } from "@/lib/me/taxa";
import WhereItLives from "@/components/WhereItLives";
import Stacks from "@/components/Stacks";
import Sounds from "@/components/Sounds";
import { Section, IucnStamp } from "@/components/Sheet";

const IUCN: Record<string, string> = {
  lc: "LC", nt: "NT", vu: "VU", en: "EN", cr: "CR", ew: "EW", ex: "EX", dd: "DD",
  "least concern": "LC", "near threatened": "NT", vulnerable: "VU", endangered: "EN", "critically endangered": "CR",
};

export default function TaxonLive({ id, codex, onFail }: { id: number; codex?: Record<number, string>; onFail: () => void }) {
  const lang = useLang();
  const T = useT();
  const tr = T.rooms.taxon;
  const RANK = T.common.ranks;
  const L = (p: string) => lp(lang, p);
  const router = useRouter();
  const [t, setT] = useState<ITaxon | null>(null);
  const [children, setChildren] = useState<ITaxon[]>([]);

  useEffect(() => {
    let dead = false;
    const slug = codex?.[id];
    if (slug) {
      router.replace(L(`/species/${slug}`));
      return;
    }
    getTaxon(id, lang)
      .then(async (x) => {
        if (dead) return;
        if (!x) return onFail();
        setT(x);
        document.title = `${x.preferred_common_name ?? x.name} (${x.name}) · ${T.common.siteName}`;
        if (x.rank_level > 10) {
          const c = await getChildren(id, 60, lang).catch(() => []);
          if (!dead) setChildren(c);
        }
      })
      .catch(() => !dead && onFail());
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lang]);

  if (!t)
    return (
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-8" aria-busy>
        <div className="label text-ink-2 border-b border-ink pb-2">iNat·{id}</div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-10 lg:gap-16 mt-8">
          <div className="mount aspect-[4/5] animate-pulse" />
          <div className="space-y-4">
            <div className="h-14 w-2/3 bg-paper-3 animate-pulse" />
            <div className="h-6 w-1/3 bg-paper-3 animate-pulse" />
          </div>
        </div>
      </div>
    );

  const isSpecies = t.rank_level <= 10;
  const name = t.preferred_common_name || t.name;
  const photos = photosOf(t);
  const summary = stripHtml(t.wikipedia_summary);
  const ancestors = (t.ancestors ?? []).filter((a) => a.rank !== "stateofmatter");
  const iucn = t.conservation_status?.authority?.includes("IUCN") ? IUCN[t.conservation_status.status.toLowerCase()] : undefined;

  return (
    <article className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-8">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 label text-ink-2 border-b border-ink pb-2">
        <span className="text-ink">iNat·{t.id}</span>
        <span>{RANK[t.rank] ?? t.rank}</span>
        {t.iconic_taxon_name && <span>{t.iconic_taxon_name}</span>}
        <span>{T.common.observations(t.observations_count.toLocaleString(LOCALE[lang]))}</span>
        {t.extinct && <span className="text-stamp">{tr.extinct}</span>}
        <span className="ml-auto flex items-center gap-4">
          <span className="hidden sm:inline">{tr.openStacks}</span>
          <ShareButton name={name} scientific={t.name} />
        </span>
      </div>

      {ancestors.length > 0 && (
        <ol className="flex flex-wrap items-center gap-y-1 text-sm mt-3 text-ink-2">
          {ancestors.map((a, i) => (
            <li key={a.id} className="flex items-center">
              {i > 0 && <span className="mx-1.5">›</span>}
              <Link href={L(`/taxon/${a.id}`)} className="hover:text-moss">
                {a.rank_level <= 20 ? <i>{a.name}</i> : a.preferred_common_name ? `${a.preferred_common_name}` : a.name}
              </Link>
            </li>
          ))}
        </ol>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-10 lg:gap-16 mt-8">
        <div className="lg:sticky lg:top-24 self-start">
          <PhotoPlate photos={photos} alt={name} />
          {iucn && (
            <div className="mt-6 text-center">
              <IucnStamp code={iucn} />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.95] tracking-tight">{name}</h1>
          {t.preferred_common_name && <p className="latin text-2xl mt-2 text-moss">{t.name}</p>}
          {isSpecies && (
            <div className="mt-6">
              <SeenIt taxon={{ ...toHit(t), common: name, iucn: iucn ?? null }}>
                <SaveButton item={{ kind: "species", ref: `inat:${t.id}`, title: name, sci: t.name, img: t.default_photo?.medium_url ?? null, href: `/taxon/${t.id}` }} />
              </SeenIt>
            </div>
          )}
          {summary && (
            <div className="mt-8 max-w-[68ch]">
              <p className="drop-cap text-[1.15rem] leading-[1.65]">{summary}</p>
            </div>
          )}
          {t.wikipedia_url && (
            <a href={t.wikipedia_url} target="_blank" rel="noreferrer" className="inline-block mt-3 text-sm link-ink text-ink-2">
              {tr.continueWikipedia}
            </a>
          )}
          {!isSpecies && children.length > 0 && (
            <div className="mt-12">
              <p className="label text-ink-2 mb-4">
                {tr.branches(children.length, RANK[t.rank]?.toLowerCase() ?? tr.group, t.complete_species_count ? t.complete_species_count.toLocaleString(LOCALE[lang]) : undefined)}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
                {children.map((c) => (
                  <Link key={c.id} href={L(`/taxon/${c.id}`)} className="group">
                    <div className="aspect-square bg-paper-3 overflow-hidden border rule">
                      {c.default_photo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.default_photo.medium_url} alt="" loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                      )}
                    </div>
                    <p className="text-sm mt-1.5 leading-tight group-hover:text-moss">{c.preferred_common_name || c.name}</p>
                    <p className="text-xs text-ink-2">
                      <span className="label !text-[0.55rem] mr-1">{(RANK[c.rank] ?? c.rank).toLowerCase()}</span>
                      <i>{c.name}</i>
                    </p>
                  </Link>
                ))}
              </div>
              <Link href={L(`/wheel?focus=${t.id}`)} className="inline-block mt-6 label text-moss hover:text-rust">
                {tr.seeWheel}
              </Link>
            </div>
          )}
        </div>
      </div>

      {isSpecies && ["Aves", "Amphibia", "Insecta", "Mammalia"].includes(t.iconic_taxon_name ?? "") && (
        <Section n="·" title={tr.listen}>
          <Sounds inatId={t.id} name={name} />
        </Section>
      )}

      <Section n="·" title={tr.where}>
        <WhereItLives name={t.name} rank={t.rank} kingdom={(t.ancestors ?? []).find((a) => a.rank === "kingdom")?.name ?? (t.rank === "kingdom" ? t.name : undefined)} />
      </Section>

      <Section n="·" title={tr.stacks}>
        <Stacks names={t.preferred_common_name ? [t.name, t.preferred_common_name] : [t.name]} scientific={t.name} />
      </Section>

      <p className="mt-16 text-xs text-ink-2 max-w-[90ch] leading-relaxed">
        {tr.credit}{" "}
        <a className="link-ink" href={`https://www.inaturalist.org/taxa/${t.id}`} target="_blank" rel="noreferrer">
          {T.species.inatTaxon(t.id)}
        </a>
        .
      </p>
    </article>
  );
}
