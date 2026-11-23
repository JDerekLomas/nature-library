"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { useEffect, useState } from "react";
import { ACCOUNTS_ON, sessionUid } from "@/lib/me/supabase";
import { useProfile, useTally, useUser, type FullTally, type Profile } from "@/lib/me/session";

export interface Me {
  user: User;
  profile: Profile | null;
  reloadProfile: () => Promise<void>;
  tally: FullTally | null;
  reload: () => Promise<void>;
}

const TABS = ["overview", "collection", "map", "journal", "birding", "dives", "garden", "saved", "offline", "settings"] as const;
const HREF: Record<(typeof TABS)[number], string> = {
  overview: "/me", collection: "/me/collection", map: "/me/map", journal: "/me/journal", saved: "/me/saved", birding: "/me/birding", dives: "/me/dives", garden: "/me/garden", offline: "/me/offline", settings: "/me/settings",
};

/** Frame for every page of the reader's journal: the sign-in gate and the tab bar. */
export default function MeShell({ children }: { children: (me: Me) => React.ReactNode }) {
  const lang = useLang();
  const t = useT().me;
  const path = usePathname();
  const user = useUser();
  const [profile, reloadProfile] = useProfile(user);
  const [tally, reload] = useTally(user);

  // there is signal but the journal could not be read: most likely the sign-in has lapsed on this device
  const [lapsed, setLapsed] = useState(false);
  const fromDevice = !!tally?.offline;
  useEffect(() => {
    if (!fromDevice || navigator.onLine === false) return setLapsed(false);
    sessionUid().then((id) => setLapsed(!id));
  }, [fromDevice]);

  const bare = path.replace(/^\/(es)(?=\/|$)/, "") || "/";
  const active = TABS.slice().reverse().find((k) => bare === HREF[k] || (k !== "overview" && bare.startsWith(HREF[k])));

  if (!ACCOUNTS_ON)
    return (
      <Frame>
        <p className="text-lg text-ink-2">{t.signinPage.off}</p>
      </Frame>
    );
  if (user === undefined)
    return (
      <Frame>
        <p className="label text-ink-2">{t.loading}</p>
      </Frame>
    );
  if (!user)
    return (
      <Frame>
        <p className="text-lg">{t.mustSignIn}</p>
        <Link href={`${lp(lang, "/signin")}?next=${encodeURIComponent(path)}`} className="btn btn-solid mt-5">
          {t.signIn}
        </Link>
      </Frame>
    );

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
      <nav className="flex scroll-x border-b rule mt-6 -mx-1" aria-label={t.yourJournal}>
        {TABS.map((k) => (
          <Link
            key={k}
            href={lp(lang, HREF[k])}
            aria-current={active === k ? "page" : undefined}
            className={`px-3 sm:px-4 py-2.5 text-[0.95rem] shrink-0 border-b-2 -mb-px transition-colors ${
              active === k ? "border-moss text-moss" : "border-transparent text-ink-2 hover:text-ink"
            }`}
          >
            {t.tabs[k]}
            {k === "offline" && tally && tally.pending > 0 && <span className="ml-1.5 inline-block min-w-[1.25rem] text-center text-[0.7rem] bg-moss text-paper rounded-full px-1">{tally.pending}</span>}
          </Link>
        ))}
      </nav>
      {tally?.offline && (
        <p className="mt-4 text-sm text-ink-2 border-l-2 border-ochre pl-3">
          {t.loadError}{" "}
          {lapsed && (
            <Link href={`${lp(lang, "/signin")}?next=${encodeURIComponent(path)}`} className="underline text-ink">
              {t.signInAgain}
            </Link>
          )}
        </p>
      )}
      <div className="pt-8 pb-10">{children({ user, profile, reloadProfile, tally, reload })}</div>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[720px] px-4 sm:px-6 py-24 text-center flex flex-col items-center">{children}</div>;
}

/** Page heading used inside the journal. */
export function MeHeading({ title, lede, children }: { title: string; lede?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
      <div className="max-w-[62ch]">
        <h1 className="font-display text-4xl sm:text-5xl leading-none">{title}</h1>
        {lede && <p className="text-ink-2 mt-3 leading-relaxed">{lede}</p>}
      </div>
      {children}
    </div>
  );
}
