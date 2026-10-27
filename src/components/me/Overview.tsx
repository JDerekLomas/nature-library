"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { SEALS, xpOf } from "@/lib/me/naturalist";
import MeShell from "./MeShell";
import Avatar from "./Avatar";
import CollectionCard from "./CollectionCard";
import SightingForm from "./SightingForm";
import { RankBar, Seals } from "./Rank";
import { pointsOf } from "./MyMap";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

/** The reader's front page: their journal's cover, a quick way to log a find, where they've looked, what they've found. */
export default function Overview() {
  const lang = useLang();
  const t = useT().me;
  const [logging, setLogging] = useState(false);
  return (
    <MeShell>
      {({ user, profile, tally }) => {
        const name = profile?.display_name ?? (user.user_metadata?.full_name as string) ?? user.email ?? "";
        const xp = tally ? xpOf(tally) : 0;
        const month = new Date().toISOString().slice(0, 7);
        const newThisMonth = tally?.specimens.filter((s) => s.first.startsWith(month)).length ?? 0;
        const points = tally ? pointsOf(tally.rows, lang) : [];
        const stats: [string, number, string][] = tally
          ? [
              [t.stats.species, tally.specimens.length, "/me/collection"],
              [t.stats.sightings, tally.sightings, "/me/journal"],
              [t.stats.birds, tally.specimens.filter((s) => s.grp === "bird").length, "/me/birding"],
              [t.stats.dives, tally.dives, "/me/dives"],
              [t.stats.plants, tally.plants, "/me/garden"],
              [t.stats.saved, tally.saved, "/me/saved"],
              [t.stats.seals, SEALS.filter((s) => s.earned(tally)).length, "#seals"],
            ]
          : [];
        const tiles: [string, string, string][] = [
          ["/me/birding/outing", t.actions.outing, "♪"],
          ["/me/dives#new", t.actions.dive, "≈"],
          ["/me/garden", t.actions.garden, "❦"],
          ["/me/saved", t.actions.cabinet, "✚"],
          ["/identify", t.actions.identify, "◎"],
        ];
        return (
          <div className="grid gap-12">
            {/* the journal's cover */}
            <section className="specimen-label p-5 sm:p-7 grid lg:grid-cols-[1fr_auto] gap-6 items-center">
              <div className="flex items-center gap-5 min-w-0">
                <Avatar name={name} url={profile?.avatar_url ?? (user.user_metadata?.avatar_url as string)} size={88} />
                <div className="min-w-0 flex-1">
                  <p className="label text-ink-2">{t.hero.journalOf}</p>
                  <h1 className="font-display text-4xl sm:text-5xl leading-none mt-1 truncate">{name}</h1>
                  {profile?.handle && <p className="label text-ink-2 mt-2">@{profile.handle}</p>}
                  <div className="mt-4 max-w-[460px]">{tally ? <RankBar xp={xp} /> : <p className="label text-ink-2">{t.loading}</p>}</div>
                </div>
              </div>
              <div className="flex flex-col items-stretch gap-2 lg:w-[240px]">
                <button onClick={() => setLogging((l) => !l)} aria-expanded={logging} className="bg-moss text-paper border border-moss hover:bg-ink hover:border-ink transition-colors px-5 py-4 text-left">
                  <span className="flex items-center gap-3">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                      <path d="M3 8h3l2-3h8l2 3h3v11H3z" strokeLinejoin="round" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                    <span>
                      <span className="block font-display text-2xl leading-none">{t.hero.logFind}</span>
                      <span className="block label !text-[0.58rem] mt-1 opacity-80">{t.hero.logFindSub}</span>
                    </span>
                  </span>
                </button>
                {tally && (
                  <p className="label text-ink-2 text-center !text-[0.6rem]">
                    {t.hero.thisMonth}: {t.hero.finds(newThisMonth)}
                  </p>
                )}
              </div>
            </section>

            {logging && (
              <section className="border border-ink/70 bg-card/60 p-5 sm:p-6 max-w-[680px] -mt-6 fade-up">
                <SightingForm onClose={() => setLogging(false)} />
              </section>
            )}

            {tally && (
              <dl className="grid grid-cols-4 sm:grid-cols-7 border-y-[3px] border-double border-ink">
                {stats.map(([k, v, href], i) => (
                  <Link key={k} href={href.startsWith("#") ? href : lp(lang, href)} className={`py-4 px-1 text-center border-l rule hover:bg-paper-2 transition-colors ${i % 4 === 0 ? "border-l-0 sm:border-l" : ""} ${i === 0 ? "sm:border-l-0" : ""}`}>
                    <dd className="font-display text-3xl sm:text-4xl leading-none">{v.toLocaleString(lang)}</dd>
                    <dt className="label text-ink-2 mt-2 !text-[0.52rem]">{k}</dt>
                  </Link>
                ))}
              </dl>
            )}

            <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {tiles.map(([href, label, glyph]) => (
                <Link key={href} href={lp(lang, href)} className="group border border-ink/50 bg-card hover:border-ink p-4 flex flex-col gap-3 min-h-[104px] transition-colors">
                  <span className="font-display text-3xl leading-none text-moss" aria-hidden>
                    {glyph}
                  </span>
                  <span className="leading-tight mt-auto group-hover:text-moss">{label}</span>
                </Link>
              ))}
            </section>

            <section className="grid lg:grid-cols-[1.1fr_1fr] gap-8 items-start">
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="font-display text-3xl">{t.map.preview}</h2>
                  <Link href={lp(lang, "/me/map")} className="link-ink text-sm">
                    {t.map.open}
                  </Link>
                </div>
                <MapView points={points} height={360} />
                {tally && !points.length && <p className="text-sm text-ink-2 mt-2">{t.map.empty}</p>}
              </div>
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="font-display text-3xl">{t.recentFinds}</h2>
                  {!!tally?.specimens.length && (
                    <Link href={lp(lang, "/me/collection")} className="link-ink text-sm">
                      {t.seeAll}
                    </Link>
                  )}
                </div>
                {tally && !tally.specimens.length && <p className="text-ink-2">{t.noFinds}</p>}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {tally?.specimens.slice(0, 6).map((s) => (
                    <CollectionCard key={s.key} s={s} first={s.first} times={s.times} photo={s.photo} />
                  ))}
                </div>
              </div>
            </section>

            {tally && (
              <section id="seals" className="scroll-mt-24">
                <h2 className="font-display text-3xl">{t.sealsTitle}</h2>
                <p className="text-ink-2 mt-1 mb-5">{t.sealsLede}</p>
                <Seals tally={tally} />
              </section>
            )}
          </div>
        );
      }}
    </MeShell>
  );
}
