"use client";

import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { SEALS, xpOf } from "@/lib/me/naturalist";
import MeShell from "./MeShell";
import Avatar from "./Avatar";
import CollectionCard from "./CollectionCard";
import { RankBar, Seals } from "./Rank";

export default function Overview() {
  const lang = useLang();
  const t = useT().me;
  return (
    <MeShell>
      {({ user, profile, tally }) => {
        const name = profile?.display_name ?? (user.user_metadata?.full_name as string) ?? user.email ?? "";
        const xp = tally ? xpOf(tally) : 0;
        const stats: [string, number][] = tally
          ? [
              [t.stats.species, tally.specimens.length],
              [t.stats.sightings, tally.sightings],
              [t.stats.birds, tally.specimens.filter((s) => s.grp === "bird").length],
              [t.stats.dives, tally.dives],
              [t.stats.plants, tally.plants],
              [t.stats.seals, SEALS.filter((s) => s.earned(tally)).length],
            ]
          : [];
        const actions: [string, string, string][] = [
          ["/me/journal#new", t.actions.sighting, "✎"],
          ["/me/birding/outing", t.actions.outing, "♪"],
          ["/me/dives#new", t.actions.dive, "≈"],
          ["/me/garden", t.actions.garden, "❦"],
          ["/identify", t.actions.identify, "◎"],
        ];
        return (
          <div className="grid gap-12">
            <section className="grid md:grid-cols-[auto_1fr] gap-6 md:gap-10 items-center">
              <div className="flex items-center gap-4">
                <Avatar name={name} url={profile?.avatar_url ?? (user.user_metadata?.avatar_url as string)} size={84} />
                <div>
                  <h1 className="font-display text-4xl leading-none">{name}</h1>
                  {profile?.handle && <p className="label text-ink-2 mt-2">@{profile.handle}</p>}
                </div>
              </div>
              <div className="md:max-w-[520px] md:justify-self-end w-full">{tally ? <RankBar xp={xp} /> : <p className="label text-ink-2">{t.loading}</p>}</div>
            </section>

            {tally && (
              <dl className="grid grid-cols-3 sm:grid-cols-6 border-y-[3px] border-double border-ink">
                {stats.map(([k, v]) => (
                  <div key={k} className="py-4 px-2 text-center border-l rule first:border-l-0 [&:nth-child(4)]:border-l-0 sm:[&:nth-child(4)]:border-l">
                    <dd className="font-display text-3xl sm:text-4xl leading-none">{v.toLocaleString(lang)}</dd>
                    <dt className="label text-ink-2 mt-2 !text-[0.56rem]">{k}</dt>
                  </div>
                ))}
              </dl>
            )}

            <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {actions.map(([href, label, glyph], i) => (
                <Link
                  key={href}
                  href={lp(lang, href)}
                  className={`group border p-4 flex flex-col gap-3 min-h-[110px] transition-colors ${i === 0 ? "bg-moss text-paper border-moss hover:bg-ink" : "border-ink/50 bg-card hover:border-ink"}`}
                >
                  <span className="font-display text-3xl leading-none" aria-hidden>
                    {glyph}
                  </span>
                  <span className="leading-tight mt-auto">{label}</span>
                </Link>
              ))}
            </section>

            <section>
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="font-display text-3xl">{t.recentFinds}</h2>
                {!!tally?.specimens.length && (
                  <Link href={lp(lang, "/me/collection")} className="link-ink text-sm">
                    {t.seeAll}
                  </Link>
                )}
              </div>
              {tally && !tally.specimens.length && <p className="text-ink-2 max-w-[60ch]">{t.noFinds}</p>}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {tally?.specimens.slice(0, 12).map((s) => (
                  <CollectionCard key={s.key} s={s} first={s.first} times={s.times} photo={s.photo} />
                ))}
              </div>
            </section>

            {tally && (
              <section>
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
