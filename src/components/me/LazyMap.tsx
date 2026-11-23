"use client";

import dynamic from "next/dynamic";
import { useLang } from "@/i18n/LangProvider";

// One place loads the map, so that fetching it ahead of need (preloadMap) fetches exactly what a page will ask for later.
const load = () => import("./MapView");

/** Shown in the map's place when its code cannot be had (no signal, and never fetched on this device). The page carries on. */
function NoMap({ height = 420 }: { height?: number }) {
  const lang = useLang();
  return (
    <div style={{ height: Math.min(height, 160) }} className="w-full border border-dashed border-ink/40 bg-paper-2 flex items-center justify-center px-4 text-center text-sm text-ink-2">
      {lang === "es" ? "El mapa no se pudo cargar sin cobertura. Lo demás sigue funcionando." : "The map could not be loaded with no signal. Everything else still works."}
    </div>
  );
}

/**
 * The map, loaded only in the browser and only when one is shown. If its code cannot be fetched the map is replaced by
 * a note instead of the failure taking the whole page down with it.
 */
const LazyMap = dynamic(() => load().catch(() => ({ default: NoMap as unknown as typeof import("./MapView").default })), { ssr: false });
export default LazyMap;

/** Fetch the map's code and its coastlines ahead of need, so a map can open later with no signal. */
export const preloadMap = () =>
  load()
    .then((m) => m.preloadMap())
    .catch(() => {});
