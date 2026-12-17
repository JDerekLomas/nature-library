"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { sb } from "@/lib/me/supabase";
import { journalChanged } from "@/lib/me/session";
import { addToGarden } from "@/lib/me/actions";
import { fitFor, parseZones, type Fit } from "@/lib/climate";
import GardenPicker, { useGarden } from "@/components/GardenPicker";
import MeShell, { MeHeading } from "./MeShell";

/** A plant from the codex that can be grown: the few fields the garden needs. */
export interface GrowablePlant {
  slug: string;
  common: string;
  sci: string;
  img?: string;
  zones?: string;
  inatId?: number;
  medicinal: boolean;
  edible: boolean;
}

interface Bed {
  id: string;
  slug: string | null;
  sci: string;
  common: string | null;
  img: string | null;
  status: Status;
  planted_at: string | null;
  bed: string | null;
  notes: string | null;
}

type Status = "planned" | "sown" | "growing" | "harvested" | "lost";
const STATUSES: Status[] = ["planned", "sown", "growing", "harvested", "lost"];
const FIT_TONE: Record<Fit, string> = { outdoors: "text-moss", shelter: "text-ochre", "too-cold": "text-stamp", "too-warm": "text-stamp" };

export default function Garden({ plants }: { plants: GrowablePlant[] }) {
  return <MeShell>{() => <Body plants={plants} />}</MeShell>;
}

function Body({ plants }: { plants: GrowablePlant[] }) {
  const lang = useLang();
  const t = useT();
  const g = t.me.garden;
  const [climate] = useGarden();
  const [beds, setBeds] = useState<Bed[] | null>(null);
  const [q, setQ] = useState("");
  const bySlug = useMemo(() => new Map(plants.map((p) => [p.slug, p])), [plants]);

  const load = () =>
    sb()
      .from("garden_plants")
      .select("id,slug,sci,common,img,status,planted_at,bed,notes")
      .order("created_at", { ascending: false })
      .then(({ data }) => setBeds((data ?? []) as Bed[]));
  useEffect(() => {
    load();
  }, []);

  const fit = (zones?: string) => (climate ? fitFor(parseZones(zones), climate.zone) : null);
  const have = new Set(beds?.map((b) => b.sci));
  const hits = q.trim().length > 1 ? plants.filter((p) => `${p.common} ${p.sci}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  // suggestions: plants that grow outdoors in the reader's zone, edible and medicinal first
  const ideas = climate
    ? plants
        .filter((p) => !have.has(p.sci) && fit(p.zones) === "outdoors")
        .sort((a, b) => Number(b.edible) + Number(b.medicinal) - (Number(a.edible) + Number(a.medicinal)))
        .slice(0, 12)
    : [];

  const add = async (p: GrowablePlant) => {
    await addToGarden(p);
    setQ("");
    load();
  };
  const update = async (id: string, patch: Partial<Bed>) => {
    setBeds((bs) => bs?.map((b) => (b.id === id ? { ...b, ...patch } : b)) ?? null);
    await sb().from("garden_plants").update(patch).eq("id", id);
    journalChanged();
  };
  const remove = async (id: string) => {
    setBeds((bs) => bs?.filter((b) => b.id !== id) ?? null);
    await sb().from("garden_plants").delete().eq("id", id);
    journalChanged();
  };

  return (
    <div>
      <MeHeading title={g.title} lede={g.lede} />
      <div className="grid lg:grid-cols-[1fr_340px] gap-10 items-start">
        <div>
          <div className="relative max-w-[560px] mb-8">
            <label className="field">
              <span>{g.add}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={g.addPh} />
            </label>
            {hits.length > 0 && (
              <ul className="absolute z-30 mt-1 w-full bg-card border border-ink/70 shadow-[0_18px_40px_-20px_#0006]">
                {hits.map((p) => {
                  const f = fit(p.zones);
                  return (
                    <li key={p.slug}>
                      <button disabled={have.has(p.sci)} onClick={() => add(p)} className="w-full flex items-center gap-3 px-3 py-2 text-left border-b rule last:border-0 hover:bg-paper-2 disabled:opacity-50">
                        <span className="w-10 h-10 bg-paper-3 overflow-hidden shrink-0">{p.img && <img src={p.img} alt="" className="w-full h-full object-cover" />}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block leading-tight">{p.common}</span>
                          <span className="block latin text-sm text-ink-2">{p.sci}</span>
                        </span>
                        {f && <span className={`label !text-[0.55rem] text-right max-w-[120px] ${FIT_TONE[f]}`}>{t.widgets.fit[f]}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {!beds ? (
            <p className="label text-ink-2">{t.me.loading}</p>
          ) : !beds.length ? (
            <p className="text-ink-2">{g.empty}</p>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-4">
              {beds.map((b) => {
                const p = b.slug ? bySlug.get(b.slug) : undefined;
                const f = fit(p?.zones);
                return (
                  <li key={b.id} className="bg-card border rule p-3 flex gap-3">
                    <Link href={lp(lang, b.slug ? `/species/${b.slug}` : `/search?q=${encodeURIComponent(b.sci)}`)} aria-label={b.common ?? b.sci} className="w-24 h-28 shrink-0 bg-paper-3 overflow-hidden">
                      {b.img && <img src={b.img} alt="" className="w-full h-full object-cover" />}
                    </Link>
                    <div className="min-w-0 flex-1 grid gap-2">
                      <div>
                        <p className="leading-tight">{b.common ?? b.sci}</p>
                        <p className="latin text-sm text-ink-2 leading-tight">{b.sci}</p>
                        {f && <p className={`label !text-[0.55rem] mt-1 ${FIT_TONE[f]}`}>{t.widgets.fit[f]}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {STATUSES.map((s) => (
                          <button
                            key={s}
                            className="chip !px-2 !py-0.5 !text-[0.72rem]"
                            aria-pressed={b.status === s}
                            onClick={() => update(b.id, { status: s, planted_at: s === "sown" && !b.planted_at ? new Date().toISOString().slice(0, 10) : b.planted_at })}
                          >
                            {g.status[s]}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2 items-center text-xs">
                        <input
                          defaultValue={b.bed ?? ""}
                          placeholder={g.bed}
                          onBlur={(e) => e.target.value !== (b.bed ?? "") && update(b.id, { bed: e.target.value || null })}
                          className="flex-1 min-w-0 bg-transparent border-b rule py-1 outline-none focus:border-moss"
                        />
                        {b.slug && (
                          <Link href={lp(lang, `/species/${b.slug}#grow`)} className="link-ink shrink-0">
                            {g.howToGrow}
                          </Link>
                        )}
                      </div>
                      <div className="flex justify-between items-center">
                        {p?.medicinal ? (
                          <Link href={lp(lang, `/apothecary/${b.slug}`)} className="label !text-[0.55rem] text-leaf hover:underline">
                            ✚ {g.medicinal}
                          </Link>
                        ) : (
                          <span />
                        )}
                        <button onClick={() => remove(b.id)} className="label !text-[0.55rem] text-ink-2 hover:text-stamp">
                          {g.remove}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="grid gap-6 lg:sticky lg:top-24">
          <div className="border border-ink/70 bg-card p-4">
            {climate ? <p className="font-display text-xl text-moss">{g.zone(climate.zoneLabel, climate.place)}</p> : <p className="text-sm text-ink-2 mb-3">{g.setZone}</p>}
            <div className="mt-3">
              <GardenPicker compact />
            </div>
          </div>
          {ideas.length > 0 && (
            <div>
              <h2 className="label text-ink-2 mb-3">{g.ideas}</h2>
              <ul className="grid grid-cols-3 gap-2">
                {ideas.map((p) => (
                  <li key={p.slug}>
                    <button onClick={() => add(p)} className="group w-full text-left" title={`+ ${p.common}`}>
                      <span className="block aspect-square bg-paper-3 overflow-hidden border rule group-hover:border-moss">
                        {p.img && <img src={p.img} alt="" loading="lazy" className="w-full h-full object-cover" />}
                      </span>
                      <span className="block text-xs leading-tight mt-1 group-hover:text-moss">+ {p.common}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
