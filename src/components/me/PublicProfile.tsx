"use client";

import { useEffect, useState } from "react";
import { useLang, useT } from "@/i18n/LangProvider";
import { LOCALE } from "@/i18n/config";
import { ACCOUNTS_ON, sb } from "@/lib/me/supabase";
import { findXp, rarityOf, XP, type Specimen } from "@/lib/me/naturalist";
import Avatar from "./Avatar";
import { RankBar } from "./Rank";
import { Grid } from "./Collection";

interface Pub {
  display_name: string | null;
  handle: string;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
}

/**
 * The public fields only, through a function: a profile row also holds the reader's home place, which is never public.
 * Falls back to the table for a database that has not had supabase/003_hardening.sql run yet.
 */
async function publicProfile(handle: string): Promise<Pub | null> {
  const c = sb();
  const r = await c.rpc("public_profile", { p_handle: handle });
  if (!r.error) return ((r.data as Pub[] | null) ?? [])[0] ?? null;
  const old = await c.from("profiles").select("display_name,handle,avatar_url,bio,created_at").eq("handle", handle).eq("is_public", true).maybeSingle();
  return (old.data as Pub | null) ?? null;
}

/** A naturalist who chose to show their collection. Species and dates only; never places. */
export default function PublicProfile({ handle }: { handle: string }) {
  const lang = useLang();
  const t = useT().me;
  const [p, setP] = useState<Pub | null | undefined>(undefined);
  const [specimens, setSpecimens] = useState<Specimen[]>([]);
  const [xp, setXp] = useState(0);

  useEffect(() => {
    if (!ACCOUNTS_ON) return setP(null);
    const c = sb();
    Promise.all([
      publicProfile(handle),
      c.rpc("public_collection", { p_handle: handle }),
      c.rpc("public_counts", { p_handle: handle }),
    ]).then(([prof, col, counts]) => {
      setP(prof);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const list: Specimen[] = (col.data ?? []).map((r: any) => ({
        key: r.inat_id ? `i${r.inat_id}` : `s${r.sci}`, inat_id: r.inat_id, sci: r.sci, common: r.common, slug: r.slug, grp: r.grp, img: r.img,
        observations: r.observations, iucn: r.iucn, first: r.first_seen, last: r.first_seen, times: Number(r.times), photo: null,
        rarity: rarityOf(r.observations), xp: findXp(r),
      }));
      setSpecimens(list.sort((a, b) => (a.first < b.first ? 1 : -1)));
      const n = counts.data?.[0] ?? { dives: 0, outings: 0, plants: 0 };
      const sightings = list.reduce((s, x) => s + x.times, 0);
      // activity is private, so the public figure counts finds, sightings, outings, dives and plants
      setXp(list.reduce((s, x) => s + x.xp, 0) + (sightings - list.length) * XP.repeat + n.outings * XP.outing + n.dives * XP.dive + n.plants * XP.plant);
    });
  }, [handle]);

  if (p === undefined) return <p className="label text-ink-2 py-24 text-center">…</p>;
  if (!p) return <p className="text-center text-ink-2 py-24">{t.publicProfile.notFound}</p>;
  const name = p.display_name ?? p.handle;
  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-12 grid gap-10">
      <section className="grid md:grid-cols-[auto_1fr] gap-6 md:gap-10 items-center">
        <div className="flex items-center gap-4">
          <Avatar name={name} url={p.avatar_url} size={84} />
          <div>
            <h1 className="font-display text-4xl leading-none">{name}</h1>
            <p className="label text-ink-2 mt-2">
              @{p.handle} · {t.publicProfile.since(new Date(p.created_at).toLocaleDateString(LOCALE[lang], { month: "long", year: "numeric" }))}
            </p>
            {p.bio && <p className="text-ink-2 mt-3 max-w-[60ch]">{p.bio}</p>}
          </div>
        </div>
        <div className="md:max-w-[480px] md:justify-self-end w-full">
          <RankBar xp={xp} />
        </div>
      </section>
      <section>
        <h2 className="font-display text-3xl mb-5">{t.publicProfile.collection}</h2>
        <Grid specimens={specimens} heading={false} />
      </section>
    </div>
  );
}
