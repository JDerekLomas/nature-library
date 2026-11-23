"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";

/** True inside the iPhone app (the native shell), false in a browser or the home-screen web app. */
export function isNativeApp() {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

const ICONS: Record<string, React.ReactNode> = {
  journal: <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6" />,
  birds: <path d="M3 13c3-1 5-3 6-6 1 4 4 6 8 5l4-2-3 4c-2 3-5 5-9 5H5l2-3c-2 0-3-1-4-3zM15 8h.01" />,
  log: <path d="M12 5v14M5 12h14" />,
  dives: <path d="M3 9c2 0 2-2 4.5-2S10 9 12 9s2-2 4.5-2S19 9 21 9M3 15c2 0 2-2 4.5-2s2.5 2 4.5 2 2-2 4.5-2 2.5 2 4.5 2M12 15v5" />,
  identify: <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />,
};

/**
 * The tab bar of the installed app: the field tools one thumb away. It shows only when the library is running as an
 * app (from the home screen, or inside the iPhone app) on a phone-sized screen; in a browser the site is unchanged.
 */
export default function AppBar() {
  const lang = useLang();
  const t = useT().near.app;
  // (English pages are served from /en/… behind unprefixed addresses: strip either, so server and browser agree)
  const path = usePathname().replace(/^\/(en|es)(?=\/|$)/, "") || "/";
  useEffect(() => {
    if (isNativeApp()) document.documentElement.classList.add("nl-app");
  }, []);
  const tabs = [
    { k: "journal", href: "/me", on: path === "/me" || /^\/me\/(journal|collection|map|saved|garden|settings|offline)/.test(path) },
    { k: "birds", href: "/me/birding", on: path.startsWith("/me/birding") },
    { k: "log", href: "/me/journal#new", on: false },
    { k: "dives", href: "/me/dives", on: path.startsWith("/me/dives") },
    { k: "identify", href: "/identify", on: path.startsWith("/identify") },
  ] as const;
  return (
    <nav className="nl-appbar" aria-label={t.label}>
      {tabs.map(({ k, href, on }) => (
        <Link key={k} href={lp(lang, href)} aria-current={on ? "page" : undefined} className={k === "log" ? "nl-appbar-log" : undefined}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {ICONS[k]}
          </svg>
          <span>{t[k]}</span>
        </Link>
      ))}
    </nav>
  );
}
