"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ACCOUNTS_ON, sb, sessionUid } from "./supabase";
import { collect, type SightingRow, type Tally } from "./naturalist";
import { toBitmap, toJpegIfNeeded } from "@/lib/photo";
import { forget, keep, kept } from "@/lib/offline/db";
import { flush, pending } from "@/lib/offline/outbox";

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

// ---- the reader this device last knew: what lets the journal open with no signal ----
const USER_KEY = "nl-user";

export function cachedUser(): { id: string; email?: string } | null {
  try {
    const u = JSON.parse(localStorage.getItem(USER_KEY) ?? "null");
    return u && typeof u.id === "string" ? u : null;
  } catch {
    return null;
  }
}

function rememberUser(u: User | null) {
  try {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify({ id: u.id, email: u.email }));
    else localStorage.removeItem(USER_KEY);
  } catch {}
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * The signed-in reader, or null; undefined while the session is being read.
 * The session is read from the device first, so the journal opens without signal; when the sign-in token has expired
 * and cannot be renewed for want of a connection, the reader this device last knew stays signed in (what they log
 * waits in the outbox and is sent once the token can be renewed).
 */
export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(ACCOUNTS_ON ? undefined : null);
  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    const client = sb();
    let dead = false;
    // the same reader, re-announced (every return to the tab does this): keep the same object, so nothing downstream reloads
    const set = (u: User | null) => setUser((prev) => (prev && u && prev.id === u.id ? prev : u));
    // The reader this device last knew is forgotten only by an explicit sign-out (below). So when no session can be
    // had (no signal, or signal in name only, and a token that cannot be renewed yet) they stay signed in here;
    // nothing is read or written as them until the session is real again (see sessionUid).
    let live: string | null = null; // the reader a real session has been seen for
    const fallback = () => {
      const c = cachedUser();
      set(c ? ({ id: c.id, email: c.email } as User) : null);
    };
    // never wait on the client's own retries: with no connectivity they hold the page on "loading" for many seconds
    Promise.race([client.auth.getSession(), new Promise<null>((res) => setTimeout(() => res(null), offline() ? 1500 : 5000))])
      .then((got) => {
        if (dead) return;
        const u = got?.data.session?.user;
        if (u) {
          live = u.id;
          rememberUser(u);
          set(u);
        } else fallback();
      })
      .catch(() => !dead && fallback());
    const { data } = client.auth.onAuthStateChange((event, s) => {
      if (dead) return;
      if (event === "SIGNED_OUT") {
        // a shared phone must not keep one reader's journal for the next: the copies go; entries still waiting to be
        // sent stay (they are the reader's unsent work, and only ever sent as them)
        live = null;
        rememberUser(null);
        for (const k of ["tally:", "profile:", "dives:", "outings:"]) forget(k);
        return setUser(null);
      }
      if (s?.user) {
        rememberUser(s.user);
        set(s.user);
        // a session that has just become usable (not the re-announcement every return to the tab brings):
        // send what was waiting, and read the journal for real
        const fresh = live !== s.user.id;
        live = s.user.id;
        if (fresh && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) flush().then((r) => !r.sent && journalChanged());
      } else if (event !== "INITIAL_SESSION") fallback();
    });
    return () => {
      dead = true;
      data.subscription.unsubscribe();
    };
  }, []);
  return user;
}

export function useProfile(user: User | null | undefined) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const uid = user?.id;
  const reload = useCallback(async () => {
    if (!uid) return setProfile(null);
    const { data, error } = await sb().from("profiles").select("*").eq("id", uid).maybeSingle();
    if (error) {
      const had = await kept<Profile>(`profile:${uid}`);
      return setProfile(had?.value ?? null);
    }
    if (data) keep(`profile:${uid}`, data);
    setProfile(data as Profile | null);
  }, [uid]);
  useEffect(() => {
    reload();
  }, [reload]);
  return [profile, reload] as const;
}

export const SIGHTING_COLS = "id,inat_id,sci,common,slug,grp,img,observations,iucn,seen_at,place,lat,lon,count,notes,photo_url,source,outing_id,dive_id";

export const tallyKey = (uid: string) => `tally:${uid}`;

type Counts = { outings: number; dives: number; plants: number; harvests: number; activity: { kind: string; ref: string }[]; saved: number };
export type FullTally = Tally & {
  rows: SightingRow[];
  saved: number;
  /** read from this device because the journal could not be reached */
  offline: boolean;
  /** entries still waiting in the outbox (already counted in the rows) */
  pending: number;
};

/** Every sighting, a thousand at a time: the API hands back at most that many rows per request, whatever is asked for. */
async function allSightings(): Promise<SightingRow[]> {
  const rows: SightingRow[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await sb().from("sightings").select(SIGHTING_COLS).order("seen_at", { ascending: false }).order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as SightingRow[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  return rows;
}

/** Everything the reader has recorded, reduced to the collection and its counts. */
export function useTally(user: User | null | undefined) {
  const [tally, setTally] = useState<FullTally | null>(null);
  const uid = user?.id;
  const reload = useCallback(async () => {
    if (!uid) return setTally(null);
    const c = sb();
    let rows: SightingRow[];
    let counts: Counts;
    let fromDevice = false;
    try {
      if (offline()) throw new Error("offline");
      // asked without a usable session the journal answers with empty lists, not errors: that must never be shown,
      // let alone kept over the device's copy
      if ((await sessionUid()) !== uid) throw new Error("no session");
      const [s, o, d, g, h, a, sv] = await Promise.all([
        allSightings(),
        c.from("outings").select("id", { count: "exact", head: true }),
        c.from("dives").select("id", { count: "exact", head: true }),
        c.from("garden_plants").select("id", { count: "exact", head: true }),
        c.from("garden_plants").select("id", { count: "exact", head: true }).eq("status", "harvested"),
        c.from("activity").select("kind,ref"),
        c.from("saved").select("id", { count: "exact", head: true }),
      ]);
      const bad = [o, d, g, h, a, sv].find((r) => r.error);
      if (bad?.error) throw bad.error;
      rows = s;
      counts = { outings: o.count ?? 0, dives: d.count ?? 0, plants: g.count ?? 0, harvests: h.count ?? 0, activity: (a.data ?? []) as Counts["activity"], saved: sv.count ?? 0 };
      keep(tallyKey(uid), { rows, counts });
    } catch {
      // no signal, or the journal could not be reached: show what this device last read rather than an empty book
      const had = await kept<{ rows: SightingRow[]; counts: Counts }>(tallyKey(uid));
      rows = had?.value.rows ?? [];
      counts = had?.value.counts ?? { outings: 0, dives: 0, plants: 0, harvests: 0, activity: [], saved: 0 };
      fromDevice = true;
    }
    // what is waiting in the outbox is part of the journal already, as far as the reader is concerned
    const waiting = await pending(uid);
    const have = new Set(rows.map((r) => r.id));
    const extra = waiting.flatMap((i) => i.rows as unknown as SightingRow[]).filter((r) => !have.has(r.id));
    rows = [...extra, ...rows].sort((a, b) => (a.seen_at < b.seen_at ? 1 : -1));
    setTally({
      rows,
      specimens: collect(rows),
      sightings: rows.length,
      outings: counts.outings + waiting.filter((i) => i.parent?.table === "outings").length,
      dives: counts.dives + waiting.filter((i) => i.parent?.table === "dives").length,
      plants: counts.plants,
      harvests: counts.harvests,
      activity: counts.activity,
      saved: counts.saved,
      offline: fromDevice,
      pending: waiting.length,
    });
  }, [uid]);
  useEffect(() => {
    reload();
    const on = () => reload();
    window.addEventListener("nl-journal", on);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("nl-journal", on);
      window.removeEventListener("online", on);
    };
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

/** A reader's own photograph, re-encoded in the browser: at most 1600 px, JPEG, and without its GPS tags. */
export async function prepPhoto(file: Blob): Promise<Blob> {
  const bmp = await toBitmap(await toJpegIfNeeded(file as File));
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
}
