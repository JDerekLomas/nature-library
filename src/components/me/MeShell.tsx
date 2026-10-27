"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON } from "@/lib/me/supabase";
import { useProfile, useTally, useUser, type Profile } from "@/lib/me/session";
import type { SightingRow, Tally } from "@/lib/me/naturalist";

export interface Me {
  user: User;
  profile: Profile | null;
  reloadProfile: () => Promise<void>;
  tally: (Tally & { rows: SightingRow[]; saved: number }) | null;
  reload: () => Promise<void>;
}

const TABS = ["overview", "collection", "map", "journal", "birding", "dives", "garden", "saved", "settings"] as const;
const HREF: Record<(typeof TABS)[number], string> = {
  overview: "/me", collection: "/me/collection", map: "/me/map", journal: "/me/journal", saved: "/me/saved", birding: "/me/birding", dives: "/me/dives", garden: "/me/garden", settings: "/me/settings",
};

/** Frame for every page of the reader's journal: the sign-in gate and the tab bar. */
export default function MeShell({ children }: { children: (me: Me) => React.ReactNode }) {
  const lang = useLang();
  const t = useT().me;
  const path = usePathname();
  const user = useUser();
  const [profile, reloadProfile] = useProfile(user);
  const [tally, reload] = useTally(user);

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
          </Link>
        ))}
      </nav>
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
