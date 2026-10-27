"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON } from "@/lib/me/supabase";
import { useSaved, type SaveInput } from "@/lib/me/saved";

/** Keep a remedy in your medicine cabinet, or a species on your list. */
export default function SaveButton({ item }: { item: SaveInput }) {
  const lang = useLang();
  const t = useT().me.save;
  const path = usePathname();
  const { user, saved, toggle } = useSaved(item);
  if (!ACCOUNTS_ON || user === undefined) return null;
  const label = item.kind === "remedy" ? (saved ? t.inCabinet : t.toCabinet) : saved ? t.onList : t.toList;
  const icon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M6 3h12v18l-6-4-6 4z" strokeLinejoin="round" />
    </svg>
  );
  if (!user)
    return (
      <Link href={`${lp(lang, "/signin")}?next=${encodeURIComponent(path)}`} className="btn !text-sm">
        {icon} {label}
      </Link>
    );
  return (
    <button onClick={toggle} aria-pressed={!!saved} className={`btn !text-sm ${saved ? "!border-moss text-moss" : ""}`}>
      {icon} {label}
    </button>
  );
}
