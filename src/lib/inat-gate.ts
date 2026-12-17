// One door for the server's calls to iNaturalist.
// The site runs on a single server, so iNaturalist sees every call from one address and answers
// HTTP 429 above about one a second. Calls from the server therefore go out one at a time, at
// least GAP apart, and after a 429 the whole line waits for as long as iNaturalist asks.
// Answers that come from Next's own cache return in a few milliseconds and cost no wait.
// In a reader's browser the call goes straight out: each reader has an address of their own.

const HOST = "api.inaturalist.org";
const GAP = 1100; // ms between calls that reach the network
const QUICK = 40; // an answer faster than this came from the cache
const MAX_WAIT = 25000; // a call that has queued this long gives up, so a rush cannot pile up
const COOL = 10000; // pause after a 429 that names no Retry-After
const MAX_COOL = 60000;
const UA = "TheNatureLibrary/1.0 (+https://thenaturelibrary.org)";

interface Gate {
  tail: Promise<unknown>;
  next: number; // the earliest moment the next network call may start
}

// kept on globalThis: pages and route handlers are bundled apart but must share one line
const store = globalThis as unknown as { __inatGate?: Gate };
const gate: Gate = (store.__inatGate ??= { tail: Promise.resolve(), next: 0 });

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

function retryAfter(r: Response): number {
  const h = r.headers.get("retry-after");
  if (!h) return COOL;
  const s = Number(h);
  const ms = Number.isFinite(s) ? s * 1000 : Date.parse(h) - Date.now();
  return Number.isFinite(ms) ? Math.min(Math.max(ms, 2000), MAX_COOL) : COOL;
}

export const isInat = (url: string | URL) => {
  try {
    return new URL(url).host === HOST;
  } catch {
    return false;
  }
};

type Init = RequestInit & { next?: { revalidate?: number | false; tags?: string[] }; timeout?: number };

/**
 * fetch() for api.inaturalist.org. `timeout` (ms) counts from the moment the call leaves, not from
 * the moment it joins the line. Throws if the line is too long to be worth waiting in.
 */
export function inatFetch(url: string | URL, init: Init = {}): Promise<Response> {
  const { timeout, ...rest } = init;
  const withTimeout = (): RequestInit =>
    timeout ? { ...rest, signal: rest.signal ? AbortSignal.any([rest.signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) } : rest;

  if (typeof window !== "undefined") return fetch(url, withTimeout());

  const joined = Date.now();
  const turn = gate.tail.then(async () => {
    const wait = gate.next - Date.now();
    if (Date.now() - joined + Math.max(wait, 0) > MAX_WAIT) throw new Error("iNaturalist is busy (too many calls waiting)");
    if (wait > 0) await sleep(wait);
    rest.signal?.throwIfAborted();
    const started = Date.now();
    const o = withTimeout();
    const r = await fetch(url, { ...o, headers: { "User-Agent": UA, ...(o.headers as Record<string, string> | undefined) } }).catch((e) => {
      if (Date.now() - started > QUICK) gate.next = started + GAP;
      throw e;
    });
    if (r.status === 429) gate.next = Date.now() + retryAfter(r);
    else if (Date.now() - started > QUICK) gate.next = started + GAP;
    return r;
  });
  gate.tail = turn.catch(() => {});
  // a caller with a signal stops waiting the moment it fires, even while still in the line
  // (the call itself is dropped when its turn comes: see throwIfAborted above)
  const signal = rest.signal;
  if (!signal) return turn;
  return Promise.race([
    turn,
    new Promise<never>((_, reject) => {
      if (signal.aborted) return reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }),
  ]);
}
