"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE, type Lang } from "@/i18n/config";
import { sb } from "@/lib/me/supabase";
import { collect, type SightingRow } from "@/lib/me/naturalist";
import { speciesHref } from "@/lib/me/taxa";
import MeShell, { MeHeading } from "./MeShell";

interface OutingRow {
  id: string;
  place: string | null;
  started_at: string;
  duration_min: number | null;
  distance_km: number | null;
  protocol: string;
  complete: boolean;
  notes: string | null;
}

export default function Birding() {
  const lang = useLang();
  const t = useT().me;
  return (
    <MeShell>
      {({ user, tally }) => (
        <div>
          <MeHeading title={t.birding.title} lede={t.birding.lede}>
            <Link href={lp(lang, "/me/birding/outing")} className="btn btn-solid">
              + {t.birding.start}
            </Link>
          </MeHeading>
          {!tally ? <p className="label text-ink-2">{t.loading}</p> : <Lists rows={tally.rows.filter((r) => r.grp === "bird")} user={user} lang={lang} />}
        </div>
      )}
    </MeShell>
  );
}

function Lists({ rows, user, lang }: { rows: SightingRow[]; user: User; lang: Lang }) {
  const t = useT().me;
  const year = new Date().getFullYear();
  const [view, setView] = useState<"life" | "year" | "outings">("life");
  const [outings, setOutings] = useState<OutingRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    sb()
      .from("outings")
      .select("id,place,started_at,duration_min,distance_km,protocol,complete,notes")
      .order("started_at", { ascending: false })
      .then(({ data }) => setOutings((data ?? []) as OutingRow[]));
  }, [user.id, rows.length]);

  const life = collect(rows).sort((a, b) => (a.first < b.first ? -1 : 1));
  const yearList = collect(rows.filter((r) => new Date(r.seen_at).getFullYear() === year)).sort((a, b) => (a.first < b.first ? -1 : 1));
  const list = view === "life" ? life : yearList;
  const fmt = (d: string) => new Date(d).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" });
  const placeOf = (key: string) => rows.filter((r) => (r.inat_id ? `i${r.inat_id}` : `s${r.sci.toLowerCase()}`) === key).at(-1)?.place;

  return (
    <div>
      <div className="flex gap-2 mb-6">
        <button className="chip" aria-pressed={view === "life"} onClick={() => setView("life")}>
          {t.birding.life} · {life.length}
        </button>
        <button className="chip" aria-pressed={view === "year"} onClick={() => setView("year")}>
          {t.birding.year(year)} · {yearList.length}
        </button>
        <button className="chip" aria-pressed={view === "outings"} onClick={() => setView("outings")}>
          {t.birding.outings} · {outings?.length ?? "…"}
        </button>
      </div>

      {view !== "outings" &&
        (!list.length ? (
          <p className="text-ink-2">{t.birding.noBirds}</p>
        ) : (
          <ol className="border-t rule">
            {list.map((s, i) => (
              <li key={s.key} className="grid grid-cols-[2.5rem_48px_1fr] sm:grid-cols-[3rem_48px_1fr_auto] gap-3 items-center py-2 border-b rule">
                <span className="font-display text-xl text-ink-2 text-right">{i + 1}</span>
                <span className="w-12 h-12 bg-paper-3 overflow-hidden">{(s.photo || s.img) && <img src={s.photo || s.img!} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>
                <span className="min-w-0">
                  <Link href={lp(lang, speciesHref(s))} className="hover:text-moss leading-tight block truncate">
                    {s.common ?? s.sci}
                  </Link>
                  <span className="latin text-sm text-ink-2 block truncate">{s.sci}</span>
                </span>
                <span className="hidden sm:block text-right text-sm text-ink-2">
                  {fmt(s.first)}
                  <span className="block text-xs truncate max-w-[240px]">{placeOf(s.key)}</span>
                </span>
              </li>
            ))}
          </ol>
        ))}

      {view === "outings" &&
        (!outings ? (
          <p className="label text-ink-2">{t.loading}</p>
        ) : !outings.length ? (
          <p className="text-ink-2">{t.birding.noOutings}</p>
        ) : (
          <ul className="border-t rule">
            {outings.map((o) => {
              const birds = rows.filter((r) => r.outing_id === o.id);
              return (
                <li key={o.id} className="border-b rule">
                  <button className="w-full text-left py-3 flex flex-wrap items-baseline gap-x-4 gap-y-1" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                    <span className="font-display text-xl">{o.place ?? "—"}</span>
                    <span className="text-sm text-ink-2">
                      {new Date(o.started_at).toLocaleString(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" })}
                      {o.duration_min ? ` · ${o.duration_min} min` : ""}
                      {o.distance_km ? ` · ${o.distance_km} km` : ""} · {t.birding.protocol[o.protocol as keyof typeof t.birding.protocol]}
                    </span>
                    <span className="ml-auto label text-moss">{t.birding.species(birds.length)}</span>
                  </button>
                  {open === o.id && (
                    <div className="pb-4">
                      {o.notes && <p className="text-sm italic text-ink-2 mb-2">{o.notes}</p>}
                      <ul className="columns-1 sm:columns-2 lg:columns-3 gap-6 text-[0.95rem]">
                        {birds.map((b) => (
                          <li key={b.id} className="break-inside-avoid py-0.5">
                            <Link href={lp(lang, speciesHref(b))} className="hover:text-moss">
                              {b.common ?? b.sci}
                            </Link>{" "}
                            <span className="text-ink-2">{b.count ?? "X"}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
    </div>
  );
}
