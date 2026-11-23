/* The Nature Library's service worker: what lets the library open with no signal.
 *
 * Rules, in order of how much they matter:
 *  - Pages (HTML and the router's page data) are always asked of the network first, with the saved copy as the fallback.
 *    A saved page is never served while the network can answer, so a deploy is never masked by an old copy.
 *  - The field tools (the journal, the logs, the offline page) are saved whole, with their scripts, in a cache of their
 *    own that ordinary browsing can never push out.
 *  - Build assets (/_next/static, fonts) carry a hash in their name: saved once, served from the device ever after.
 *  - Pictures and map tiles the reader has seen are kept (only responses the worker may read, so the quota is not
 *    spent on opaque padding) and trimmed oldest-first. Tiles are kept as they are viewed, never fetched in bulk:
 *    OpenStreetMap's tile policy forbids bulk and offline downloads. Pictures that belong to a downloaded field pack
 *    are kept apart and not trimmed.
 *  - Reads from the open data sources (iNaturalist, GBIF, Wikipedia) fall back to the last saved answer.
 *  - Nothing that writes (POST and friends), nothing from the accounts service and no sign-in route is ever touched.
 */
const VERSION = "v1";
const SHELL = `nl-shell-${VERSION}`; // the field tools' documents: never trimmed
const PAGES = `nl-pages-${VERSION}`; // pages and page data met while browsing
const ASSETS = `nl-assets-${VERSION}`;
const IMAGES = `nl-images-${VERSION}`;
const PACKS = `nl-packs-${VERSION}`; // pictures of the species in downloaded field packs: never trimmed
const TILES = `nl-tiles-${VERSION}`;
const DATA = `nl-data-${VERSION}`;
const KEEP = [SHELL, PAGES, ASSETS, IMAGES, PACKS, TILES, DATA];

// the field tools: saved when the app asks (first run, then daily), so they open with no signal even if never visited
const FIELD = ["/offline", "/me", "/me/journal", "/me/dives", "/me/birding", "/me/birding/outing", "/me/map", "/me/collection", "/me/garden", "/me/saved", "/me/settings", "/me/offline", "/aviary", "/aquarium", "/identify"];
const FIELD_PAGES = [...FIELD, ...FIELD.map((p) => `/es${p}`)];
const FILES = ["/offline/land-50m.json", "/manifest.webmanifest", "/brand/icon-192.png"];
const LIMITS = { [IMAGES]: 1500, [TILES]: 800, [DATA]: 400, [PAGES]: 300, [ASSETS]: 900 };

const IMAGE_HOSTS = /(^|\.)(inaturalist-open-data\.s3\.amazonaws\.com|static\.inaturalist\.org|upload\.wikimedia\.org|supabase\.co)$/;
const TILE_HOSTS = /(^|\.)(tile\.openstreetmap\.org)$/;
const DATA_HOSTS = /(^|\.)(api\.inaturalist\.org|api\.gbif\.org|wikipedia\.org|api\.checklistbank\.org)$/;

/** Save a page together with the scripts, styles and fonts it names, so it can start with no signal. */
async function warm(path, cacheName) {
  const res = await fetch(new Request(path, { cache: "reload", credentials: "same-origin" }));
  if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return;
  const html = await res.clone().text();
  await (await caches.open(cacheName)).put(path, res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || [])];
  const cache = await caches.open(ASSETS);
  await Promise.allSettled(
    assets.map(async (u) => {
      if (await cache.match(u)) return;
      const r = await fetch(u);
      if (r.ok) await cache.put(u, r);
    })
  );
}

let warming = null;
function warmAll() {
  return (warming ??= (async () => {
    try {
      const files = await caches.open(ASSETS);
      await Promise.allSettled(FILES.map((u) => files.add(new Request(u, { cache: "reload" }))));
      // a few at a time: a phone on a weak signal should not open twenty connections at once
      const queue = [...FIELD_PAGES];
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) await warm(p, SHELL).catch(() => {});
      };
      await Promise.all([worker(), worker(), worker()]);
    } finally {
      warming = null;
    }
  })());
}

self.addEventListener("install", (event) => {
  // the offline page must be there before the worker takes over; the rest follows when the app asks ("warm")
  event.waitUntil(
    warm("/offline", SHELL)
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  // nothing slow here: pages wait on an activating worker
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("nl-") && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(name) {
  const max = LIMITS[name];
  if (!max) return;
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function save(name, request, response) {
  // only complete, readable answers are worth keeping: no errors, no partial content, no opaque responses
  if (!response || response.status !== 200 || response.type === "opaque") return;
  try {
    const cache = await caches.open(name);
    await cache.put(request, response);
    if (Math.random() < 0.05) await trim(name);
  } catch {
    // quota exceeded: make room and carry on without this one
    await trim(name).catch(() => {});
  }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms, "slow"));

/** Network first; the saved copy when the network fails or is too slow to be useful. */
async function networkFirst(event, name, ms, fallback, keep = true) {
  const { request } = event;
  let copy = null;
  const fromNet = fetch(request).then((res) => {
    if (keep && res.ok) copy = res.clone();
    return res;
  });
  // registered now, while the event is still open: the answer is saved even if it arrives after a saved copy was served
  event.waitUntil(fromNet.then(() => (copy ? save(name, request, copy) : undefined)).catch(() => {}));
  const first = await Promise.race([fromNet.catch(() => "failed"), delay(ms)]);
  if (first !== "slow" && first !== "failed") return first;
  const hit = (await caches.match(request, { ignoreVary: true })) || (fallback ? await fallback("saved") : null);
  if (hit) return hit;
  // slow, not dead: with nothing saved, the slow answer is still the best there is
  if (first === "slow") {
    try {
      return await fromNet;
    } catch {}
  }
  return (fallback && (await fallback("last"))) || Response.error();
}

/** The saved copy if there is one, otherwise the network (and keep what it gives). */
async function cacheFirst(event, name, refetch) {
  const { request } = event;
  const hit = await caches.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await (refetch ? refetch() : fetch(request));
  if (res.ok) event.waitUntil(save(name, request, res.clone()));
  return res;
}

async function offlinePage(url) {
  const es = url.pathname === "/es" || url.pathname.startsWith("/es/");
  return (await caches.match(es ? "/es/offline" : "/offline")) || (await caches.match("/offline")) || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

const corsImage = (url) => fetch(url, { mode: "cors", credentials: "omit" });

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.protocol !== "https:" && url.hostname !== "localhost") return;

  if (url.origin === self.location.origin) {
    // sign-in and the AI routes always go to the network, untouched
    if (url.pathname.startsWith("/api/")) return;
    if (
      url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/_next/image") ||
      url.pathname.startsWith("/identify/") ||
      url.pathname.startsWith("/offline/") ||
      /\.(woff2?|ttf|otf)$/.test(url.pathname)
    ) {
      event.respondWith(cacheFirst(event, ASSETS).catch(() => Response.error()));
      return;
    }
    if (request.mode === "navigate") {
      event.respondWith(
        networkFirst(event, PAGES, 6000, async (stage) => {
          // the same page saved without its query string (the app's start address, a link that carries a place):
          // a path on its own is always a document, since the router's page data always carries ?_rsc=
          const bare = await caches.match(url.pathname, { ignoreVary: true });
          return bare || (stage === "last" ? offlinePage(url) : null);
        })
      );
      return;
    }
    // the router's page data (?_rsc=…): asked of the network first like pages. Prefetches are passed through but not
    // kept (there are dozens per page and they would crowd out what was actually read). With nothing saved the
    // router falls back to a full page load, which the branch above answers.
    if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
      const prefetch = request.headers.has("Next-Router-Prefetch") || request.headers.has("Next-Router-Segment-Prefetch");
      event.respondWith(networkFirst(event, PAGES, 6000, null, !prefetch));
      // a page reached by a tap inside the app was never fetched as a document: save it as one (once), so that a
      // later visit with no signal has something to open
      if (!prefetch) {
        const path = url.pathname;
        event.waitUntil(caches.match(path, { ignoreVary: true }).then((hit) => (hit ? undefined : warm(path, PAGES).catch(() => {}))));
      }
      return;
    }
    return;
  }

  if (TILE_HOSTS.test(url.hostname)) {
    event.respondWith(cacheFirst(event, TILES).catch(() => Response.error()));
    return;
  }
  if (IMAGE_HOSTS.test(url.hostname) && (request.destination === "image" || /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url.pathname))) {
    // <img> asks without CORS, which would give an unreadable (opaque) answer that cannot be kept sensibly;
    // these hosts allow CORS, so ask that way, and fall back to the plain request if one of them does not
    event.respondWith(cacheFirst(event, IMAGES, () => corsImage(request.url).catch(() => fetch(request))).catch(() => Response.error()));
    return;
  }
  if (DATA_HOSTS.test(url.hostname)) {
    event.respondWith(networkFirst(event, DATA, 12000));
    return;
  }
});

/** Pictures for a field pack: fetched a few at a time into a cache that is not trimmed. */
async function keepImages(urls) {
  const cache = await caches.open(PACKS);
  const queue = [...new Set(urls)].filter((u) => typeof u === "string" && IMAGE_HOSTS.test(new URL(u).hostname));
  let kept = 0;
  const worker = async () => {
    for (let u = queue.pop(); u; u = queue.pop()) {
      try {
        if (await cache.match(u)) {
          kept++;
          continue;
        }
        const res = (await caches.match(u)) || (await corsImage(u));
        if (res.status === 200 && res.type !== "opaque") {
          await cache.put(u, res);
          kept++;
        }
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return kept;
}

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (msg === "skip-waiting") self.skipWaiting();
  // the app asks for this when it starts with signal, so the saved field tools follow each new release
  if (msg === "warm") event.waitUntil(warmAll());
  if (msg && msg.type === "keep-images") {
    event.waitUntil(
      keepImages(msg.urls || [])
        .catch(() => 0)
        .then((kept) => event.ports[0] && event.ports[0].postMessage({ kept }))
    );
  }
  if (msg && msg.type === "drop-images") {
    event.waitUntil(caches.open(PACKS).then((c) => Promise.all((msg.urls || []).map((u) => c.delete(u)))));
  }
});
