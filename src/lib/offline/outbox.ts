"use client";

// The outbox: everything a reader logs goes through here. With signal an entry is sent at once; without, it waits on
// the device and is sent on the next launch, when the connection returns, or when the reader presses "Send now"
// (phones give web apps no background sync, so the app has to do it while it is open).
//
// Every row carries an id made on the device and is written with "insert unless it is already there", so sending an
// entry twice (a retry after a dropped reply, two tabs flushing at once) can never duplicate a dive or a sighting.
import { sb, sessionUid } from "@/lib/me/supabase";
import { idb, isNetworkError, isOffline } from "./db";

export type EntryKind = "sighting" | "dive" | "outing";

export interface OutboxItem {
  id: string;
  kind: EntryKind;
  at: number;
  userId: string;
  /** what to call it in the "waiting to be sent" list */
  title: string;
  /** the dive or outing the sightings belong to */
  parent?: { table: "dives" | "outings"; row: Record<string, unknown> & { id: string } };
  rows: (Record<string, unknown> & { id: string })[];
  /** the reader's photograph, already re-encoded without its location tags */
  photo?: Blob | null;
  tries: number;
  error?: string;
}

const EVENT = "nl-outbox";
export const outboxChanged = () => typeof window !== "undefined" && window.dispatchEvent(new Event(EVENT));
export const onOutbox = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
};

/** What is waiting on this device; given a reader's id, only theirs (a shared phone holds each reader's own queue). */
export const pending = (uid?: string | null) =>
  idb
    .all<OutboxItem>("outbox")
    .then((l) => l.filter((i) => uid === undefined || i.userId === uid).sort((a, b) => a.at - b.at))
    .catch(() => [] as OutboxItem[]);

/** Take a sighting, or a whole dive or outing, back out of the queue (it was deleted before it was sent). */
export async function unqueue(match: { rowId?: string; parentId?: string }) {
  let changed = false;
  for (const item of await pending()) {
    if (match.parentId && item.id === match.parentId) {
      await idb.del("outbox", item.id);
      changed = true;
    } else if (match.rowId && item.rows.some((r) => r.id === match.rowId)) {
      const rows = item.rows.filter((r) => r.id !== match.rowId);
      if (!rows.length && !item.parent) await idb.del("outbox", item.id);
      else await idb.put("outbox", { ...item, rows });
      changed = true;
    }
  }
  if (changed) outboxChanged();
  return changed;
}

const timeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timed out")), ms))]);

/** `send`, but never left hanging on a connection that is there in name only. A timeout counts as "no signal". */
export const sendSoon = (item: OutboxItem, ms = 30000) => timeout(send(item), ms);

/** `quiet`: written ahead of an immediate send, so not worth announcing as "waiting" unless the send then fails. */
export async function enqueue(item: OutboxItem, quiet = false) {
  await idb.put("outbox", item);
  if (!quiet) outboxChanged();
}

export async function discard(id: string) {
  await idb.del("outbox", id);
  outboxChanged();
}

export const photoPath = (userId: string, id: string) => `${userId}/${id}.jpg`;

/** Store a reader's photograph under a name fixed by the entry, so a retry finds it already there instead of adding a copy. */
export async function putPhoto(blob: Blob, userId: string, id: string): Promise<string> {
  const path = photoPath(userId, id);
  const bucket = sb().storage.from("sightings");
  const { error } = await bucket.upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error && !/exists|duplicate/i.test(error.message)) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Send one entry. Throws on failure; safe to call again. */
export async function send(item: OutboxItem) {
  const c = sb();
  if (item.photo && item.rows[0] && !item.rows[0].photo_url) {
    item.rows[0].photo_url = await putPhoto(item.photo, item.userId, item.id);
  }
  if (item.parent) {
    const { error } = await c.from(item.parent.table).upsert(item.parent.row, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
  if (item.rows.length) {
    const { error } = await c.from("sightings").upsert(item.rows, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
}

let flushing: Promise<{ sent: number; left: number }> | null = null;

/** Send everything that is waiting. One flush at a time; a dropped connection stops it, a refused entry is kept with its reason. */
export function flush(): Promise<{ sent: number; left: number }> {
  return (flushing ??= (async () => {
    let sent = 0;
    try {
      const all = await pending();
      if (!all.length || isOffline()) return { sent, left: all.length };
      // only ever as the reader who wrote them: with no usable session a write would go out anonymously and be refused
      const uid = await sessionUid(8000);
      if (!uid) return { sent, left: all.length };
      const items = all.filter((i) => i.userId === uid); // another reader's entries on a shared device are theirs to send
      for (const item of items) {
        try {
          await sendSoon(item);
          await idb.del("outbox", item.id);
          sent++;
        } catch (e) {
          if (isNetworkError(e)) break;
          await idb.put("outbox", { ...item, tries: item.tries + 1, error: String((e as { message?: string })?.message ?? e) }).catch(() => {});
        }
      }
      return { sent, left: (await pending(uid)).length };
    } finally {
      flushing = null;
      outboxChanged();
      if (sent && typeof window !== "undefined") window.dispatchEvent(new Event("nl-journal"));
    }
  })());
}
