"use client";

import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON } from "@/lib/me/supabase";
import { useUser } from "@/lib/me/session";
import Avatar from "./Avatar";

/** Header door to the reader's journal: "Sign in", or their initial once signed in. */
export default function AccountButton() {
  const lang = useLang();
  const t = useT().me;
  const user = useUser();
  if (!ACCOUNTS_ON || user === undefined) return null;
  if (!user)
    return (
      <Link href={lp(lang, "/signin")} className="label !text-[0.62rem] border border-ink px-2.5 py-1.5 hover:bg-moss hover:text-paper hover:border-moss transition-colors shrink-0">
        {t.signIn}
      </Link>
    );
  const name = (user.user_metadata?.full_name as string) ?? user.email ?? "";
  return (
    <Link href={lp(lang, "/me")} title={t.yourJournal} aria-label={t.yourJournal} className="shrink-0 hover:opacity-80">
      <Avatar name={name} url={user.user_metadata?.avatar_url as string | undefined} size={30} />
    </Link>
  );
}
