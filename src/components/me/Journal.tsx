"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { deleteSighting } from "@/lib/me/actions";
import { speciesHref } from "@/lib/me/taxa";
import type { SightingRow } from "@/lib/me/naturalist";
import MeShell, { MeHeading } from "./MeShell";
import SightingForm from "./SightingForm";

export default function Journal() {
  const lang = useLang();
  const t = useT().me;
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (location.hash === "#new") setAdding(true);
  }, []);
  return (
    <MeShell>
      {({ tally }) => (
        <div>
          <MeHeading title={t.journal.title} lede={t.journal.lede}>
            {!adding && (
              <button className="btn btn-solid" onClick={() => setAdding(true)}>
                + {t.actions.sighting}
              </button>
            )}
          </MeHeading>
          {adding && (
            <div id="new" className="border border-ink/70 bg-card/60 p-5 sm:p-6 mb-10 max-w-[640px]">
              <SightingForm onClose={() => setAdding(false)} />
            </div>
          )}
          {!tally ? <p className="label text-ink-2">{t.loading}</p> : !tally.rows.length ? <p className="text-ink-2">{t.journal.empty}</p> : <Days rows={tally.rows} lang={lang} />}
        </div>
      )}
    </MeShell>
  );
}

function Days({ rows, lang }: { rows: SightingRow[]; lang: "en" | "es" }) {
  const t = useT().me;
  const days = new Map<string, SightingRow[]>();
  for (const r of rows) {
    const d = new Date(r.seen_at).toLocaleDateString(LOCALE[lang], { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    days.set(d, [...(days.get(d) ?? []), r]);
  }
  const src: Record<string, string> = { outing: t.journal.fromOuting, dive: t.journal.fromDive, identify: t.journal.fromIdentify };
  return (
    <div className="grid gap-8">
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="label text-ink-2 border-b rule pb-2 mb-1">{day}</h2>
          <ul>
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-4 py-3 border-b rule group">
                <span className="w-14 h-14 shrink-0 bg-paper-3 overflow-hidden border rule">
                  {(r.photo_url || r.img) && <img src={r.photo_url || r.img!} alt="" loading="lazy" className="w-full h-full object-cover" />}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={lp(lang, speciesHref(r))} className="hover:text-moss leading-tight">
                    {r.common ?? r.sci} {r.count && r.count > 1 ? <span className="text-ink-2">× {r.count}</span> : null}
                  </Link>
                  <p className="latin text-sm text-ink-2 leading-tight">{r.sci}</p>
                  <p className="text-xs text-ink-2 mt-0.5 truncate">
                    {new Date(r.seen_at).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" })}
                    {r.place && ` · ${r.place}`}
                    {src[r.source] && <span className="label !text-[0.55rem] ml-2 border rule px-1.5 py-0.5">{src[r.source]}</span>}
                  </p>
                  {r.notes && <p className="text-sm mt-1 text-ink-2 italic">{r.notes}</p>}
                </div>
                <button
                  onClick={() => confirm(t.journal.confirmDel) && deleteSighting(r.id)}
                  className="label !text-[0.58rem] text-ink-2 hover:text-stamp sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                >
                  {t.journal.del}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
