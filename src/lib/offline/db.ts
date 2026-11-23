"use client";

// The library's on-device store (IndexedDB): what the field tools need when there is no signal.
//   kv      answers worth keeping (species lists for a place, the reader's own journal as last read)
//   outbox  sightings, dives and outings written offline, waiting to be sent
//   packs   the field packs a reader has downloaded for a place

const NAME = "nature-library";
const VERSION = 1;
export type Store = "kv" | "outbox" | "packs";

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("no indexedDB"));
  return (opening ??= new Promise<IDBDatabase>((res, rej) => {
    const rq = indexedDB.open(NAME, VERSION);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
      if (!db.objectStoreNames.contains("packs")) db.createObjectStore("packs", { keyPath: "id" });
    };
    rq.onsuccess = () => {
      // another tab upgrading the schema must not be blocked by this one
      rq.result.onversionchange = () => {
        rq.result.close();
        opening = null;
      };
      // the browser may drop the connection (storage pressure, a backgrounded tab): open afresh next time
      rq.result.onclose = () => {
        opening = null;
      };
      res(rq.result);
    };
    rq.onerror = () => {
      opening = null;
      rej(rq.error ?? new Error("indexedDB"));
    };
    rq.onblocked = () => {
      opening = null;
      rej(new Error("indexedDB blocked"));
    };
  }));
}

function run<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((res, rej) => {
        const tx = db.transaction(store, mode);
        const rq = fn(tx.objectStore(store));
        // a write has only happened once the transaction commits (a full disk aborts it after the request "succeeds")
        tx.oncomplete = () => res(rq.result);
        tx.onabort = () => rej(tx.error ?? new Error("indexedDB aborted"));
        tx.onerror = () => rej(tx.error ?? new Error("indexedDB"));
      })
  );
}

export const idb = {
  get: <T>(store: Store, key: IDBValidKey) => run<T | undefined>(store, "readonly", (s) => s.get(key)),
  all: <T>(store: Store) => run<T[]>(store, "readonly", (s) => s.getAll()),
  keys: (store: Store) => run<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys()),
  /** kv takes an explicit key; outbox and packs are keyed by the row's own id. */
  put: (store: Store, value: unknown, key?: IDBValidKey) => run(store, "readwrite", (s) => (store === "kv" ? s.put(value, key) : s.put(value))),
  del: (store: Store, key: IDBValidKey) => run(store, "readwrite", (s) => s.delete(key)),
};

interface Kept<T> {
  at: number;
  value: T;
}

/** Keep an answer for later; failures (private mode, full disk) are never the caller's problem. */
export async function keep<T>(key: string, value: T) {
  try {
    await idb.put("kv", { at: Date.now(), value } satisfies Kept<T>, key);
  } catch {}
}

export async function kept<T>(key: string): Promise<Kept<T> | null> {
  try {
    return (await idb.get<Kept<T>>("kv", key)) ?? null;
  } catch {
    return null;
  }
}

export async function forget(prefix: string) {
  try {
    for (const k of await idb.keys("kv")) if (typeof k === "string" && k.startsWith(prefix)) await idb.del("kv", k);
  } catch {}
}

/** Ask the browser not to evict the library's data under storage pressure (granted readily to home-screen apps). */
export async function persist(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function usage(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null;
  } catch {
    return null;
  }
}

export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** True for the errors a dropped connection produces (so a write can wait in the outbox), false for a real refusal. */
export function isNetworkError(e: unknown) {
  if (isOffline()) return true;
  const m = String((e as { message?: string })?.message ?? e ?? "");
  return (e as { name?: string })?.name === "AbortError" || /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed? ?out/i.test(m);
}
