"use client";

import { sb, sessionUid } from "./supabase";
import { cachedUser, journalChanged, prepPhoto, tallyKey } from "./session";
import { findXp, taxonKey, XP, type Group, type SightingRow } from "./naturalist";
import { isNetworkError, isOffline, kept } from "@/lib/offline/db";
import { discard, enqueue, outboxChanged, pending, sendSoon, unqueue, type EntryKind, type OutboxItem } from "@/lib/offline/outbox";

export interface Taxon {
  inat_id: number | null;
  sci: string;
  common: string | null;
  slug?: string | null;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn: string | null;
}

export interface SightingIn {
  taxon: Taxon;
  seen_at?: string;
  place?: string | null;
  lat?: number | null;
  lon?: number | null;
  count?: number | null;
  notes?: string | null;
  photo_url?: string | null;
  source?: "journal" | "outing" | "dive" | "identify" | "garden";
  outing_id?: string | null;
  dive_id?: string | null;
}

export interface Reward {
  taxon: Taxon;
  isNew: boolean;
  xp: number;
}

/** Which of these taxa the reader has never recorded before. Asks the journal; with no signal, the copy kept on the device. */
async function unseen(taxa: Taxon[], uid: string) {
  const ids = taxa.map((t) => t.inat_id).filter((x): x is number => x != null);
  const names = taxa.filter((t) => t.inat_id == null).map((t) => t.sci);
  const seen = new Set<string>();
  const local = async () => {
    const had = await kept<{ rows: SightingRow[] }>(tallyKey(uid));
    for (const r of had?.value.rows ?? []) seen.add(taxonKey(r));
  };
  try {
    if (isOffline()) throw new Error("offline");
    // asked anonymously (token expired, not yet renewed) the journal answers "nothing", which would make every species "new"
    if ((await sessionUid()) !== uid) throw new Error("no session");
    if (ids.length) {
      const { data, error } = await sb().from("sightings").select("inat_id").in("inat_id", ids);
      if (error) throw error;
      data?.forEach((r) => seen.add(`i${r.inat_id}`));
    }
    if (names.length) {
      const { data, error } = await sb().from("sightings").select("sci").is("inat_id", null).in("sci", names);
      if (error) throw error;
      data?.forEach((r) => seen.add(`s${r.sci.toLowerCase()}`));
    }
  } catch {
    await local();
  }
  // whatever is still waiting in the outbox has been seen too
  for (const item of await pending(uid)) for (const r of item.rows) seen.add(taxonKey(r as unknown as SightingRow));
  return (t: Taxon) => !seen.has(taxonKey(t));
}

/** The signed-in reader's id: from the session, or (no signal, expired token) the reader this device last knew. */
export async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await sb().auth.getSession();
    if (data.session?.user.id) return data.session.user.id;
  } catch {}
  return cachedUser()?.id ?? null;
}

export interface Entry {
  /** made once per form (see newEntryId), so pressing Save again after a failure sends the same rows, not new ones */
  id: string;
  kind: EntryKind;
  title: string;
  /** a dive or outing the sightings hang from; its row needs no id (the entry's id is used) */
  parent?: { table: "dives" | "outings"; row: Record<string, unknown> };
  sightings: SightingIn[];
  /** the reader's own photograph for the (single) sighting */
  photo?: Blob | null;
}

export const newEntryId = () => crypto.randomUUID();

/**
 * A sighting's id, worked out from its entry's id and what was seen: the same entry saved again (a second press of
 * Save, a reload that restored an outing's draft, the same draft open in two tabs) names the same rows, so the
 * database's "insert unless already there" really does stop duplicates.
 */
async function rowId(entry: string, key: string, solo: boolean) {
  if (solo) return entry;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${entry}:${key}`))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x40; // shaped like a random (version 4) UUID, which is what the column holds
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Save an entry: sent now when there is signal, kept on the device and sent later when there is not.
 * Either way the reader's reward (new species, XP) is worked out here.
 */
export async function record(entry: Entry): Promise<{ rewards: Reward[]; queued: boolean }> {
  const uid = await currentUserId();
  if (!uid) throw new Error("Sign in to save to your journal.");
  const isNew = entry.sightings.length ? await unseen(entry.sightings.map((l) => l.taxon), uid) : () => false;
  const solo = !entry.parent && entry.sightings.length === 1;
  const link = entry.parent ? { [entry.parent.table === "dives" ? "dive_id" : "outing_id"]: entry.id } : {};
  const nth = new Map<string, number>(); // the same species twice in one entry is two rows
  const ids = await Promise.all(
    entry.sightings.map(({ taxon }) => {
      const k = taxonKey(taxon);
      const n = nth.get(k) ?? 0;
      nth.set(k, n + 1);
      return rowId(entry.id, `${k}:${n}`, solo);
    })
  );
  const rows = entry.sightings.map(({ taxon, ...s }, i) => ({
    id: ids[i],
    // named outright rather than left to default to "whoever is signed in": if the session changed under us the
    // database refuses the row instead of filing it under someone else
    user_id: uid,
    inat_id: taxon.inat_id,
    sci: taxon.sci,
    common: taxon.common,
    slug: taxon.slug ?? null,
    grp: taxon.grp,
    img: taxon.img,
    observations: taxon.observations,
    iucn: taxon.iucn,
    seen_at: s.seen_at ?? new Date().toISOString(),
    place: s.place || null,
    lat: s.lat ?? null,
    lon: s.lon ?? null,
    count: s.count || null,
    notes: s.notes || null,
    photo_url: s.photo_url ?? null,
    source: s.source ?? "journal",
    outing_id: s.outing_id ?? null,
    dive_id: s.dive_id ?? null,
    ...link,
  }));
  // re-encode the photograph now (this drops its location tags), so what waits on the device is already clean
  const photo = entry.photo ? await prepPhoto(entry.photo) : null;
  const item: OutboxItem = {
    id: entry.id,
    kind: entry.kind,
    at: Date.now(),
    userId: uid,
    title: entry.title,
    parent: entry.parent ? { table: entry.parent.table, row: { ...entry.parent.row, id: entry.id, user_id: uid } } : undefined,
    rows,
    photo,
    tries: 0,
  };
  // Written to the device first, then sent: if the page is closed or the phone dies while "Saving…" is on the
  // screen, the entry is in the outbox and goes out on the next launch.
  await enqueue(item, true);
  let queued = true;
  try {
    // no signal, or no usable session yet (token expired and not renewed): it waits in the outbox
    if (!isOffline() && (await sessionUid()) === uid) {
      await sendSoon(item);
      await discard(item.id).catch(() => {});
      queued = false;
    }
  } catch (e) {
    if (!isNetworkError(e)) {
      // refused for a reason a retry will not cure: hand it back to the form to be put right, not left to fail quietly later
      await discard(item.id).catch(() => {});
      throw e;
    }
  }
  if (queued) outboxChanged();
  journalChanged();
  // a species logged twice in one outing only counts as new once
  const counted = new Set<string>();
  const rewards = entry.sightings.map(({ taxon }) => {
    const k = taxonKey(taxon);
    const fresh = isNew(taxon) && !counted.has(k);
    counted.add(k);
    return { taxon, isNew: fresh, xp: fresh ? findXp(taxon) : XP.repeat };
  });
  return { rewards, queued };
}

/** A handful of sightings with nothing else attached. */
export async function addSightings(list: SightingIn[]): Promise<Reward[]> {
  if (!list.length) return [];
  return (await record({ id: newEntryId(), kind: "sighting", title: list[0].taxon.common ?? list[0].taxon.sci, sightings: list })).rewards;
}

export async function deleteSighting(id: string) {
  // still waiting to be sent: take it out of the queue, or it would be sent (again) after being deleted
  const wasQueued = await unqueue({ rowId: id });
  if (isOffline() && wasQueued) return journalChanged();
  const c = sb();
  const { data: row } = await c.from("sightings").select("photo_url").eq("id", id).maybeSingle();
  const { error } = await c.from("sightings").delete().eq("id", id);
  if (error) throw error;
  // the photograph goes with the sighting: a deleted find must not leave its picture on a public address
  const m = row?.photo_url?.match(/\/sightings\/(.+)$/);
  if (m) {
    const { data: gone, error: e2 } = await c.storage.from("sightings").remove([decodeURIComponent(m[1])]);
    if (e2 || !gone?.length) console.warn("The sighting was deleted but its photograph could not be removed", e2?.message ?? "");
  }
  journalChanged();
}

/** Delete a dive or an outing together with the sightings logged on it. */
export async function deleteParent(table: "dives" | "outings", id: string) {
  const wasQueued = await unqueue({ parentId: id });
  if (isOffline() && wasQueued) return journalChanged();
  const c = sb();
  const { error: e1 } = await c.from("sightings").delete().eq(table === "dives" ? "dive_id" : "outing_id", id);
  if (e1) throw e1;
  const { error } = await c.from(table).delete().eq("id", id);
  if (error) throw error;
  journalChanged();
}

/** "2026-10-23T14:05" for a datetime-local input, in the reader's own time zone. */
export function localNow(d = new Date()) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export async function addToGarden(p: { slug: string; sci: string; common: string; img?: string; inatId?: number }) {
  const { error } = await sb()
    .from("garden_plants")
    .upsert({ slug: p.slug, sci: p.sci, common: p.common, img: p.img ?? null, inat_id: p.inatId ?? null }, { onConflict: "user_id,sci", ignoreDuplicates: true });
  if (error) throw error;
  journalChanged();
}
