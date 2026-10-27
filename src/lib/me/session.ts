"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ACCOUNTS_ON, sb } from "./supabase";
import { collect, type SightingRow, type Tally } from "./naturalist";
import { toBitmap, toJpegIfNeeded } from "@/lib/photo";

export interface Profile {
  id: string;
  handle: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  home_place: string | null;
  home_lat: number | null;
  home_lon: number | null;
  is_public: boolean;
}

/** The signed-in reader, or null; undefined while the session is being read. */
export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(ACCOUNTS_ON ? undefined : null);
  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    const client = sb();
    client.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data } = client.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

export function useProfile(user: User | null | undefined) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const reload = useCallback(async () => {
    if (!user) return setProfile(null);
    const { data } = await sb().from("profiles").select("*").eq("id", user.id).maybeSingle();
    setProfile(data as Profile | null);
  }, [user]);
  useEffect(() => {
    reload();
  }, [reload]);
  return [profile, reload] as const;
}

export const SIGHTING_COLS = "id,inat_id,sci,common,slug,grp,img,observations,iucn,seen_at,place,lat,lon,count,notes,photo_url,source,outing_id,dive_id";

/** Everything the reader has recorded, reduced to the collection and its counts. */
export function useTally(user: User | null | undefined) {
  const [tally, setTally] = useState<(Tally & { rows: SightingRow[]; saved: number }) | null>(null);
  const reload = useCallback(async () => {
    if (!user) return setTally(null);
    const c = sb();
    const [s, o, d, g, h, a, sv] = await Promise.all([
      c.from("sightings").select(SIGHTING_COLS).order("seen_at", { ascending: false }).limit(10000),
      c.from("outings").select("id", { count: "exact", head: true }),
      c.from("dives").select("id", { count: "exact", head: true }),
      c.from("garden_plants").select("id", { count: "exact", head: true }),
      c.from("garden_plants").select("id", { count: "exact", head: true }).eq("status", "harvested"),
      c.from("activity").select("kind,ref"),
      c.from("saved").select("id", { count: "exact", head: true }),
    ]);
    const rows = (s.data ?? []) as SightingRow[];
    setTally({
      rows,
      specimens: collect(rows),
      sightings: rows.length,
      outings: o.count ?? 0,
      dives: d.count ?? 0,
      plants: g.count ?? 0,
      harvests: h.count ?? 0,
      activity: (a.data ?? []) as { kind: string; ref: string }[],
      saved: sv.count ?? 0,
    });
  }, [user]);
  useEffect(() => {
    reload();
    const on = () => reload();
    window.addEventListener("nl-journal", on);
    return () => window.removeEventListener("nl-journal", on);
  }, [reload]);
  return [tally, reload] as const;
}

/** Tell every open view that the journal changed. */
export const journalChanged = () => window.dispatchEvent(new Event("nl-journal"));

/** Note something the reader did in the library (opening an Apothecary entry, using Identify…). Silent when signed out. */
export async function logActivity(kind: string, ref = "") {
  if (!ACCOUNTS_ON) return;
  const c = sb();
  const { data } = await c.auth.getSession();
  if (!data.session) return;
  await c.from("activity").upsert({ kind, ref }, { onConflict: "user_id,kind,ref", ignoreDuplicates: true });
}

/** A reader's own photograph, re-encoded in the browser (drops the GPS tags) and stored under their id. */
export async function uploadPhoto(file: Blob, userId: string): Promise<string> {
  const bmp = await toBitmap(await toJpegIfNeeded(file as File));
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb().storage.from("sightings").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return sb().storage.from("sightings").getPublicUrl(path).data.publicUrl;
}
