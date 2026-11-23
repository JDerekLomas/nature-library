"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/LangProvider";
import Link from "next/link";
import { useLang } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sessionUid } from "@/lib/me/supabase";
import { cachedUser } from "@/lib/me/session";
import { flush, onOutbox, pending } from "@/lib/offline/outbox";
import { preloadMap } from "@/components/me/LazyMap";

const WARMED = "nl-sw-warmed";

/**
 * Mounted once in the layout: registers the service worker, sends what is waiting in the outbox whenever there is a
 * chance to (launch, connection back, app brought to the front; phones give web apps no background sync), and tells
 * the reader plainly when they are offline and how much is waiting.
 */
export default function OfflineKit() {
  const lang = useLang();
  const t = useT().near.offline;
  const [stale, setStale] = useState(false); // entries are waiting, there is signal, and there is no session to send them with
  const [online, setOnline] = useState(true);
  const [waiting, setWaiting] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // the service worker (production only: in development it would serve stale builds)
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        // once a day, with signal, refresh the saved field tools so they follow each release
        const last = Number(localStorage.getItem(WARMED) ?? 0);
        if (navigator.onLine && Date.now() - last > 24 * 3600 * 1000) {
          navigator.serviceWorker.ready.then((r) => {
            r.active?.postMessage("warm");
            localStorage.setItem(WARMED, String(Date.now()));
          });
        }
        return reg;
      })
      .catch(() => {});
    // the pieces the field tools load on demand (the map, the photo reader): fetched once so they are on the device
    const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 3000));
    idle(() => {
      const field = /^\/(es\/)?(me|aviary|aquarium|bestiary|herbarium)(\/|$)/.test(location.pathname) || window.matchMedia("(display-mode: standalone)").matches;
      if (!navigator.onLine || !field) return;
      preloadMap();
      if (location.pathname.includes("/me")) import("exifr").catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    const count = () => pending(cachedUser()?.id ?? "").then((l) => setWaiting(l.length));
    const sync = async () => {
      if (!navigator.onLine) return;
      const r = await flush();
      setStale(r.left > 0 && !(await sessionUid()));
      if (r.sent) {
        setNote(t.synced(r.sent));
        setTimeout(() => setNote(null), 6000);
      }
    };
    const on = () => {
      setOnline(true);
      sync();
    };
    const off = () => setOnline(false);
    const seen = () => document.visibilityState === "visible" && sync();
    setOnline(navigator.onLine);
    count();
    sync();
    const un = onOutbox(count);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    document.addEventListener("visibilitychange", seen);
    return () => {
      un();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", seen);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    setBusy(true);
    const r = await flush();
    setBusy(false);
    setNote(r.sent ? t.synced(r.sent) : r.left ? t.failed : null);
    setTimeout(() => setNote(null), 6000);
  };

  if (online && !waiting && !note) return null;
  return (
    <div role="status" className="border-b rule bg-paper-2 text-sm">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        {!online && <span>{t.banner}</span>}
        {waiting > 0 && <span className="text-moss">{t.pending(waiting)}</span>}
        {online && waiting > 0 && !stale && (
          <button type="button" onClick={send} disabled={busy} className="underline">
            {busy ? t.syncing : t.syncNow}
          </button>
        )}
        {online && waiting > 0 && stale && (
          <Link href={lp(lang, "/signin")} className="underline">
            {t.signInToSend}
          </Link>
        )}
        {note && <span className="text-moss">{note}</span>}
      </div>
    </div>
  );
}
